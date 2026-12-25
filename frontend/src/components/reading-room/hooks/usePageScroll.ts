import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";

/** Space left above a page that is jumped to; matches the gap between pages. */
const TOP_MARGIN_PX = 24;
// The reader's scroll moves the room's page once it rests, so pages flung past are never "read"
const SETTLE_MS = 200;

const slotAt = (content: HTMLElement, page: number) => content.children.item(page - 1) as HTMLElement | null;

/** The pages in view (the content's children, in order), and the one that fills most of it. */
const pagesInView = (scroller: HTMLElement, content: HTMLElement) => {
  const count = content.children.length;
  if (!count || !scroller.clientHeight) return null;
  const top = scroller.scrollTop;
  const bottom = top + scroller.clientHeight;
  let low = 1;
  let high = count;
  while (low < high) {
    const middle = (low + high) >> 1;
    const slot = slotAt(content, middle)!;
    if (slot.offsetTop + slot.offsetHeight > top) high = middle;
    else low = middle + 1;
  }
  let current = low;
  let most = 0;
  let last = low;
  for (let page = low; page <= count; page++) {
    const slot = slotAt(content, page)!;
    if (slot.offsetTop >= bottom) break;
    last = page;
    const shown = Math.min(bottom, slot.offsetTop + slot.offsetHeight) - Math.max(top, slot.offsetTop);
    if (shown > most + 1) {
      most = shown;
      current = page;
    }
  }
  // The last page may be too short to ever fill most of the view
  if (top > 0 && bottom >= scroller.scrollHeight - 1) current = count;
  return { first: low, last, current };
};

interface Params {
  scrollRef: RefObject<HTMLElement>;
  contentRef: RefObject<HTMLElement>;
  pageNumber: number;
  /** Changes whenever the pages' sizes or number may have. */
  layout: string;
  /** False while the pane is hidden (the text view is showing). */
  visible: boolean;
  /** Audio is playing or being prepared: it turns the pages, and scrolling does not. */
  playing: boolean;
  goToPage: (page: number) => void;
}

/**
 * Keeps a continuous page view and the room's page together: a page change from elsewhere scrolls
 * to it, the reader's own scroll moves the page, and the view stays put when page sizes change.
 */
export const usePageScroll = (params: Params) => {
  const { scrollRef, contentRef, pageNumber, layout, visible, playing } = params;
  const latestRef = useRef(params);
  latestRef.current = params;
  const [range, setRange] = useState({ first: pageNumber, last: pageNumber });
  /** What sits at the top of the view, as a page and a fraction of its height. */
  const anchorRef = useRef({ page: pageNumber, ratio: 0 });
  const shownPageRef = useRef<number | null>(null);
  /** Where the last scroll of our own landed, so its event is not taken for the reader's. */
  const ownTopRef = useRef<number | null>(null);
  const lastTopRef = useRef(0);
  const timerRef = useRef(0);

  const inView = useCallback(() => {
    const scroller = scrollRef.current;
    const content = contentRef.current;
    return scroller && content ? pagesInView(scroller, content) : null;
  }, [scrollRef, contentRef]);

  const updateRange = useCallback(() => {
    const found = inView();
    if (!found) return;
    const { first, last } = found;
    setRange((prev) => (prev.first === first && prev.last === last ? prev : { first, last }));
  }, [inView]);

  const restoreAnchor = useCallback(() => {
    const scroller = scrollRef.current;
    const slot = contentRef.current && slotAt(contentRef.current, anchorRef.current.page);
    if (!scroller || !scroller.clientHeight || !slot) return;
    const target = Math.max(0, slot.offsetTop - TOP_MARGIN_PX + anchorRef.current.ratio * slot.offsetHeight);
    if (Math.abs(target - scroller.scrollTop) > 1) scroller.scrollTop = target;
    // Recorded even unmoved: new sizes can clamp the scroll, which sends an event of its own
    ownTopRef.current = lastTopRef.current = scroller.scrollTop;
    updateRange();
  }, [scrollRef, contentRef, updateRange]);

  const jump = useCallback((page: number) => {
    window.clearTimeout(timerRef.current);
    anchorRef.current = { page, ratio: 0 };
    restoreAnchor();
  }, [restoreAnchor]);

  /** Takes where the view is now as the reader's place, and moves the page once they rest. */
  const followReader = useCallback(() => {
    const scroller = scrollRef.current;
    const content = contentRef.current;
    const found = inView();
    if (!scroller || !content || !found) return;
    const top = scroller.scrollTop;
    lastTopRef.current = top;
    const first = slotAt(content, found.first)!;
    const page = top + TOP_MARGIN_PX < first.offsetTop + first.offsetHeight ? found.first : Math.min(found.first + 1, content.children.length);
    const slot = slotAt(content, page)!;
    anchorRef.current = { page, ratio: (top + TOP_MARGIN_PX - slot.offsetTop) / slot.offsetHeight };

    window.clearTimeout(timerRef.current);
    if (latestRef.current.playing) return;
    timerRef.current = window.setTimeout(() => {
      const { pageNumber: shown, playing: busy, goToPage } = latestRef.current;
      const current = inView()?.current;
      if (busy || !current || current === shown) return;
      shownPageRef.current = current;
      goToPage(current);
    }, SETTLE_MS);
  }, [scrollRef, contentRef, inView]);

  // New sizes are about to reach the DOM: a scroll still waiting for its event is read against the old ones
  const drawnRef = useRef({ layout, visible });
  if (drawnRef.current.layout !== layout) {
    const scroller = scrollRef.current;
    if (drawnRef.current.visible && visible && scroller && scroller.scrollTop !== lastTopRef.current) followReader();
  }
  drawnRef.current = { layout, visible };

  useLayoutEffect(() => {
    if (pageNumber === shownPageRef.current) return;
    shownPageRef.current = pageNumber;
    jump(pageNumber);
  }, [pageNumber, jump]);

  useLayoutEffect(() => {
    if (visible) restoreAnchor();
  }, [layout, visible, restoreAnchor]);

  // Play starting after the reader scrolled elsewhere brings its page back
  useEffect(() => {
    if (!playing) return;
    const found = inView();
    const page = latestRef.current.pageNumber;
    if (!found || page < found.first || page > found.last) jump(page);
  }, [playing, inView, jump]);

  useEffect(() => () => window.clearTimeout(timerRef.current), []);

  const onScroll = useCallback(() => {
    const scroller = scrollRef.current;
    if (!latestRef.current.visible || !scroller) return;
    updateRange();
    const top = scroller.scrollTop;
    const own = ownTopRef.current !== null && Math.abs(top - ownTopRef.current) <= 1;
    ownTopRef.current = null;
    // Sideways scrolling of a zoomed page is not a page change
    if (!own && top !== lastTopRef.current) followReader();
  }, [scrollRef, updateRange, followReader]);

  return { range, onScroll };
};
