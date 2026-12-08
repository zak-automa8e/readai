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
import { PlanSection } from "@/components/settings/PlanSection";
import { DefaultVoiceSetting } from "@/components/settings/DefaultVoiceSetting";
import { readingService } from "@/services/readingService";

/** Only settings that do something, and each one saves the moment it changes. */
const Settings = () => {
  const { theme, setTheme } = useTheme();
  const { lang, setLang } = useUI();
  const { toast } = useToast();
  const [exporting, setExporting] = useState(false);

  const exportCsv = async () => {
    setExporting(true);
    try {
      await readingService.downloadCsv();
    } catch {
      toast({ title: "Export failed", description: "Couldn't download your reading time. Try again.", variant: "destructive" });
    } finally {
      setExporting(false);
    }
  };

  return (
    <ContentLayout title="Settings" description="Changes save as you make them">
      <div className="max-w-4xl space-y-8">
        <PlanSection />

        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-foreground">Listening</h2>
          <Card className="shadow-none p-6">
            <DefaultVoiceSetting />
          </Card>
        </section>

        <section className="space-y-4">
          <h2 className="text-xl font-semibold text-foreground">Appearance</h2>
          <Card className="grid grid-cols-1 gap-6 p-6 shadow-none md:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="theme">Theme</Label>
              <Select value={theme || "system"} onValueChange={setTheme}>
                <SelectTrigger id="theme"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="system">System</SelectItem>
                  <SelectItem value="light">Light</SelectItem>
                  <SelectItem value="dark">Dark</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="interface-language">Interface language</Label>
              <Select value={lang} onValueChange={(value) => setLang(value as Lang)}>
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
          <h2 className="text-xl font-semibold text-foreground">Your data</h2>
          <Card className="flex flex-wrap items-center justify-between gap-4 p-6 shadow-none">
            <div>
              <p className="font-medium">Reading time</p>
              <p className="text-sm text-muted-foreground">Every recorded reading and listening session, as a CSV file.</p>
            </div>
            <Button variant="outline" className="gap-2" onClick={exportCsv} disabled={exporting}>
              <Download className="h-4 w-4" /> {exporting ? "Exporting…" : "Export data"}
            </Button>
          </Card>
        </section>
      </div>
    </ContentLayout>
  );
};

export default Settings;
