import { AudioLines, Plus } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectSeparator, SelectTrigger, SelectValue } from "../ui/select";
import { Tooltip, TooltipContent, TooltipTrigger } from "../ui/tooltip";
import { BASE_VOICE_NAME, BASE_VOICE_OPTION, BOOK_NARRATOR_OPTION } from "./hooks/useVoiceChoice";
import { usePlayback } from "./ReadingRoomContext";
import { useT, voiceLabel } from "@/i18n";

const CREATE_VOICE = "__create-voice__";

/** Who reads the book: the base voice or one of the reader's voice personas. */
export const VoiceSelect = () => {
  const { voiceSelectValue, setVoiceChoice, isLoadingPersonas, personas, hasNarrator, narratorName } = usePlayback();
  const navigate = useNavigate();
  const { reader: { room: { voice: t } }, dir, voiceNames } = useT();

  const onChange = (value: string) => {
    if (value === CREATE_VOICE) navigate("/voices");
    else setVoiceChoice(value);
  };

  const [bookVoicePre, bookVoicePost = ""] = t.bookVoice.split("{name}");

  return (
    <Select dir={dir} value={voiceSelectValue} onValueChange={onChange} disabled={isLoadingPersonas}>
      <Tooltip>
        <TooltipTrigger asChild>
          <SelectTrigger className="h-8 w-44 gap-1.5 text-xs" aria-label={t.label}>
            <AudioLines className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span className="min-w-0 flex-1 truncate text-start">
              <SelectValue placeholder={t.placeholder} />
            </span>
          </SelectTrigger>
        </TooltipTrigger>
        <TooltipContent side="top">{hasNarrator ? t.bookVoiceTip : t.tip}</TooltipContent>
      </Tooltip>
      <SelectContent>
        {hasNarrator && (
          <SelectItem value={BOOK_NARRATOR_OPTION}>
            {narratorName ? (
              <>{bookVoicePre}<bdi>{voiceLabel(voiceNames, narratorName)}</bdi>{bookVoicePost}</>
            ) : t.bookVoiceUnnamed}
          </SelectItem>
        )}
        <SelectItem value={BASE_VOICE_OPTION}>{t.base}<bdi>{voiceLabel(voiceNames, BASE_VOICE_NAME)}</bdi>{t.baseEnd}</SelectItem>
        {personas?.map(persona => (
          <SelectItem key={persona.id} value={persona.id}>
            <span dir="auto">{voiceLabel(voiceNames, persona.name)}</span>{persona.is_default ? t.isDefault : ""}
          </SelectItem>
        ))}
        {!personas?.length && (
          <>
            <SelectSeparator />
            <SelectItem value={CREATE_VOICE}>
              <span className="flex items-center gap-1.5">
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                {t.create}
              </span>
            </SelectItem>
          </>
        )}
      </SelectContent>
    </Select>
  );
};
