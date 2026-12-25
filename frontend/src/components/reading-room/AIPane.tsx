import { MessageSquare, PanelLeftClose, Sparkles, StickyNote, X } from "lucide-react";
import { Button } from "../ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../ui/tabs";
import { ChatWindow } from "../ChatWindow";
import { NotesWindow } from "../NotesWindow";
import { ExplainTab } from "./ExplainTab";
import { useReadingRoom } from "./ReadingRoomContext";
import type { AITab } from "./hooks/usePaneLayout";
import { useT } from "@/i18n";

const TABS: { value: AITab; icon: typeof MessageSquare }[] = [
  { value: "chat", icon: MessageSquare },
  { value: "notes", icon: StickyNote },
  { value: "explain", icon: Sparkles },
];

const contentClass =
  "mt-0 min-h-0 flex-1 overflow-hidden p-3 data-[state=active]:flex data-[state=active]:flex-col";

/** Inline-start pane: Chat | Notes | Explain over the book's shared conversation (AssistantContext). */
export const AIPane = ({ onClose }: { onClose?: () => void }) => {
  const { panes } = useReadingRoom();
  const { reader: { assistant: t }, common, dir } = useT();
  const CollapseIcon = onClose ? X : PanelLeftClose;
  const collapseLabel = onClose ? common.close : t.collapse;

  return (
    <Tabs
      value={panes.aiTab}
      dir={dir}
      onValueChange={(value) => panes.setAITab(value as AITab)}
      className="flex h-full min-w-0 flex-col"
    >
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-border px-2">
        <Button
          variant="ghost"
          size="icon"
          className={onClose ? "h-8 w-8 shrink-0 text-muted-foreground" : "order-last h-8 w-8 shrink-0 text-muted-foreground"}
          onClick={onClose ?? panes.toggleAI}
          aria-label={collapseLabel}
          title={collapseLabel}
        >
          <CollapseIcon className={onClose ? "h-4 w-4" : "h-4 w-4 rtl:rotate-180"} />
        </Button>
        <TabsList className="grid h-8 min-w-0 flex-1 grid-cols-3 p-0.5">
          {TABS.map(({ value, icon: Icon }) => (
            <TabsTrigger key={value} value={value} className="h-7 min-w-0 gap-1 px-1" title={t.tabs[value]}>
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{t.tabs[value]}</span>
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      <TabsContent value="chat" className={contentClass}>
        <ChatWindow />
      </TabsContent>
      <TabsContent value="notes" className={contentClass}>
        <NotesWindow />
      </TabsContent>
      <TabsContent value="explain" className={contentClass}>
        <ExplainTab />
      </TabsContent>
    </Tabs>
  );
};
