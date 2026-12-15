import { useState } from "react";
import { useTheme } from "next-themes";
import { Download } from "lucide-react";
import { ContentLayout } from "@/components/layouts/ContentLayout";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useUI, type Lang } from "@/contexts/UIContext";
import { useT } from "@/i18n";
import { PlanSection } from "@/components/settings/PlanSection";
import { DefaultVoiceSetting } from "@/components/settings/DefaultVoiceSetting";
import { readingService } from "@/services/readingService";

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

        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-foreground">{t.listening}</h2>
          <Card className="shadow-none p-6">
            <DefaultVoiceSetting />
          </Card>
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-foreground">{t.appearance}</h2>
          <Card className="grid grid-cols-1 gap-6 p-6 shadow-none md:grid-cols-2">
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
          </Card>
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-foreground">{t.yourData}</h2>
          <Card className="flex flex-wrap items-center justify-between gap-4 p-6 shadow-none">
            <div>
              <p className="font-medium">{t.readingTime}</p>
              <p className="text-sm text-muted-foreground">{t.readingTimeBody}</p>
            </div>
            <Button variant="outline" className="gap-2" onClick={exportCsv} disabled={exporting}>
              <Download className="h-4 w-4" /> {exporting ? common.exporting : t.export}
            </Button>
          </Card>
        </section>
      </div>
    </ContentLayout>
  );
};

export default Settings;
