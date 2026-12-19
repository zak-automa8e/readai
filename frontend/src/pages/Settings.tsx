import { useState } from "react";
import { useTheme } from "next-themes";
import { Download } from "lucide-react";
import { ContentLayout } from "@/components/layouts/ContentLayout";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useUI, type Lang } from "@/contexts/UIContext";
import { useT } from "@/i18n";
import { PlanSection } from "@/components/settings/PlanSection";
import { DefaultVoiceSetting } from "@/components/settings/DefaultVoiceSetting";
import { readingService } from "@/services/readingService";

const panel = "rounded-lg border border-border bg-card p-[18px]";

/** Only settings that do something, and each one saves the moment it changes. */
const Settings = () => {
  const { theme, setTheme } = useTheme();
  const { lang, setLang } = useUI();
  const { dir, common, settings: t } = useT();
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await readingService.downloadCsv();
    } catch {
      toast({ title: common.exportFailed, description: common.exportFailedBody, variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  return (
    <ContentLayout title={t.title} description={t.description}>
      <div className="max-w-4xl space-y-8">
        <PlanSection />

        <section className="space-y-3">
          <h2 className="font-serif text-xl font-semibold">{t.listening}</h2>
          <div className={panel}>
            <DefaultVoiceSetting />
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-serif text-xl font-semibold">{t.appearance}</h2>
          <div className={`${panel} grid grid-cols-1 gap-6 md:grid-cols-2`}>
            <div className="space-y-2">
              <Label htmlFor="theme">{t.theme}</Label>
              <Select dir={dir} value={theme || "system"} onValueChange={setTheme}>
                <SelectTrigger id="theme"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="system">{t.system}</SelectItem>
                  <SelectItem value="light">{t.light}</SelectItem>
                  <SelectItem value="dark">{t.dark}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="interface-language">{t.interfaceLanguage}</Label>
              <Select dir={dir} value={lang} onValueChange={(value) => setLang(value as Lang)}>
                <SelectTrigger id="interface-language"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="ar">العربية</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-serif text-xl font-semibold">{t.yourData}</h2>
          <div className={`${panel} flex flex-wrap items-center justify-between gap-4`}>
            <div>
              <p className="font-medium">{t.readingTime}</p>
              <p className="text-[12.5px] text-muted-foreground">{t.readingTimeBody}</p>
            </div>
            <Button variant="outline" className="gap-1.5 font-normal" onClick={exportCsv} disabled={exporting}>
              <Download className="h-4 w-4" /> {exporting ? common.exporting : t.export}
            </Button>
          </div>
        </section>
      </div>
    </ContentLayout>
  );
};

export default Settings;
