import { BookOpen, Home, Mic2, PieChart, Search, Settings } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { usePlan } from "@/hooks/usePlan";
import { useT } from "@/i18n";

export const navigationItems = [
  { icon: Home, label: "home", path: "/" },
  { icon: BookOpen, label: "library", path: "/library" },
  { icon: Search, label: "discover", path: "/discover" },
  { icon: Mic2, label: "voices", path: "/voices" },
  { icon: PieChart, label: "analytics", path: "/analytics" },
  { icon: Settings, label: "settings", path: "/settings" },
] as const;

const looksLikeEmail = /^\S+@\S+$/;

export const useAccount = () => {
  const { sidebar: t } = useT();
  const { user, signOut } = useAuth();
  const plan = usePlan(Boolean(user));
  const email = user?.email ?? "";
  // Some accounts have their email stored as the display name
  const given = user?.display_name?.trim() || email;
  const name = looksLikeEmail.test(given) ? given.split("@")[0] : given;

  return {
    name: name || t.user,
    email,
    planLabel: plan.data ? t.plan(plan.data.plan, plan.data.name) : "",
    signOut,
  };
};
