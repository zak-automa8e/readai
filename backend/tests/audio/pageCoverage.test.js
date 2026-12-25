jest.mock('../../src/utils/logger', () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() }));
jest.mock('../../src/services/supabaseService', () => ({}));

const { pageCoverage } = require('../../src/services/audio/coverageService');

const paragraph = (text, startPage, endPage = startPage, status = 'final') => ({ text_sha256: text, start_page: startPage, end_page: endPage, status });
const allPages = { has: () => true };

const cover = (segments, ready, { skipped = [], textPages = allPages } = {}) => pageCoverage(segments, {
  textPages,
  isSkipped: (page) => skipped.includes(page),
  clips: new Map(ready.map((text) => [text, 30])),
});

describe('pageCoverage', () => {
  it('needs every paragraph that starts on a page', () => {
    const result = cover([paragraph('a', 1), paragraph('b', 2), paragraph('c', 2)], ['a', 'b']);
    expect(result).toEqual({ pages: [1], ranges: [[1, 1]], seconds: 30 });
  });

  it('splits ranges at a gap', () => {
    const segments = [1, 2, 3, 4, 5, 6].map((n) => paragraph(`p${n}`, n));
    const result = cover(segments, ['p1', 'p2', 'p4', 'p5']);
    expect(result).toEqual({ pages: [1, 2, 4, 5], ranges: [[1, 2], [4, 5]], seconds: 120 });
  });

  it('keeps a range over skipped and blank pages without starting or ending one on them', () => {
    const segments = [paragraph('cover', 1), paragraph('a', 2), paragraph('index', 3), paragraph('b', 5), paragraph('back', 6)];
    const result = cover(segments, ['a', 'b'], { skipped: [1, 3, 6] });
    expect(result).toEqual({ pages: [2, 5], ranges: [[2, 5]], seconds: 60 });
  });

  it('gives a page holding only the tail of a paragraph to that paragraph', () => {
    const segments = [paragraph('long', 1, 3), paragraph('next', 4)];
    expect(cover(segments, ['long', 'next']).ranges).toEqual([[1, 4]]);
    expect(cover(segments, ['next']).ranges).toEqual([[4, 4]]);
  });

  it('judges a page by the paragraphs starting on it, not the tail running onto it', () => {
    expect(cover([paragraph('long', 1, 2), paragraph('b', 2)], ['b']).pages).toEqual([2]);
  });

  it('does not count a paragraph that can still change', () => {
    expect(cover([paragraph('a', 1), paragraph('b', 2, 2, 'open')], ['a', 'b']).pages).toEqual([1]);
  });

  it('ends a range at a page with no text yet', () => {
    const textPages = new Set([1, 3]);
    expect(cover([paragraph('a', 1), paragraph('b', 3)], ['a', 'b'], { textPages }).ranges).toEqual([[1, 1], [3, 3]]);
  });

  it('is empty when nothing is recorded', () => {
    expect(cover([paragraph('a', 1)], [])).toEqual({ pages: [], ranges: [], seconds: 0 });
  });
});
