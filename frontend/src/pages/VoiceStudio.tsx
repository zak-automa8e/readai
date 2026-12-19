import { ContentLayout } from "@/components/layouts/ContentLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

import {
  Play,
  Pause,
  Plus,
  User,
  Crown,
  Trash2,
  Edit
} from "lucide-react";
import { useState, MouseEvent } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { voicePersonaService } from "@/services/voicePersonaService";
import { VoicePersona } from "@/types/voicePersona";
import { VoiceCreationModal } from "@/components/voice/VoiceCreationModal";
import { toast } from "sonner";
import { formatAgo } from "@/lib/readingProgress";
import { num, useT, voiceLabel } from "@/i18n";
import { cn } from "@/lib/utils";

const panel = "rounded-lg border border-border bg-card p-[18px]";
const iconBtn = "inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground disabled:opacity-50";

const VoiceStudio = () => {
  const queryClient = useQueryClient();
  const { lang, common, library, voice: t, voiceNames } = useT();
  const [currentlyPlaying, setCurrentlyPlaying] = useState<string | null>(null);
  const [audioElement, setAudioElement] = useState<HTMLAudioElement | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingPersona, setEditingPersona] = useState<VoicePersona | null>(null);
  const [selectedVoiceId, setSelectedVoiceId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const shown = (value: string) => t.values[value] ?? value;

  // --- Queries ---
  const { data: personas, isLoading } = useQuery({
    queryKey: ['voice-personas', 'my'],
    queryFn: voicePersonaService.getMyPersonas
  });

  const usage = useQuery({
    queryKey: ['voice-personas', 'usage'],
    queryFn: voicePersonaService.getMyVoiceUsage,
    enabled: Boolean(personas?.length)
  });

  const selectedVoice = personas?.find(p => p.id === selectedVoiceId) || personas?.[0];
  const selectedUsage = selectedVoice ? usage.data?.[selectedVoice.id] : undefined;

  // --- Mutations ---
  const deleteMutation = useMutation({
    mutationFn: voicePersonaService.deletePersona,
    onSuccess: () => {
      toast.success(t.deleted);
      queryClient.invalidateQueries({ queryKey: ['voice-personas'] });
    },
    onError: () => toast.error(t.deleteFailed)
  });

  const updateMutation = useMutation({
    mutationFn: (data: { id: string, updates: any }) =>
      voicePersonaService.updatePersona(data.id, data.updates),
    onSuccess: () => {
      toast.success(t.updated);
      queryClient.invalidateQueries({ queryKey: ['voice-personas'] });
    }
  });

  // --- Handlers ---

  const handlePlayPreview = async (persona: VoicePersona) => {
    if (currentlyPlaying === persona.id && audioElement) {
      audioElement.pause();
      setCurrentlyPlaying(null);
      return;
    }

    if (currentlyPlaying && audioElement) {
      audioElement.pause();
    }

    // Prioritize stored preview URL if available
    let url = persona.preview_audio_url;

    if (!url) {
      // Fallback: Generate on the fly (might be slower)
      try {
        toast.loading(t.generating);
        const blob = await voicePersonaService.previewVoice({
          base_voice_name: persona.base_voice_name,
          pace: persona.pace,
          tone: persona.tone,
          emotion: persona.emotion
        });
        url = URL.createObjectURL(blob);
        toast.dismiss();
      } catch (e) {
        toast.error(t.previewFailed);
        return;
      }
    }

    const audio = new Audio(url);
    setAudioElement(audio);
    setCurrentlyPlaying(persona.id);

    audio.play().catch(e => {
      console.error("Play error", e);
      toast.error(t.playbackFailed);
    });

    audio.onended = () => setCurrentlyPlaying(null);
  };

  const handleDelete = (e: MouseEvent, id: string) => {
    e.stopPropagation();
    setDeletingId(id);
  };

  const confirmDelete = () => {
    if (deletingId) deleteMutation.mutate(deletingId);
    setDeletingId(null);
  };

  const handleEdit = (e: MouseEvent, persona: VoicePersona) => {
    e.stopPropagation();
    setEditingPersona(persona);
    setIsCreateOpen(true);
  };

  const handleModalClose = (open: boolean) => {
    setIsCreateOpen(open);
    if (!open) setEditingPersona(null);
  };

  const createButton = (
    <Button className="gap-1.5" onClick={() => setIsCreateOpen(true)}>
      <Plus className="h-4 w-4" /> {t.create}
    </Button>
  );

  if (isLoading) {
    return (
      <ContentLayout title={t.title} description={t.loadingDescription}>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3" aria-busy="true">
          {Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-40 w-full rounded-lg" />)}
        </div>
      </ContentLayout>
    );
  }

  return (
    <ContentLayout title={t.title} description={t.description} actions={personas?.length ? createButton : undefined}>
      {!personas || personas.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 rounded-lg border border-dashed border-border px-4 py-12 text-center text-muted-foreground">
          <User className="h-8 w-8" />
          <h3 className="font-serif text-lg font-semibold text-foreground">{t.none}</h3>
          <Button onClick={() => setIsCreateOpen(true)} className="mt-2 gap-1.5"><Plus className="h-4 w-4" /> {t.getStarted}</Button>
        </div>
      ) : (
        <div className="space-y-8">
          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {personas.map((voice: VoicePersona) => (
              <article
                key={voice.id}
                className={cn(
                  "group cursor-pointer rounded-lg border border-border bg-card p-4 transition-colors hover:border-primary/40",
                  selectedVoice?.id === voice.id && "border-primary",
                )}
                onClick={() => setSelectedVoiceId(voice.id)}
              >
                <div className="flex items-start gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                    <User className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 dir="auto" className="truncate font-serif text-[15px] font-semibold">{voiceLabel(voiceNames, voice.name)}</h3>
                      {voice.is_featured && <Crown className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />}
                      {voice.is_default && <Badge variant="outline" className="px-1.5 py-0 text-[11px] font-normal">{t.isDefault}</Badge>}
                    </div>
                    <p className="truncate text-[12.5px] text-muted-foreground">
                      <bdi>{voiceLabel(voiceNames, voice.base_voice_name)}</bdi> · {shown(voice.emotion)}
                    </p>
                  </div>
                </div>

                <p dir={voice.description ? "auto" : undefined} className="mt-3 line-clamp-2 min-h-[2.5rem] text-[12.5px] text-muted-foreground">
                  {voice.description || t.noDescription}
                </p>

                <div className="mt-3 flex flex-wrap gap-1">
                  <Badge variant="outline" className="px-1.5 py-0 text-[11px] font-normal">{shown(voice.pace)}</Badge>
                  <Badge variant="outline" className="px-1.5 py-0 text-[11px] font-normal">{shown(voice.tone)}</Badge>
                </div>

                <div className="mt-4 flex items-center gap-1">
                  <Button
                    size="sm"
                    variant="outline"
                    className="flex-1 gap-1.5"
                    onClick={(e) => {
                      e.stopPropagation();
                      handlePlayPreview(voice);
                    }}
                  >
                    {currentlyPlaying === voice.id ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3 rtl:-scale-x-100" />}
                    {t.preview}
                  </Button>
                  <button className={iconBtn} aria-label={library.edit} title={library.edit} onClick={(e) => handleEdit(e, voice)}>
                    <Edit className="h-4 w-4" />
                  </button>
                  <button className={cn(iconBtn, "hover:text-destructive")} aria-label={common.delete} title={common.delete} onClick={(e) => handleDelete(e, voice.id)}>
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </article>
            ))}
          </section>

          {selectedVoice && (
            <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <h2 className="font-serif text-xl font-semibold">{t.selected}</h2>
                <div className={panel}>
                  <div className="flex items-center gap-4">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                      <User className="h-7 w-7" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <h3 dir="auto" className="truncate font-serif text-lg font-semibold">{voiceLabel(voiceNames, selectedVoice.name)}</h3>
                        {selectedVoice.is_default && <Badge variant="outline" className="px-1.5 py-0 text-[11px] font-normal">{t.isDefault}</Badge>}
                      </div>
                      <p className="truncate text-[12.5px] text-muted-foreground">
                        <bdi>{voiceLabel(voiceNames, selectedVoice.base_voice_name)}</bdi> · {shown(selectedVoice.pace)}
                      </p>
                    </div>
                  </div>

                  <p className="mt-4 rounded-md bg-muted p-3 text-[12.5px] text-muted-foreground">
                    <strong className="font-medium text-foreground">{t.promptLogic}</strong>
                    {t.promptBody(shown(selectedVoice.pace), shown(selectedVoice.tone), shown(selectedVoice.emotion))}
                  </p>

                  <div className="mt-4 flex gap-2">
                    <Button className="flex-1 gap-2" onClick={() => handlePlayPreview(selectedVoice)}>
                      {currentlyPlaying === selectedVoice.id ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 rtl:-scale-x-100" />}
                      {currentlyPlaying === selectedVoice.id ? t.stop : t.playPreview}
                    </Button>
                    {!selectedVoice.is_default && (
                      <Button variant="outline" className="flex-1" onClick={() => updateMutation.mutate({ id: selectedVoice.id, updates: { is_default: true } })}>
                        {t.setDefault}
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <h2 className="font-serif text-xl font-semibold">{t.usage}</h2>
                <div className={panel}>
                  {usage.isError ? (
                    <p className="text-[12.5px] text-muted-foreground">{t.usageFailed} <button className="text-primary hover:underline" onClick={() => usage.refetch()}>{t.tryAgain}</button></p>
                  ) : !selectedUsage ? (
                    <p className="text-[12.5px] text-muted-foreground">{t.loading}</p>
                  ) : (
                    <dl className="space-y-2.5 text-[12.5px]">
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">{t.minutesListened}</dt>
                        <dd className="tabular-nums"><bdi>{num(Math.round(selectedUsage.seconds / 60), lang)}</bdi></dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">{t.books}</dt>
                        <dd className="tabular-nums"><bdi>{num(selectedUsage.books, lang)}</bdi></dd>
                      </div>
                      <div className="flex justify-between gap-3">
                        <dt className="text-muted-foreground">{t.lastListened}</dt>
                        <dd><bdi>{selectedUsage.lastHeardAt ? formatAgo(selectedUsage.lastHeardAt, lang) : t.notYet}</bdi></dd>
                      </div>
                      <p className="pt-1 text-[11.5px] text-muted-foreground">{t.usageNote}</p>
                    </dl>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      <VoiceCreationModal
        open={isCreateOpen}
        onOpenChange={handleModalClose}
        onSuccess={() => {
          queryClient.invalidateQueries({ queryKey: ['voice-personas'] });
          setIsCreateOpen(false);
        }}
        initialData={editingPersona}
      />

      <AlertDialog open={deletingId !== null} onOpenChange={(open) => !open && setDeletingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{common.delete}</AlertDialogTitle>
            <AlertDialogDescription>{t.confirmDelete}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{common.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete}>{common.delete}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ContentLayout>
  );
};

export default VoiceStudio;
