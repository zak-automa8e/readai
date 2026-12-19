import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { sharingService, type NarratorOption } from "@/services/sharingService";
import { useT, voiceLabel } from "@/i18n";

interface NarratorSelectProps {
  bookId: string;
  /** The owner's pick; null follows the server's choice. */
  value: string | null;
  onChange: (value: string, name: string) => void;
  disabled?: boolean;
}

/** The voice readers hear the book in by default, with how much of the book each voice has voiced. */
export function NarratorSelect({ bookId, value, onChange, disabled }: NarratorSelectProps) {
  const { dialogs: { share: t }, common, dir, voiceNames } = useT();
  const { data } = useQuery({
    queryKey: ["narrator-options", bookId],
    queryFn: () => sharingService.getNarratorOptions(bookId),
    retry: false,
  });

  // Quiet while loading or when the options can't be had: the rest of the dialog works without them
  if (!data?.options.length) return null;

  const selected = value ?? data.selected ?? undefined;
  const label = (option: NarratorOption) => (
    <>
      {t.shareVoiceOption.split(/(\{name\}|\{time\})/).map((part, i) => (
        <Fragment key={i}>
          {part === "{name}" ? <bdi>{voiceLabel(voiceNames, option.name)}</bdi> : part === "{time}" ? common.allowance(option.seconds) : part}
        </Fragment>
      ))}
    </>
  );

  return (
    <div className="space-y-2">
      <Label htmlFor="share-voice">{t.shareVoiceLabel}</Label>
      <Select dir={dir} value={selected} onValueChange={(v) => onChange(v, data.options.find((o) => o.value === v)?.name ?? "")} disabled={disabled}>
        <SelectTrigger id="share-voice">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {data.options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.seconds > 0 ? label(option) : <bdi>{voiceLabel(voiceNames, option.name)}</bdi>}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <p className="text-sm text-muted-foreground">{t.shareVoiceHelp}</p>
    </div>
  );
}
