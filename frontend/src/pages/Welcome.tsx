import { Navigate, useLocation } from "react-router-dom";
import { WelcomeFlow } from "@/onboarding/WelcomeFlow";

/** Onboarding after sign-up. Only reached straight from creating an account (navigation state); anyone else goes home. */
export default function Welcome() {
  const { state } = useLocation();
  if (!state?.onboarding) return <Navigate to="/" replace />;
  return <WelcomeFlow />;
}
