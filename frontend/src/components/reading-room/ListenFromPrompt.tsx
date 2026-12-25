import { useState } from "react";
import { Headphones } from "lucide-react";
import { Button } from "../ui/button";
import { usePlayback, useReadingRoom } from "./ReadingRoomContext";
import { useAudioCoverage } from "./hooks/useAudioCoverage";
import { ListenConfirm } from "./ModeSwitch";
import { useT } from "@/i18n";

/** On a book's first opening: go to the first recorded page and play, when pressed. */
export const ListenFromPrompt = () => {
  const { book, mode } = useReadingRoom();
  const [confirming, setConfirming] = useState(false);
  const { listenOffered, listenFrom } = usePlayback();
  const { reader: { view: { canvas: t } } } = useT();
  const page = useAudioCoverage(book)?.pages[0];

  if (!listenOffered || !page) return null;

  return (
    <div className="flex shrink-0 justify-center border-b border-border bg-card px-2 py-1.5">
      <Button
        variant="outline"
        size="sm"
        className="h-8 gap-2"
        onClick={() => (mode === "listen" ? void listenFrom(page) : setConfirming(true))}
      >
        <Headphones className="h-4 w-4" aria-hidden="true" />
        {t.listenFrom(page)}
      </Button>
      <ListenConfirm open={confirming} onOpenChange={setConfirming} onConfirm={() => void listenFrom(page)} />
    </div>
  );
};
