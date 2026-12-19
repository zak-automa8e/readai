const crypto = require('crypto');
const window = require('../../src/services/audio/windowService');

const sha = (text) => crypto.createHash('sha256').update(text, 'utf8').digest('hex');

// A segment row: `pages` are the pages it covers, chars split evenly
function seg(seq, pages, chars = 100, extra = {}) {
  const text = `paragraph ${seq} `.padEnd(chars, 'x');
  const per = Math.floor(chars / pages.length);
  const parts = pages.map((page, i) => ({ page, chars: i === pages.length - 1 ? chars - per * (pages.length - 1) : per }));
  return { id: `seg-${seq}`, seq, start_page: pages[0], end_page: pages[pages.length - 1], parts, text, text_sha256: sha(text), char_count: chars, status: 'final', ...extra };
}

const noSkip = () => false;
const SECONDS_PER_CHAR = 0.0999;

describe('planWindow', () => {
  it('prepares the rest of the current page and the next page; a paragraph cut by the next break is taken whole', () => {
    // p4: 1, 2, 3 (cut into p5) · p5: 4, 5 (cut into p6) · p6: 6 · p7: 7
    const segments = [seg(1, [4], 1000), seg(2, [4]), seg(3, [4, 5]), seg(4, [5]), seg(5, [5, 6]), seg(6, [6]), seg(7, [7])];
    const plan = window.planWindow(segments, { isSkipped: noSkip, cached: new Set(), remainingSeconds: 5000, pagesAhead: 1 });

    expect(plan.items.map((i) => i.segment.seq)).toEqual([1, 2, 3, 4, 5]);
    expect(plan.newSeconds).toBeCloseTo(plan.estimatedSeconds, 6);
    expect(plan.stopReason).toBe('window');
    expect(plan.items[1].offsetSeconds).toBeCloseTo(1000 * SECONDS_PER_CHAR, 6);
  });

  it('starting inside a paragraph that began on the previous page counts that page as the current one', () => {
    const segments = [seg(3, [4, 5]), seg(4, [5]), seg(5, [5, 6]), seg(6, [6])];
    const plan = window.planWindow(segments, { isSkipped: noSkip, cached: new Set(), remainingSeconds: 5000, pagesAhead: 1 });

    expect(plan.items.map((i) => i.segment.seq)).toEqual([3, 4, 5]);
    expect(plan.stopReason).toBe('window');
  });

  it('lastWindowPage counts read pages only', () => {
    expect(window.lastWindowPage(4, 0, noSkip)).toBe(4);
    expect(window.lastWindowPage(4, 1, noSkip)).toBe(5);
    expect(window.lastWindowPage(4, 2, noSkip)).toBe(6);
    expect(window.lastWindowPage(4, 1, (p) => p === 5 || p === 6)).toBe(7);
  });

  it('an open segment past the window ends it as a full window, not as processing', () => {
    const segments = [seg(1, [1]), seg(2, [2]), seg(3, [3], 100, { status: 'open' })];
    const plan = window.planWindow(segments, { isSkipped: noSkip, cached: new Set(), remainingSeconds: 5000, pagesAhead: 1 });

    expect(plan.items.map((i) => i.segment.seq)).toEqual([1, 2]);
    expect(plan.stopReason).toBe('window');
  });

  it('cached clips never use the allowance; the clip that takes it below zero is planned, the next new one is not', () => {
    const segments = [seg(1, [3]), seg(2, [3]), seg(3, [4]), seg(4, [5]), seg(5, [6]), seg(6, [7])];
    const cached = new Set([segments[0].text_sha256, segments[2].text_sha256]);
    // 15 s left, 10 s per clip: seg 2 leaves 5 s, seg 4 runs over to -5 s, seg 5 is refused
    const plan = window.planWindow(segments, { isSkipped: noSkip, cached, remainingSeconds: 15, pagesAhead: 10 });

    expect(plan.items.map((i) => [i.segment.seq, i.isNew])).toEqual([[1, false], [2, true], [3, false], [4, true]]);
    expect(plan.newSeconds).toBeCloseTo(2 * 100 * SECONDS_PER_CHAR, 6);
    expect(plan.stopReason).toBe('allowance');
  });

  it('with no time left a new clip ends the window; cached clips before it are still planned', () => {
    const segments = [seg(1, [1]), seg(2, [1]), seg(3, [1])];
    const cached = new Set([segments[0].text_sha256, segments[2].text_sha256]);
    const plan = window.planWindow(segments, { isSkipped: noSkip, cached, remainingSeconds: 0, pagesAhead: 1 });

    expect(plan.items.map((i) => i.segment.seq)).toEqual([1]);
    expect(plan.stopReason).toBe('allowance');
  });

  it('a paragraph repeated in the window is new once', () => {
    const first = seg(1, [1]);
    const plan = window.planWindow([first, { ...first, seq: 2, id: 'seg-2' }], { isSkipped: noSkip, cached: new Set(), remainingSeconds: 1, pagesAhead: 1 });

    expect(plan.items.map((i) => i.isNew)).toEqual([true, false]);
    expect(plan.newSeconds).toBeCloseTo(100 * SECONDS_PER_CHAR, 6);
  });

  it('passes over segments that start on a skipped page and stops at an open segment inside the window', () => {
    // p2 is skipped, so two pages ahead of p1 reaches p4
    const segments = [seg(1, [1]), seg(2, [2]), seg(3, [2, 3]), seg(4, [3]), seg(5, [4], 100, { status: 'open' }), seg(6, [5])];
    const plan = window.planWindow(segments, { isSkipped: (p) => p === 2, cached: new Set(), remainingSeconds: 5000, pagesAhead: 2 });

    expect(plan.items.map((i) => i.segment.seq)).toEqual([1, 4]);
    expect(plan.skippedSeqs).toEqual([2, 3]);
    expect(plan.stopReason).toBe('processing');
  });
});
