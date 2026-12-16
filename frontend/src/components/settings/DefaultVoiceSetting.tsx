import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useT, voiceLabel } from "@/i18n";
import { voicePersonaService } from "@/services/voicePersonaService";

/** The voice a book starts with in the reader (the persona marked default in Voice Studio). */
export const DefaultVoiceSetting = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { dir, settings: { voice: t }, voiceNames } = useT();
  const personas = useQuery({ queryKey: ["voice-personas", "my"], queryFn: voicePersonaService.getMyPersonas });
  const setDefault = useMutation({
    mutationFn: (id: string) => voicePersonaService.updatePersona(id, { is_default: true }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["voice-personas"] }),
    onError: () => toast({ title: t.changeFailed, variant: "destructive" }),
  });

  const list = personas.data || [];
  const current = list.find((p) => p.is_default);

  return (
    <div className="space-y-2">
      <Label htmlFor="default-voice">{t.label}</Label>
      {personas.isLoading ? (
        <p className="text-sm text-muted-foreground">{t.loading}</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {t.none} <Link to="/voices" className="text-primary hover:underline">{t.create}</Link>
        </p>
      ) : (
        <>
          <Select dir={dir} value={current?.id} onValueChange={(id) => setDefault.mutate(id)} disabled={setDefault.isPending}>
            <SelectTrigger id="default-voice"><SelectValue placeholder={t.standard} /></SelectTrigger>
            <SelectContent>
              {list.map((p) => <SelectItem key={p.id} value={p.id}><span dir="auto">{voiceLabel(voiceNames, p.name)}</span></SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-sm text-muted-foreground">{t.hint} <Link to="/voices" className="text-primary hover:underline">{t.edit}</Link></p>
        </>
      )}
    </div>
  );
};
