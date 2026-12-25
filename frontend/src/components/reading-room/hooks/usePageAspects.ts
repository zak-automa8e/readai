import { useEffect, useRef, useState } from "react";
import type { PdfDocument } from "../ReadingRoomContext";

/** Width / height of the pages near the reader; a page not read yet takes page 1's shape. */
export const usePageAspects = (pdf: PdfDocument | null, first: number, last: number, current: number) => {
  const cacheRef = useRef({ pdf, pages: new Map<number, number>() });
  if (cacheRef.current.pdf !== pdf) cacheRef.current = { pdf, pages: new Map() };
  const [version, setVersion] = useState(0);

  useEffect(() => {
    if (!pdf) return;
    const { pages } = cacheRef.current;
    const wanted = new Set([1, current]);
    for (let page = first - 1; page <= last + 1; page++) wanted.add(page);
    for (const number of wanted) {
      if (number < 1 || number > pdf.numPages || pages.has(number)) continue;
      pdf
        .getPage(number)
        .then((page) => {
          const viewport = page.getViewport({ scale: 1 });
          const aspect = viewport.width / viewport.height;
          pages.set(number, aspect);
          // A page shaped like page 1 is already laid out right
          if (number === 1 || aspect !== pages.get(1)) setVersion((v) => v + 1);
        })
        .catch(() => {
          // The visible <Page> reports load errors itself
        });
    }
  }, [pdf, first, last, current]);

  const aspectOf = (page: number) => cacheRef.current.pages.get(page) ?? cacheRef.current.pages.get(1) ?? null;

  return { aspectOf, version };
};
