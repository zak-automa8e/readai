import { BookOpen, ChevronLeft, ChevronRight, Loader2, Maximize2, Pause, Play, SkipBack, SkipForward, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Button } from "../ui/button";
import { Slider } from "../ui/slider";
import { cn } from "@/lib/utils";
import { usePlayback, useReadingRoom } from "./ReadingRoomContext";
import { usePlayControl } from "./usePlayControl";
import { usePlaybackHost } from "./playbackHostContext";
import { readPath } from "./hooks/useBookFromUrl";
import { VolumeControl } from "./VolumeControl";
import { VoiceSelect } from "./VoiceSelect";
import { ListenTimeChip } from "./ListenTimeChip";
import { BookProgressBar, formatTime } from "./BookProgressBar";
import { useT } from "@/i18n";

/**
 * Docked under every page but the reader while the book keeps playing, beside the sidebar, the full
 * width of the page column. Three zones, like a music app's: the book (click to go back to the page
 * now playing), playback with the whole-book seek bar, and voice, listening time, volume, open and
 * close (close stops the audio). Phones keep one row: the book, play, next page, close.
 * `floating` pins it to the bottom of the window, for a page without the app layout's dock.
 */
export const MiniPlayer = ({ floating = false }: { floating?: boolean }) => {
  const navigate = useNavigate();
  const { reader: { player: t }, lang, dir } = useT();
  const { close } = usePlaybackHost();
  const { book, pageNumber, numPages } = useReadingRoom();
  const playback = usePlayback();
  const { handlePrevPage, handleNextPage, audioDuration, audioCurrentTime, audioRef, handleSeek } = playback;
  const segmentPlayer = playback.kind === "segments" ? playback : null;
  const { isPlaying, isReading, preparingLabel, label, disabled, toggle } = usePlayControl();
  const cover = book.thumbnail_url || book.coverUrl || book.defaultCover;
  const openReader = () => navigate(readPath(book.id));
  const pageLabel = t.mini.pageOf(pageNumber, numPages);

  const iconButton = "h-8 w-8 shrink-0";
  const prevPage = (
    <Button variant="ghost" size="icon" className={iconButton} onClick={() => handlePrevPage()} disabled={pageNumber <= 1} aria-label={t.prevPage} title={t.prevPage}>
      <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
    </Button>
  );
  const nextPage = (
    <Button variant="ghost" size="icon" className={iconButton} onClick={() => handleNextPage(false)} disabled={!numPages || pageNumber >= numPages} aria-label={t.nextPage} title={t.nextPage}>
      <ChevronRight className="h-4 w-4 rtl:rotate-180" />
    </Button>
  );
  const playButton = (
    <Button
      size="icon"
      className="h-9 w-9 shrink-0 rounded-full"
      onClick={toggle}
      disabled={disabled}
      aria-label={label}
      title={isReading ? preparingLabel : undefined}
    >
      {isReading ? <Loader2 className="h-4 w-4 animate-spin" /> : isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
    </Button>
  );
  const paragraphButton = (step: 1 | -1) =>
    segmentPlayer && (
      <Button
        variant="ghost"
        size="icon"
        className={cn(iconButton, "hidden md:inline-flex")}
        onClick={() => segmentPlayer.skipParagraph(step)}
        disabled={segmentPlayer.currentSeq === null || isReading}
        aria-label={step < 0 ? t.prevParagraph : t.nextParagraph}
        title={step < 0 ? t.prevParagraph : t.nextParagraph}
      >
        {step < 0 ? <SkipBack className="h-4 w-4 rtl:rotate-180" /> : <SkipForward className="h-4 w-4 rtl:rotate-180" />}
      </Button>
    );

  return (
    <aside
      className={cn(
        "w-full border-t border-border bg-card pb-[env(safe-area-inset-bottom)] text-card-foreground",
        floating ? "fixed inset-x-0 bottom-0 z-40" : "max-md:pb-0"
      )}
      aria-label={t.nowPlaying}
    >
      <div className="flex h-14 min-w-0 items-center gap-2 px-3 md:grid md:h-[4.5rem] md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_minmax(0,1fr)] md:gap-6 md:px-4">
        {/* Book */}
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-3 rounded-sm text-start focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          onClick={openReader}
          aria-label={t.mini.backTo(book.title)}
          title={t.mini.backToBook}
        >
          {cover ? (
            <img src={cover} alt="" className="h-10 w-8 shrink-0 rounded-sm border border-border object-cover md:h-12 md:w-9" />
          ) : (
            <span className="flex h-10 w-8 shrink-0 items-center justify-center rounded-sm border border-border bg-muted text-muted-foreground md:h-12 md:w-9">
              <BookOpen className="h-4 w-4" />
            </span>
          )}
          <span className="min-w-0">
            <span className="block truncate font-serif text-sm font-medium leading-tight">{book.title}</span>
            <span className="block truncate text-xs text-muted-foreground">
              {isReading ? preparingLabel : [book.author, pageLabel].filter(Boolean).join(" · ")}
            </span>
          </span>
        </button>

        {/* Playback */}
        <div className="flex shrink-0 flex-col items-center gap-0.5 md:min-w-0">
          <div className="flex items-center gap-1 md:grid md:w-full md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] md:gap-3">
            {/* Voice on the start side; the empty end column keeps play centred over the seek bar */}
            <div className="hidden min-w-0 justify-end lg:flex">
              <VoiceSelect />
            </div>
            <div className="flex items-center gap-1 md:col-start-2">
            {prevPage}
            {paragraphButton(-1)}
            {playButton}
            {paragraphButton(1)}
            {nextPage}
            </div>
          </div>
          <div className="hidden w-full max-w-xl items-center gap-3 md:flex">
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
          </div>
        </div>

        {/* Voice, limits, volume, open, close */}
        <div className="flex shrink-0 items-center justify-end gap-1 md:min-w-0">
          {segmentPlayer && (
            <div className="hidden lg:block">
              <ListenTimeChip limitReached={segmentPlayer.status === "limit"} />
            </div>
          )}
          <div className="hidden md:block">
            <VolumeControl />
          </div>
          <Button variant="ghost" size="icon" className={cn(iconButton, "hidden md:inline-flex")} onClick={openReader} aria-label={t.mini.openReader} title={t.mini.openReader}>
            <Maximize2 className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className={cn(iconButton, "text-muted-foreground")} onClick={close} aria-label={t.mini.closePlayer} title={t.mini.stopAndClose}>
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </aside>
  );
};
