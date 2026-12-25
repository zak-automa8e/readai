import { useState, useEffect, useRef } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Slider } from "@/components/ui/slider";
import { Play, Pause, Loader2, Save } from "lucide-react";
import { voicePersonaService } from "@/services/voicePersonaService";
import { VoicePersona } from "@/types/voicePersona";
import { toast } from "sonner";
import { useT, voiceLabel } from "@/i18n";

const PACES: VoicePersona['pace'][] = ["slow", "normal", "fast"];
const TONES: VoicePersona['tone'][] = ["neutral", "warm", "professional", "dramatic"];
const EMOTIONS: VoicePersona['emotion'][] = ["calm", "enthusiastic", "serious", "gentle"];

interface VoiceCreationModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSuccess: () => void;
    initialData?: VoicePersona | null; // If editing
}

export const VoiceCreationModal = ({ open, onOpenChange, onSuccess, initialData }: VoiceCreationModalProps) => {
    const { dir, common, voice, voiceNames } = useT();
    const t = voice.modal;
    const [loading, setLoading] = useState(false);
    const [previewLoading, setPreviewLoading] = useState(false);
    const [audioUrl, setAudioUrl] = useState<string | null>(null);
    const [isPlaying, setIsPlaying] = useState(false);
    const [audioElement, setAudioElement] = useState<HTMLAudioElement | null>(null);
    const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
    // Bumped whenever the preview goes stale, so a late reply is ignored
    const previewRun = useRef(0);

    const clearPreview = () => {
        previewRun.current += 1;
        setAudioUrl(null);
        setAudioBlob(null);
    };

    const [formData, setFormData] = useState<{
        name: string;
        description: string;
        base_voice_name: string;
        pace: VoicePersona['pace'];
        tone: VoicePersona['tone'];
        emotion: VoicePersona['emotion'];
    }>({
        name: "",
        description: "",
        base_voice_name: "Enceladus",
        pace: "normal",
        tone: "neutral",
        emotion: "calm"
    });

    // Reset form when opening
    useEffect(() => {
        if (open) {
            if (initialData) {
                setFormData({
                    name: initialData.name,
                    description: initialData.description || "",
                    base_voice_name: initialData.base_voice_name,
                    pace: initialData.pace,
                    tone: initialData.tone,
                    emotion: initialData.emotion
                });
            } else {
                setFormData({
                    name: "",
                    description: "",
                    base_voice_name: "Enceladus",
                    pace: "normal",
                    tone: "neutral",
                    emotion: "calm"
                });
            }
            clearPreview();
        }
    }, [open, initialData]);

    // Handle Play/Stop Preview
    const handlePreview = async () => {
        if (isPlaying && audioElement) {
            audioElement.pause();
            audioElement.currentTime = 0;
            setIsPlaying(false);
            return;
        }

        if (audioUrl) {
            const audio = new Audio(audioUrl);
            setAudioElement(audio);
            audio.onended = () => setIsPlaying(false);
            audio.play();
            setIsPlaying(true);
            return;
        }

        try {
            setPreviewLoading(true);
            const run = previewRun.current;
            const blob = await voicePersonaService.previewVoice({
                base_voice_name: formData.base_voice_name,
                pace: formData.pace,
                tone: formData.tone,
                emotion: formData.emotion
            });

            if (run !== previewRun.current) return;
            setAudioBlob(blob); // Store for saving
            const url = URL.createObjectURL(blob);
            setAudioUrl(url);

            const audio = new Audio(url);
            setAudioElement(audio);
            audio.onended = () => setIsPlaying(false);
            audio.play();
            setIsPlaying(true);
        } catch (error: any) {
            if (error.message === 'Rate limit exceeded' || error.status === 429) {
                toast.error(t.rateLimit);
            } else {
                toast.error(t.previewFailed);
            }
            console.error(error);
        } finally {
            setPreviewLoading(false);
        }
    };

    // Helpers
    const blobToBase64 = (blob: Blob): Promise<string> => {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
                const base64String = reader.result as string;
                // Remove data url prefix (e.g. "data:audio/wav;base64,")
                const base64 = base64String.split(',')[1];
                resolve(base64);
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
        });
    };

    const handleSave = async () => {
        if (!formData.name) {
            toast.error(t.nameRequired);
            return;
        }

        try {
            setLoading(true);

            let preview_audio: string | undefined;
            if (audioBlob) {
                preview_audio = await blobToBase64(audioBlob);
            }

            const settingsChanged = initialData
                && (['base_voice_name', 'pace', 'tone', 'emotion'] as const).some((key) => formData[key] !== initialData[key]);
            const payload = { ...formData, preview_audio: preview_audio ?? (settingsChanged ? null : undefined) };

            if (initialData) {
                await voicePersonaService.updatePersona(initialData.id, payload);
                toast.success(t.savedUpdated);
            } else {
                await voicePersonaService.createPersona(payload);
                toast.success(t.savedCreated);
            }
            onSuccess();
            onOpenChange(false);
        } catch (error) {
            toast.error(t.saveFailed);
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    // When settings change, clear previous preview
    const handleChange = (field: string, value: any) => {
        setFormData(prev => ({ ...prev, [field]: value }));
        if (field !== 'name' && field !== 'description') {
            clearPreview();
        }
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>{initialData ? t.edit : t.create}</DialogTitle>
                    <DialogDescription>
                        {t.description}
                    </DialogDescription>
                </DialogHeader>

                <div className="space-y-4 py-4">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="name">{t.name}</Label>
                            <Input
                                id="name"
                                value={formData.name}
                                onChange={(e) => handleChange('name', e.target.value)}
                                placeholder={t.namePlaceholder}
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="base">{t.baseVoice}</Label>
                            <Select
                                dir={dir}
                                value={formData.base_voice_name}
                                onValueChange={(v) => handleChange('base_voice_name', v)}
                            >
                                <SelectTrigger>
                                    <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                    {Object.entries(t.baseVoices).map(([name, kind]) => (
                                        <SelectItem key={name} value={name}><bdi>{voiceLabel(voiceNames, name)}</bdi> ({kind})</SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label htmlFor="description">{t.optionalDescription}</Label>
                        <Input
                            id="description"
                            value={formData.description}
                            onChange={(e) => handleChange('description', e.target.value)}
                            placeholder={t.descriptionPlaceholder}
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label>{t.pace}</Label>
                            <Select dir={dir} value={formData.pace} onValueChange={(v) => handleChange('pace', v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {PACES.map((v) => <SelectItem key={v} value={v}>{t.options[v]}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-2">
                            <Label>{t.tone}</Label>
                            <Select dir={dir} value={formData.tone} onValueChange={(v) => handleChange('tone', v)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent>
                                    {TONES.map((v) => <SelectItem key={v} value={v}>{t.options[v]}</SelectItem>)}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <Label>{t.emotion}</Label>
                        <Select dir={dir} value={formData.emotion} onValueChange={(v) => handleChange('emotion', v)}>
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                                {EMOTIONS.map((v) => <SelectItem key={v} value={v}>{t.options[v]}</SelectItem>)}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="flex items-center justify-between pt-4 bg-muted/30 p-3 rounded-lg">
                        <div className="text-sm text-muted-foreground">
                            {audioUrl ? t.previewReady : t.previewNotGenerated}
                        </div>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={handlePreview}
                            disabled={previewLoading}
                            className="gap-2"
                        >
                            {previewLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 rtl:-scale-x-100" />}
                            {isPlaying ? voice.stop : t.test}
                        </Button>
                    </div>
                </div>

                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>{common.cancel}</Button>
                    <Button onClick={handleSave} disabled={loading} className="gap-2">
                        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                        {t.save}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
