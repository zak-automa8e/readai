import { MessageSquare, PanelRightOpen, Sparkles, StickyNote } from "lucide-react";
import { PaneStripButton } from "./PaneStripButton";
import { useReadingRoom } from "./ReadingRoomContext";
import { useT } from "@/i18n";

export const AIStrip = () => {
  const { panes } = useReadingRoom();
  const { reader: { room: t } } = useT();

  return (
    <nav className="flex h-full flex-col items-center gap-1 overflow-hidden py-2" aria-label={t.assistantLabel}>
      <PaneStripButton icon={PanelRightOpen} label={t.expandAssistant} onClick={panes.toggleAI} mirror />
      <div className="my-1 h-px w-6 bg-border" aria-hidden="true" />
      <PaneStripButton icon={MessageSquare} label={t.strip.chat} onClick={() => panes.openAITab("chat")} />
      <PaneStripButton icon={StickyNote} label={t.strip.notes} onClick={() => panes.openAITab("notes")} />
      <PaneStripButton icon={Sparkles} label={t.strip.explain} onClick={() => panes.openAITab("explain")} />
    </nav>
  );
};
