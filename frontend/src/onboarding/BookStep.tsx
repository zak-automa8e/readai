import { useRef } from "react";
import { BookOpen, Loader2, Upload } from "lucide-react";
import { Option } from "./Option";
import type { WelcomeCopy } from "./welcomeCopy";

export type BookChoice = { kind: "upload" | "sample"; id: string; label: string };

interface BookStepProps {
  t: WelcomeCopy;
  choice: BookChoice | null;
  /** Which choice is being added right now. */
  busy: "upload" | "sample" | null;
  onFile: (file: File) => void;
  onSample: () => void;
}

/** Step 3: upload a PDF or start with the sample. Either adds the book to the library at once. */
export const BookStep = ({ t, choice, busy, onFile, onSample }: BookStepProps) => {
  const input = useRef<HTMLInputElement>(null);
  const spin = <Loader2 className="h-[18px] w-[18px] animate-spin" />;
  return (
    <div className="flex flex-col gap-2">
      <Option
        on={choice?.kind === "upload"}
        icon={busy === "upload" ? spin : <Upload className="h-[18px] w-[18px]" />}
        title={t.upload}
        sub={busy === "upload" ? t.uploading : choice?.kind === "upload" ? <bdi dir="ltr">{choice.label}</bdi> : t.uploadSub}
        disabled={busy !== null}
        onClick={() => input.current?.click()}
      />
      <Option
        on={choice?.kind === "sample"}
        icon={busy === "sample" ? spin : <BookOpen className="h-[18px] w-[18px]" />}
        title={t.sample}
        sub={busy === "sample" ? t.adding : t.sampleSub}
        disabled={busy !== null}
        onClick={onSample}
      />
      <input
        ref={input}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onFile(file);
        }}
      />
    </div>
  );
};
