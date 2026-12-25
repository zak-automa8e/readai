jest.mock('node-fetch', () => jest.fn());
jest.mock('../../src/config', () => ({ supabase: { url: 'http://127.0.0.1:54321' }, chat: { maxBytes: 100 } }));

const dns = require('dns');
const fetch = require('node-fetch');
const { safeDownload, isPublicAddress } = require('../../src/utils/safeFetch');

const reply = (status, { location, body = 'pdf' } = {}) => ({
  ok: status >= 200 && status < 300,
  status,
  statusText: '',
  headers: { get: (name) => (name === 'location' ? location || null : null) },
  body: { destroy: jest.fn() },
  buffer: async () => Buffer.from(body),
});

let lookup;
const resolvesTo = (...addresses) => addresses.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));

beforeEach(() => {
  fetch.mockReset().mockResolvedValue(reply(200));
  lookup = jest.spyOn(dns.promises, 'lookup').mockResolvedValue(resolvesTo('93.184.216.34'));
});
afterEach(() => lookup.mockRestore());

const blocked = (url) => expect(safeDownload(url)).rejects.toMatchObject({ code: 'BLOCKED_URL', nonRetriable: true });

it.each([
  '0.0.0.0', '10.1.2.3', '100.64.0.1', '127.0.0.1', '169.254.169.254', '172.31.255.255', '192.168.1.1',
  '224.0.0.1', '255.255.255.255', '::', '::1', 'fe80::1', 'fc00::1', 'fd12::1', 'ff02::1',
  '::ffff:127.0.0.1', '::ffff:8.8.8.8', '64:ff9b::7f00:1', '2002:7f00:1::', '2001:db8::1',
])('%s is not public', (address) => expect(isPublicAddress(address)).toBe(false));

it.each(['8.8.8.8', '93.184.216.34', '172.32.0.1', '2606:4700::1111'])('%s is public', (address) => {
  expect(isPublicAddress(address)).toBe(true);
});

it.each([
  'file:///etc/passwd', 'ftp://example.com/a.pdf', 'not a url', 'https://user:pw@example.com/a.pdf',
  'https://example.com:8443/a.pdf', 'http://127.0.0.1/a.pdf', 'http://2130706433/a.pdf',
  'http://[::1]/a.pdf', 'http://[::ffff:10.0.0.1]/a.pdf',
])('refuses %s without a request', async (url) => {
  await blocked(url);
  expect(fetch).not.toHaveBeenCalled();
});

it('refuses a name that resolves to a private address, even beside a public one', async () => {
  lookup.mockResolvedValue(resolvesTo('93.184.216.34', '10.0.0.5'));
  await blocked('https://rebind.example.com/a.pdf');
  expect(fetch).not.toHaveBeenCalled();
});

it('connects to the address it checked', async () => {
  const result = await safeDownload('https://example.com/a.pdf');
  expect(result.buffer.toString()).toBe('pdf');
  const { agent, redirect, size } = fetch.mock.calls[0][1];
  expect([redirect, size]).toEqual(['manual', 100]);
  const callback = jest.fn();
  agent.options.lookup('example.com', {}, callback);
  agent.options.lookup('example.com', { all: true }, callback);
  expect(callback.mock.calls).toEqual([[null, '93.184.216.34', 4], [null, resolvesTo('93.184.216.34')]]);
  expect(lookup).toHaveBeenCalledTimes(1);
});

it('refuses a redirect to a private address', async () => {
  fetch.mockResolvedValueOnce(reply(302, { location: 'http://169.254.169.254/latest/meta-data' }));
  await blocked('https://example.com/a.pdf');
  expect(fetch).toHaveBeenCalledTimes(1);
});

it('checks the name a redirect points to', async () => {
  fetch.mockResolvedValueOnce(reply(301, { location: 'https://inside.example.com/a.pdf' }));
  lookup.mockResolvedValueOnce(resolvesTo('93.184.216.34')).mockResolvedValueOnce(resolvesTo('192.168.0.2'));
  await blocked('https://example.com/a.pdf');
});

it('follows a public redirect and stops after five', async () => {
  fetch.mockResolvedValueOnce(reply(302, { location: '/b.pdf' }));
  await expect(safeDownload('https://example.com/a.pdf')).resolves.toMatchObject({ ok: true });
  expect(fetch.mock.calls[1][0]).toBe('https://example.com/b.pdf');

  fetch.mockClear().mockResolvedValue(reply(302, { location: '/again' }));
  await blocked('https://example.com/a.pdf');
  expect(fetch).toHaveBeenCalledTimes(6);
});

it('opens the app\'s own storage wherever it is, and nothing else on that host', async () => {
  await safeDownload('http://127.0.0.1:54321/storage/v1/object/public/readai-media/a.pdf');
  expect(fetch.mock.calls[0][1].agent).toBeUndefined();
  await blocked('http://127.0.0.1:54321/rest/v1/books');
  await blocked('http://127.0.0.1:54321/storage/v1/object/../../../rest/v1/books');
});

it('returns the status of a failed download without reading it', async () => {
  fetch.mockResolvedValue(reply(404));
  await expect(safeDownload('https://example.com/a.pdf')).resolves.toMatchObject({ ok: false, status: 404, buffer: null });
});
