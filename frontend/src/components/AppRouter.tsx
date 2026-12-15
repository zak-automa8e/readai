import { Routes, Route, Navigate, useLocation } from "react-router-dom";
import Index from "@/pages/Index";
import Library from "@/pages/Library";
import Home from "@/pages/Home";
import Settings from "@/pages/Settings";
import Discover from "@/pages/Discover";
import VoiceStudio from "@/pages/VoiceStudio";
import Analytics from "@/pages/Analytics";
import PDFTest from "@/pages/PDFTest";
import Welcome from "@/pages/Welcome";
import { WelcomeTurn } from "@/onboarding/WelcomeTurn";
import { AppLayout } from "@/components/layouts/AppLayout";
import { ReadingLayout } from "@/components/layouts/ReadingLayout";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { PlaybackHost } from "@/components/reading-room/PlaybackHost";

export const AppRouter = () => {
  const location = useLocation();
  const isReading = location.pathname === '/read';
  const isWelcome = location.pathname === '/welcome';
  const isPdfTest = location.pathname === '/pdf-test';

  // Non-protected PDF test route
  if (isPdfTest) {
    return <PDFTest />;
  }

  return (
    <ProtectedRoute>
      <PlaybackHost>
        <WelcomeTurn />
        {isWelcome ? (
          <Welcome />
        ) : isReading ? (
          <ReadingLayout>
            <Index />
          </ReadingLayout>
        ) : (
          <AppLayout>
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="/dashboard" element={<Navigate to="/" replace />} />
              <Route path="/library" element={<Library />} />
              <Route path="/discover" element={<Discover />} />
              <Route path="/voices" element={<VoiceStudio />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/analytics" element={<Analytics />} />
              <Route path="/pdf-test" element={<PDFTest />} />
              {/* Fallback for unknown routes */}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </AppLayout>
        )}
      </PlaybackHost>
    </ProtectedRoute>
  );
};
