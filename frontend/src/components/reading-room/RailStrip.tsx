import { LayoutGrid, ListTree, PanelRightOpen, StickyNote } from "lucide-react";
import { PaneStripButton } from "./PaneStripButton";
import { useReadingRoom } from "./ReadingRoomContext";
import { useT } from "@/i18n";

export const RailStrip = () => {
  const { panes } = useReadingRoom();
  const { reader: { room: t } } = useT();

  return (
    <nav className="flex h-full flex-col items-center gap-1 overflow-hidden py-2" aria-label={t.railLabel}>
      <PaneStripButton icon={PanelRightOpen} label={t.expandRail} onClick={panes.toggleRail} mirror />
      <div className="my-1 h-px w-6 bg-border" aria-hidden="true" />
      <PaneStripButton icon={LayoutGrid} label={t.railTabs.pages} onClick={() => panes.openRailTab("pages")} />
      <PaneStripButton icon={ListTree} label={t.railTabs.outline} onClick={() => panes.openRailTab("outline")} />
      <PaneStripButton icon={StickyNote} label={t.railTabs.notes} onClick={() => panes.openRailTab("notes")} />
    </nav>
  );
};
