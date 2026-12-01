import { ReaderSlot } from "@/components/reading-room/PlaybackHost";
import { useBookFromUrl } from "@/components/reading-room/hooks/useBookFromUrl";

export default function Index() {
  // The open book lives in the address (?book=), so a reload reopens it; no book → Library.
  // The room itself is mounted by PlaybackHost and drawn into this slot.
  useBookFromUrl();
  return <ReaderSlot />;
}
