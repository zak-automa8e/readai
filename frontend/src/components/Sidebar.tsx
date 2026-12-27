import { useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { navigationItems, useAccount } from "@/components/navigation";
import { AccountIdentity } from "@/components/AccountIdentity";
import {
  Settings, 
  ChevronLeft,
  ChevronRight,
  User,
  LogOut
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { BrandLogo } from "@/components/BrandLogo";
import { useT } from "@/i18n";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export const Sidebar = () => {
  const { sidebar: t, dir } = useT();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { name, email, planLabel, signOut } = useAccount();

  const toggleSidebar = () => {
    setIsCollapsed(!isCollapsed);
  };

  const handleSignOut = async () => {
    await signOut();
  };

  return (
    <aside className={cn(
      "h-full flex flex-col bg-card border-e border-border transition-[width] duration-200",
      isCollapsed ? "w-14" : "w-60"
    )}>
      {/* Header */}
      <div className={cn(
        "flex items-center h-14",
        isCollapsed ? "justify-center px-2" : "justify-between ps-5 pe-3"
      )}>
        {!isCollapsed && (
          <div className="flex items-center">
            <BrandLogo className="h-7" />
          </div>
        )}
        <Button
          variant="ghost"
          size="sm"
          onClick={toggleSidebar}
          className="text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          {isCollapsed ? (
            <ChevronRight className="h-4 w-4 rtl:rotate-180" />
          ) : (
            <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
          )}
        </Button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-2 space-y-0.5">
        {navigationItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          
          return (
            <Button
              key={item.path}
              variant="ghost"
              className={cn(
                "w-full h-9 justify-start text-start transition-colors",
                isActive
                  ? "bg-muted text-foreground hover:bg-muted hover:text-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
                isCollapsed ? "px-2 justify-center" : "px-3"
              )}
              onClick={() => navigate(item.path)}
            >
              <Icon className={cn(
                "h-4 w-4",
                isCollapsed ? "" : "me-2"
              )} />
              {!isCollapsed && (
                <span className={cn("text-sm", isActive && "font-medium")}>{t[item.label]}</span>
              )}
            </Button>
          );
        })}
      </nav>

      {/* Footer */}
      <div className="p-3 border-t border-border">
        {!isCollapsed ? (
          <DropdownMenu dir={dir}>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="w-full justify-start p-2 h-auto">
                <div className="flex w-full min-w-0 items-center gap-2 text-muted-foreground">
                  <User className="h-4 w-4" />
                  <div className="flex min-w-0 flex-col text-start">
                    <span className="truncate text-sm font-medium text-foreground" title={name}>
                      {name}
                    </span>
                    <span className="text-xs text-muted-foreground">{planLabel}</span>
                  </div>
                </div>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <AccountIdentity name={name} email={email} />
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/settings')}>
                <Settings className="me-2 h-4 w-4" />
                {t.settings}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut}>
                <LogOut className="me-2 h-4 w-4" />
                {t.signOut}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        ) : (
          <DropdownMenu dir={dir}>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="sm"
                className="w-full text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <User className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56">
              <DropdownMenuLabel>
                <AccountIdentity name={name} email={email} />
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={() => navigate('/settings')}>
                <Settings className="me-2 h-4 w-4" />
                {t.settings}
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handleSignOut}>
                <LogOut className="me-2 h-4 w-4" />
                {t.signOut}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
    </aside>
  );
};
