import { Sidebar } from "../Sidebar";
import { MiniPlayerDock } from "../reading-room/PlaybackHost";
import { cn } from "@/lib/utils";

interface AppLayoutProps {
  children: React.ReactNode;
  className?: string;
}

export const AppLayout = ({ children, className }: AppLayoutProps) => (
  <div className="flex h-screen w-full overflow-hidden bg-background">
    <Sidebar />
    <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
      <main className={cn("min-h-0 flex-1 overflow-hidden", className)}>{children}</main>
      {/* The mini player docks here while a book plays elsewhere; empty otherwise */}
      <MiniPlayerDock />
    </div>
  </div>
);
