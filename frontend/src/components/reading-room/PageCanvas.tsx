import { useRef, useState } from "react";
import { usePlayback, useReadingRoom } from "./ReadingRoomContext";
import { fitWidth, usePaneSize } from "./hooks/usePageFit";
import { usePageAspects } from "./hooks/usePageAspects";
import { usePageScroll } from "./hooks/usePageScroll";
import { PdfPageSlot } from "./PdfPageSlot";
import { SelectionPopover } from "./SelectionPopover";

const pageOfElement = (element: Element) =>
  Number((element.closest("[data-pdf-page]") as HTMLElement | null)?.dataset.pdfPage) || null;

/**
 * The PDF as one continuous column of pages. Must render inside CanvasPane's <Document>. Only the
 * pages near the view are drawn. `fixedFit` pins fit-width at 100% (mobile).
 */
export const PageCanvas = ({ fixedFit = false }: { fixedFit?: boolean }) => {
  const { canvasRef, pageRef, pageCanvasRef, pdf, pageNumber, goToPage, fitMode, zoomScale, panes } = useReadingRoom();
  const { isPlaying, isReading } = usePlayback();
  const { livePane, settledPane, visible } = usePaneSize(canvasRef, panes.dividerDragging);
  const contentRef = useRef<HTMLDivElement>(null);
  // The mobile room always fits the width at 100%; the saved desktop fit/zoom don't apply
  const fit = fixedFit ? "width" : fitMode;
  const zoom = fixedFit ? 100 : zoomScale;

  const [nearby, setNearby] = useState({ first: pageNumber, last: pageNumber });
  const { aspectOf, version } = usePageAspects(pdf, nearby.first, nearby.last, pageNumber);
  const ready = pdf !== null && livePane !== null && settledPane !== null && aspectOf(1) !== null;
  const { range, onScroll } = usePageScroll({
    scrollRef: canvasRef,
    contentRef,
    pageNumber,
    layout: ready ? `${pdf.numPages}:${livePane.width}:${livePane.height}:${fit}:${zoom}:${version}` : "",
    visible,
    playing: isPlaying || isReading,
    goToPage,
  });
  if (range.first !== nearby.first || range.last !== nearby.last) setNearby(range);

  return (
    <div ref={canvasRef} onScroll={onScroll} className="h-full min-h-0 flex-1 overflow-auto [overflow-anchor:none] [scrollbar-gutter:stable]">
      <div ref={contentRef} className="relative flex min-h-full w-max min-w-full flex-col items-center justify-center gap-6 p-6">
        {ready &&
          Array.from({ length: pdf.numPages }, (_, index) => {
            const page = index + 1;
            const aspect = aspectOf(page)!;
            const width = fitWidth(livePane, aspect, fit, zoom)!;
            const current = page === pageNumber;
            return (
              <PdfPageSlot
                key={page}
                page={page}
                width={width}
                height={Math.floor(width / aspect)}
                renderWidth={fitWidth(settledPane, aspect, fit, zoom)!}
                rendered={current || (page >= range.first - 1 && page <= range.last + 1)}
                slotRef={current ? pageRef : undefined}
                canvasRef={current ? pageCanvasRef : undefined}
              />
            );
          })}
      </div>
      <SelectionPopover containerRef={contentRef} pageOf={pageOfElement} clearOnPageChange={false} />
    </div>
  );
};
