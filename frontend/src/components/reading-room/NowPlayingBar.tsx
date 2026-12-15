import { useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Maximize,
  Maximize2,
  Minimize,
  Minimize2,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "../ui/button";
import { Slider } from "../ui/slider";
import { VoiceSelect } from "./VoiceSelect";
import { usePlayback, useReadingRoom } from "./ReadingRoomContext";
import { ZOOM_MAX, ZOOM_MIN, ZOOM_STEP } from "./hooks/usePageFit";
import { usePlayControl } from "./usePlayControl";
import { BookProgressBar, formatTime } from "./BookProgressBar";
import { VolumeControl } from "./VolumeControl";
import { DailyPagesChip } from "./DailyPagesChip";
import { num, useT } from "@/i18n";


const Divider = () => <div className="h-6 w-px shrink-0 bg-border" aria-hidden="true" />;

const useIsFullscreen = () => {
  const [isFullscreen, setIsFullscreen] = useState(() => Boolean(document.fullscreenElement));
  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  return isFullscreen;
};

/** "n / N"; click the current page to type a page number (Enter or blur jumps, Esc cancels). */
const PageJump = ({
  pageNumber,
  numPages,
  onJump,
}: {
  pageNumber: number;
  numPages: number | null;
  onJump: (page: number) => void;
}) => {
  const [draft, setDraft] = useState<string | null>(null);
  const { reader: { player: t }, lang } = useT();
  // Esc unmounts the input; a blur fired by that removal must not jump
  const cancelledRef = useRef(false);

  const commit = () => {
    const target = Number(draft);
    setDraft(null);
    if (cancelledRef.current) return;
    if (draft && Number.isFinite(target)) onJump(target);
  };

  const startEditing = () => {
    cancelledRef.current = false;
    setDraft(String(pageNumber));
  };

  return (
    <span className="flex items-center gap-1" dir="ltr">
      {draft === null ? (
        <button
          type="button"
          className="rounded-sm px-1 text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:text-muted-foreground"
          onClick={startEditing}
          disabled={!numPages}
          title={t.goToPage}
          aria-label={t.pageJumpLabel(pageNumber)}
        >
          {num(pageNumber, lang)}
        </button>
      ) : (
        <input
          type="text"
          inputMode="numeric"
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value.replace(/\D/g, ""))}
          onFocus={(event) => event.target.select()}
          onBlur={commit}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            if (event.key === "Escape") {
              cancelledRef.current = true;
              setDraft(null);
            }
          }}
          className="h-7 w-12 rounded-sm border border-input bg-background px-1 text-center font-serif text-sm tabular-nums text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          aria-label={t.pageInputLabel(numPages)}
        />
      )}
      / {numPages ? num(numPages, lang) : "?"}
    </span>
  );
};

/**
 * Full-width bar under all three panes. Listening is the primary mode, so playback stays here at a
 * fixed height regardless of pane sizes or collapse state. `compact` (mobile) wraps onto rows, puts
 * the seek bar first and drops the view controls (the page is fixed to fit-width there).
 */
export const NowPlayingBar = ({ compact = false }: { compact?: boolean }) => {
  const { pageNumber, numPages, goToPage, fitMode, setFitMode, zoomScale, setZoomScale, roomRef } = useReadingRoom();
  const playback = usePlayback();
  const { reader: { player: t }, lang, dir } = useT();
  const playControl = usePlayControl();
  // The segment player steps by paragraph and has no auto-play or redo-page
  const segmentPlayer = playback.kind === "segments" ? playback : null;
  const {
    isReading,
    isLoadingPersonas,
    audioDuration,
    audioCurrentTime,
    audioRef,
    autoPlayEnabled,
    setAutoPlayEnabled,
    isPrefetching,
    handlePrevPage,
    handleNextPage,
    redoPage,
    handleSeek,
  } = playback;
  // Read mode (spec O1): page turns and the view only
  const listening = playback.player !== "off";
  const isFullscreen = useIsFullscreen();

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document.exitFullscreen();
    } else {
      void roomRef.current?.requestFullscreen();
    }
  };

  return (
    <footer
      className={
        compact
          ? "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 overflow-hidden border-t border-border bg-card px-3 py-2"
          : "flex h-14 min-w-0 items-center gap-3 overflow-hidden border-t border-border bg-card px-4"
      }
      aria-label={t.nowPlaying}
    >
      {/* Page navigation */}
      <div className="flex shrink-0 items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => handlePrevPage()}
          disabled={pageNumber <= 1}
          aria-label={t.prevPage}
        >
          <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
        </Button>
        <span className="flex min-w-16 items-center justify-center gap-1 font-serif text-sm tabular-nums text-muted-foreground">
          <PageJump pageNumber={pageNumber} numPages={numPages} onJump={goToPage} />
          {isPrefetching && (
            <span
              className="h-1.5 w-1.5 animate-pulse rounded-full bg-primary"
              title={segmentPlayer ? t.preparingParagraph : t.preparingPage}
              aria-label={segmentPlayer ? t.preparingParagraph : t.preparingPage}
            />
          )}
        </span>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => handleNextPage(false)}
          disabled={!numPages || pageNumber >= numPages}
          aria-label={t.nextPage}
        >
          <ChevronRight className="h-4 w-4 rtl:rotate-180" />
        </Button>
      </div>

      {!listening && <div className="flex-1" aria-hidden="true" />}

      {listening && (
        <>
          {!compact && <Divider />}

          {/* Playback */}
          <div className="flex shrink-0 items-center gap-1">
            {segmentPlayer && (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => segmentPlayer.skipParagraph(-1)}
                disabled={segmentPlayer.currentSeq === null || isReading}
                aria-label={t.prevParagraph}
                title={t.prevParagraph}
              >
                <SkipBack className="h-4 w-4 rtl:rotate-180" />
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-9 w-9"
              onClick={playControl.toggle}
              disabled={playControl.disabled}
              aria-label={playControl.label}
              title={isReading ? playControl.preparingLabel : undefined}
            >
              {isReading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : playControl.isPlaying ? (
                <Pause className="h-4 w-4" />
              ) : (
                <Play className="h-4 w-4" />
              )}
            </Button>
            {segmentPlayer ? (
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                onClick={() => segmentPlayer.skipParagraph(1)}
                disabled={segmentPlayer.currentSeq === null || isReading}
                aria-label={t.nextParagraph}
                title={t.nextParagraph}
              >
                <SkipForward className="h-4 w-4 rtl:rotate-180" />
              </Button>
            ) : (
              <>
                <Button
                  variant="ghost"
                  size="icon"
                  className={`h-8 w-8 ${autoPlayEnabled ? "bg-muted text-primary" : ""}`}
                  onClick={() => setAutoPlayEnabled(!autoPlayEnabled)}
                  aria-pressed={autoPlayEnabled}
                  title={autoPlayEnabled ? t.autoplayOff : t.autoplayOn}
                >
                  <Repeat className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  onClick={redoPage}
                  disabled={isReading || isLoadingPersonas}
                  aria-label={t.redo}
                  title={t.redoHint}
                >
                  <RotateCcw className="h-4 w-4" />
                </Button>
              </>
            )}
            <div className="ms-1">
              <VoiceSelect />
            </div>
            {segmentPlayer && (
              <div className="ms-1">
                <DailyPagesChip limitReached={segmentPlayer.status === "limit"} />
              </div>
            )}
          </div>

          {!compact && <Divider />}

          {/* Seek */}
          <div className={compact ? "order-first flex w-full min-w-0 items-center gap-3" : "flex min-w-0 flex-1 items-center gap-3"}>
            {segmentPlayer?.bookProgress ? (
              <BookProgressBar progress={segmentPlayer.bookProgress} onSeek={(fraction) => void segmentPlayer.seekBook(fraction)} />
            ) : (
              <>
                <Slider
                  value={[audioDuration > 0 ? (audioCurrentTime / audioDuration) * 100 : 0]}
                  max={100}
                  step={0.1}
                  onValueChange={(value) => handleSeek(value[0])}
                  className="min-w-16 flex-1"
                  disabled={!audioRef.current || audioDuration === 0}
                  dir={dir}
                  aria-label={t.seek}
                />
                <span dir="ltr" className="shrink-0 whitespace-nowrap font-mono text-xs text-muted-foreground">
                  <bdi>{formatTime(audioCurrentTime, lang)}</bdi> / <bdi>{formatTime(audioDuration, lang)}</bdi>
                </span>
              </>
            )}
            <VolumeControl compact={compact} />
          </div>
        </>
      )}

      {!compact && <Divider />}

      {/* View */}
      <div className={compact ? "hidden" : "flex shrink-0 items-center gap-2"}>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => setFitMode(fitMode === "width" ? "page" : "width")}
          title={fitMode === "width" ? t.fitPage : t.fitWidth}
        >
          {fitMode === "width" ? <Maximize2 className="h-4 w-4" /> : <Minimize2 className="h-4 w-4" />}
        </Button>
        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setZoomScale(zoomScale - ZOOM_STEP)}
            disabled={zoomScale <= ZOOM_MIN}
            aria-label={t.zoomOut}
            title={t.zoomOut}
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <Slider
            value={[zoomScale]}
            min={ZOOM_MIN}
            max={ZOOM_MAX}
            step={ZOOM_STEP}
            onValueChange={(value) => setZoomScale(value[0])}
            className="w-20"
            dir={dir}
            aria-label={t.zoom}
          />
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setZoomScale(zoomScale + ZOOM_STEP)}
            disabled={zoomScale >= ZOOM_MAX}
            aria-label={t.zoomIn}
            title={t.zoomIn}
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
        </div>
        <span dir="ltr" className="w-10 text-end font-mono text-xs text-muted-foreground">{t.zoomValue(zoomScale)}</span>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={toggleFullscreen}
          aria-label={isFullscreen ? t.exitFullScreen : t.fullScreen}
          title={isFullscreen ? t.exitFullScreen : t.fullScreen}
        >
          {isFullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
        </Button>
      </div>
    </footer>
  );
};
