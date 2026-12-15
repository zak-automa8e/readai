import { useEffect, useRef } from "react";
import { takeStartOnArrival } from "../startOnArrival";

interface Params {
  bookId: string | undefined;
  /** The player can take a play press: voice known, segment player chosen. */
  ready: boolean;
  /** The book has no segment player (Read mode, or none could start): drop the request. */
  unavailable: boolean;
  start: () => void;
}

/** Presses play once for a reader that /welcome handed a request to (see startOnArrival). */
export const useStartOnArrival = ({ bookId, ready, unavailable, start }: Params) => {
  const startRef = useRef(start);
  startRef.current = start;

  useEffect(() => {
    if (!bookId || !(ready || unavailable)) return;
    const after = takeStartOnArrival(bookId);
    if (after && ready) void after.then(() => startRef.current());
  }, [bookId, ready, unavailable]);
};
