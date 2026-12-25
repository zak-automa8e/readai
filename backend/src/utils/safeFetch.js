const dns = require('dns');
const http = require('http');
const https = require('https');
const net = require('net');
const fetch = require('node-fetch');
const config = require('../config');

/**
 * The only way the server downloads a URL that came from stored data. Public http(s) addresses only,
 * connected to the address that was checked, with every redirect checked again.
 */

const MAX_REDIRECTS = 5;
const TIMEOUT_MS = 120000;

const blocked4 = new net.BlockList();
[
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12],
  ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15],
  ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
].forEach(([address, prefix]) => blocked4.addSubnet(address, prefix, 'ipv4'));

// IPv6: only global unicast, which leaves out loopback, private, link-local, multicast and IPv4-mapped
const global6 = new net.BlockList();
global6.addSubnet('2000::', 3, 'ipv6');
const blocked6 = new net.BlockList();
[['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]]
  .forEach(([address, prefix]) => blocked6.addSubnet(address, prefix, 'ipv6'));

function isPublicAddress(address) {
  const family = net.isIP(address);
  if (family === 4) return !blocked4.check(address, 'ipv4');
  if (family === 6) return global6.check(address, 'ipv6') && !blocked6.check(address, 'ipv6');
  return false;
}

const refuse = (reason) => Object.assign(new Error(`Blocked URL: ${reason}`), { code: 'BLOCKED_URL', nonRetriable: true });

function isOwnStorage(url) {
  if (!config.supabase.url) return false;
  return url.origin === new URL(config.supabase.url).origin && url.pathname.startsWith('/storage/v1/object/');
}

/** The URL and, unless it is the app's own storage, an agent pinned to its checked addresses. */
async function check(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw refuse('not a valid URL');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw refuse('only http and https');
  if (url.username || url.password) throw refuse('credentials in the URL');
  if (isOwnStorage(url)) return { url };
  if (url.port) throw refuse('only the default port');

  const host = url.hostname.replace(/^\[|\]$/g, '');
  const family = net.isIP(host);
  const addresses = family ? [{ address: host, family }] : await dns.promises.lookup(host, { all: true, verbatim: true });
  if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) throw refuse('not a public address');

  const lookup = (hostname, options, callback) => (options.all
    ? callback(null, addresses)
    : callback(null, addresses[0].address, addresses[0].family));
  const Agent = url.protocol === 'https:' ? https.Agent : http.Agent;
  return { url, agent: new Agent({ lookup }) };
}

/**
 * @param {string} rawUrl
 * @param {{method?: string}} [options]
 * @returns {Promise<{ok: boolean, status: number, statusText: string, buffer: Buffer|null}>}
 */
async function safeDownload(rawUrl, { method = 'GET' } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    let target = rawUrl;
    for (let redirects = 0; redirects <= MAX_REDIRECTS; redirects++) {
      const { url, agent } = await check(target);
      const response = await fetch(url.href, {
        method, agent, redirect: 'manual', signal: controller.signal, size: config.chat.maxBytes,
      });
      const { ok, status, statusText } = response;
      const location = [301, 302, 303, 307, 308].includes(status) && response.headers.get('location');
      if (location) {
        response.body?.destroy();
        target = new URL(location, url).href;
        continue;
      }
      if (!ok) {
        response.body?.destroy();
        return { ok, status, statusText, buffer: null };
      }
      return { ok, status, statusText, buffer: await response.buffer() };
    }
    throw refuse('too many redirects');
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { safeDownload, isPublicAddress };
