import { memo, useState, type RefObject } from "react";
import { Page } from "react-pdf";

interface PdfPageSlotProps {
  page: number;
  /** Size on screen now; the canvas is drawn at `renderWidth` and scaled to it. */
  width: number;
  height: number;
  renderWidth: number;
  /** Off for pages far from the view, which only hold their place. */
  rendered: boolean;
  slotRef?: RefObject<HTMLDivElement>;
  canvasRef?: RefObject<HTMLCanvasElement>;
}

const PageLayers = ({ page, width, renderWidth, canvasRef }: Omit<PdfPageSlotProps, "height" | "rendered" | "slotRef">) => {
  const [drawnWidth, setDrawnWidth] = useState<number | null>(null);
  // Keep the last fully drawn width of this page underneath until the new width has drawn
  const layers = drawnWidth !== null && drawnWidth !== renderWidth ? [drawnWidth, renderWidth] : [renderWidth];

  return (
    <>
      {layers.map(layerWidth => {
        const isCurrent = layerWidth === renderWidth;
        const isPending = isCurrent && layers.length > 1;
        const scale = width / layerWidth;
        return (
          <div
            key={layerWidth}
            className={`[grid-area:1/1] ${isPending ? "invisible" : ""}`}
            style={scale === 1 ? undefined : { transform: `scale(${scale})`, transformOrigin: "top left" }}
          >
            <Page
              pageNumber={page}
              width={layerWidth}
              canvasRef={isCurrent ? canvasRef : undefined}
              loading={null}
              onRenderSuccess={() => setDrawnWidth(layerWidth)}
              renderAnnotationLayer={false}
              renderTextLayer={isCurrent}
            />
          </div>
        );
      })}
    </>
  );
};

/**
 * One page's place in the continuous view. While the pane is resizing, the last drawn canvas is
 * CSS-scaled to the live width instead of being redrawn every frame. When a new width settles, the
 * new canvas draws hidden on top of the old one (same grid cell) and replaces it only once it has
 * finished, so the page never flashes blank.
 */
export const PdfPageSlot = memo(({ height, rendered, slotRef, ...layers }: PdfPageSlotProps) => (
  // The page itself has no reading direction; ltr keeps the scale origin on the drawn corner
  <div
    ref={slotRef}
    dir="ltr"
    data-pdf-page={layers.page}
    className="pdf-page-container grid shrink-0 overflow-hidden bg-card ring-1 ring-border"
    style={{ width: layers.width, height }}
  >
    {rendered && <PageLayers {...layers} />}
  </div>
));
PdfPageSlot.displayName = "PdfPageSlot";
