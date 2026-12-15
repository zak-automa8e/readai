import { useEffect, useSyncExternalStore } from "react";
import { LetterLine, LetterPage } from "./Letter";
import "./welcome.css";

/** What the page that turns shows: the letter as it stood when Start reading was pressed. */
export interface TurnSnapshot {
  eyebrow: string;
  lang: string;
  lines: string[];
}

const TURN_MS = 1500;

let snapshot: TurnSnapshot | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((listener) => listener());

/** Starts the page turn over whatever route comes next. Gone by itself after the turn. */
export const startTurn = (next: TurnSnapshot) => {
  snapshot = next;
  emit();
  window.setTimeout(() => {
    snapshot = null;
    emit();
  }, TURN_MS);
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

/**
 * The T3 turn: the form is already gone, the letter turns over at its spine and the reader is
 * underneath. Mounted above the routes so it outlives /welcome.
 */
export const WelcomeTurn = () => {
  const turn = useSyncExternalStore(subscribe, () => snapshot);
  useEffect(() => {
    if (turn && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      snapshot = null;
      emit();
    }
  }, [turn]);
  if (!turn) return null;

  return (
    <div className="ob-turn" aria-hidden="true">
      <LetterPage eyebrow={turn.eyebrow} className="ob-turn-page hidden lg:flex">
        {turn.lines.map((text, i) => <LetterLine key={i} text={text} lang={turn.lang} past />)}
      </LetterPage>
      <div className="ob-turn-side bg-background" />
    </div>
  );
};
