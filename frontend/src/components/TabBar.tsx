import { Link, useLocation, useNavigate } from "react-router-dom";
import { Ellipsis, LogOut } from "lucide-react";
import { navigationItems, useAccount } from "@/components/navigation";
import { AccountIdentity } from "@/components/AccountIdentity";
import { cn } from "@/lib/utils";
import { useT } from "@/i18n";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const tabItems = navigationItems.slice(0, 4);
const moreItems = navigationItems.slice(4);

const tabClass = (isActive: boolean) =>
  cn(
    "flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-sm text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
    isActive ? "font-semibold text-foreground" : "text-muted-foreground"
  );

/** The navigation under 768px: four pages, and the rest behind "More". */
export const TabBar = () => {
  const { sidebar: t, dir } = useT();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { name, email, planLabel, signOut } = useAccount();
  const moreActive = moreItems.some((item) => item.path === pathname);

  return (
    <nav aria-label={t.navigation} className="flex shrink-0 border-t border-border bg-card pb-[env(safe-area-inset-bottom)]">
      {tabItems.map(({ icon: Icon, label, path }) => {
        const isActive = pathname === path;
        return (
          <Link key={path} to={path} className={tabClass(isActive)} aria-current={isActive ? "page" : undefined}>
            <Icon className="h-5 w-5 shrink-0" />
            <span className="max-w-full truncate">{label === "voices" ? t.voicesTab : t[label]}</span>
          </Link>
        );
      })}
      <DropdownMenu dir={dir}>
        <DropdownMenuTrigger className={tabClass(moreActive)} aria-current={moreActive ? "page" : undefined}>
          <Ellipsis className="h-5 w-5 shrink-0" />
          <span className="max-w-full truncate">{t.more}</span>
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" collisionPadding={8} className="w-56">
          <DropdownMenuLabel>
            <AccountIdentity name={name} email={email} />
            <span className="block text-xs font-normal text-muted-foreground">{planLabel}</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {moreItems.map(({ icon: Icon, label, path }) => (
            <DropdownMenuItem
              key={path}
              className={cn("min-h-11", pathname === path && "font-semibold")}
              aria-current={pathname === path ? "page" : undefined}
              onClick={() => navigate(path)}
            >
              <Icon className="me-2 h-4 w-4" />
              {t[label]}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-11" onClick={() => signOut()}>
            <LogOut className="me-2 h-4 w-4" />
            {t.signOut}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
};
