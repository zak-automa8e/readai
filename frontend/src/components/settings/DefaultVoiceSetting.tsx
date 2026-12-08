import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { voicePersonaService } from "@/services/voicePersonaService";

/** The voice a book starts with in the reader (the persona marked default in Voice Studio). */
export const DefaultVoiceSetting = () => {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const personas = useQuery({ queryKey: ["voice-personas", "my"], queryFn: voicePersonaService.getMyPersonas });
  const setDefault = useMutation({
    mutationFn: (id: string) => voicePersonaService.updatePersona(id, { is_default: true }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["voice-personas"] }),
    onError: () => toast({ title: "Couldn't change the default voice", variant: "destructive" }),
  });

  const list = personas.data || [];
  const current = list.find((p) => p.is_default);

  return (
    <div className="space-y-2">
      <Label htmlFor="default-voice">Default voice</Label>
      {personas.isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : list.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Books use Narwi's standard voice. <Link to="/voices" className="text-primary hover:underline">Create a voice in Voice Studio</Link>
        </p>
      ) : (
        <>
          <Select value={current?.id} onValueChange={(id) => setDefault.mutate(id)} disabled={setDefault.isPending}>
            <SelectTrigger id="default-voice"><SelectValue placeholder="Narwi's standard voice" /></SelectTrigger>
            <SelectContent>
              {list.map((p) => <SelectItem key={p.id} value={p.id}><span dir="auto">{p.name}</span></SelectItem>)}
            </SelectContent>
          </Select>
          <p className="text-sm text-muted-foreground">You can still pick another voice for a book in the reader. <Link to="/voices" className="text-primary hover:underline">Edit voices</Link></p>
        </>
      )}
    </div>
  );
};
