import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Globe } from "lucide-react";
import { BrandLogo } from "@/components/BrandLogo";
import { Button } from "@/components/ui/button";
import { useBooks } from "@/contexts/BooksContext";
import { useUI } from "@/contexts/UIContext";
import { toast } from "@/hooks/use-toast";
import { readPath } from "@/components/reading-room/hooks/useBookFromUrl";
import { startOnArrival } from "@/components/reading-room/startOnArrival";
import { cn } from "@/lib/utils";
import { BookStep } from "./BookStep";
import { LetterLine, LetterPage } from "./Letter";
import { Option } from "./Option";
import { VoiceStep } from "./VoiceStep";
import { startTurn } from "./WelcomeTurn";
import { playToEnd, useClip } from "./useClip";
import { useOnboardingSetup } from "./useOnboardingSetup";
import { WELCOME_COPY, guideClipId, guideLine, sampleClipId } from "./welcomeCopy";
import "./welcome.css";

const FADE_MS = 250;
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * Audio-guided onboarding (T3 on B2 + V2): the guide's lines are written on a letter as they are
 * spoken, the right side holds the step, and Start reading turns the letter over onto the reader.
 */
export const WelcomeFlow = () => {
  const { lang, setLang } = useUI();
  const { books, setCurrentBook } = useBooks();
  const navigate = useNavigate();
  const t = WELCOME_COPY[lang];
  const [step, setStep] = useState(0);
  const [voice, setVoice] = useState<string | null>(null);
  const [heardId, setHeardId] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [savedVoice, setSavedVoice] = useState<string | null>(null);
  const guide = useClip();
  const sample = useClip();
  const setup = useOnboardingSetup(t);
  const hearing = sample.playing ? heardId : null;

  // Each step speaks its line on arrival, and again when the language changes
  useEffect(() => {
    sample.stop();
    guide.play(guideClipId(step, lang));
    // The clip hooks are stable; the line to speak is all that changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, lang]);

  const hear = (id: string) => {
    if (hearing === id) return sample.stop();
    guide.stop();
    setHeardId(id);
    sample.play(sampleClipId(id, lang));
  };

  const next = () => {
    if (step === 1 && voice && voice !== savedVoice) {
      setSavedVoice(voice);
      setup.saveVoice(voice).catch((error) => {
        setSavedVoice(null);
        toast({ title: t.failed, description: error instanceof Error ? error.message : t.failedHint, variant: "destructive" });
      });
    }
    setStep((s) => Math.min(s + 1, 2));
  };

  const start = async () => {
    const { choice } = setup;
    if (!choice || !voice) return;
    setLeaving(true);
    sample.stop();
    guide.stop();
    const spoken = playToEnd(guideClipId(3, lang));
    try {
      await Promise.all([setup.voiceSaved(), new Promise((r) => window.setTimeout(r, reducedMotion() ? 0 : FADE_MS))]);
    } catch (error) {
      setLeaving(false);
      setSavedVoice(null);
      toast({ title: t.failed, description: error instanceof Error ? error.message : t.failedHint, variant: "destructive" });
      return;
    }
    startOnArrival(choice.id, spoken);
    setCurrentBook(books.find((b) => b.id === choice.id) ?? null);
    if (!reducedMotion()) {
      startTurn({ eyebrow: t.stepOf(3), lang, lines: [0, 1, 2].map((k) => guideLine(k, lang)) });
    }
    // Replaces /welcome in the history: Back from the reader does not start onboarding again
    navigate(readPath(choice.id), { replace: true });
  };

  const currentLine = (
    <LetterLine
      text={guideLine(step, lang)}
      lang={lang}
      progress={guide.progress}
      playing={guide.playing}
      replayLabel={t.replay}
      onReplay={() => guide.play(guideClipId(step, lang))}
    />
  );

  const ready = step === 1 ? voice !== null : step === 2 ? setup.choice !== null && setup.busy === null && voice !== null : true;

  return (
    <main className="grid h-full overflow-y-auto bg-background lg:grid-cols-2">
      <LetterPage eyebrow={t.stepOf(step + 1)} className="hidden lg:flex">
        {[...Array(step)].map((_, k) => <LetterLine key={k} text={guideLine(k, lang)} lang={lang} past />)}
        {currentLine}
      </LetterPage>

      <section className="flex items-center justify-center p-6 lg:p-12">
        <div className={cn("flex w-full max-w-[400px] flex-col gap-[22px] transition-opacity duration-200", leaving && "opacity-0")}>
          <BrandLogo className="h-[30px] self-start" />
          <div className="lg:hidden">{currentLine}</div>
          <div>
            <h1 className="text-[26px] font-semibold">{t.titles[step]}</h1>
            <p className="mt-1 text-muted-foreground">{t.subs[step]}</p>
          </div>

          {step === 0 && (
            <div className="flex flex-col gap-2">
              <Option on={lang === "en"} icon={<Globe className="h-[18px] w-[18px]" />} title="English" sub={t.langSub.en} onClick={() => setLang("en")} />
              <Option on={lang === "ar"} icon={<Globe className="h-[18px] w-[18px]" />} title={<span lang="ar">العربية</span>} sub={t.langSub.ar} onClick={() => setLang("ar")} />
            </div>
          )}
          {step === 1 && <VoiceStep t={t} lang={lang} voice={voice} hearing={hearing} onHear={hear} onPick={setVoice} />}
          {step === 2 && <BookStep t={t} choice={setup.choice} busy={setup.busy} onFile={setup.addUpload} onSample={setup.addSample} />}

          <div className="flex items-center justify-between gap-3">
            {step > 0 ? <Button variant="ghost" onClick={() => setStep((s) => s - 1)} disabled={leaving}>{t.back}</Button> : <span />}
            {step < 2 ? (
              <Button onClick={next} disabled={!ready}>{t.next}</Button>
            ) : (
              <Button onClick={start} disabled={!ready || leaving}>{t.start}</Button>
            )}
          </div>
        </div>
      </section>
    </main>
  );
};
