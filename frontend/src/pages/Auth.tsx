import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useUI } from "@/contexts/UIContext";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/BrandLogo";
import { ReadingSample } from "@/components/auth/ReadingSample";
import { AUTH_COPY } from "@/components/auth/authCopy";
import { cn } from "@/lib/utils";

type Mode = "in" | "up";

const Field = ({ id, label, children, hint }: { id: string; label: string; children: React.ReactNode; hint?: string }) => (
  <div>
    <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium">{label}</label>
    {children}
    {hint && <p className="mt-1.5 text-xs text-muted-foreground">{hint}</p>}
  </div>
);

const box = (bad: boolean) => cn(
  "flex h-10 items-center gap-2 rounded-md border bg-card px-3 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/30",
  bad ? "border-destructive" : "border-border",
);
const input = "min-w-0 flex-1 bg-transparent outline-none";

/** Login (design B, owner 12-08): a page being read beside one form that swaps sign-in and sign-up. */
export const AuthPage = () => {
  const { signIn, signUp } = useAuth();
  const { lang, setLang } = useUI();
  const navigate = useNavigate();
  const t = AUTH_COPY[lang];
  const [mode, setMode] = useState<Mode>("in");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const up = mode === "up";

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const swap = () => {
    setMode(up ? "in" : "up");
    setError("");
    setNotice("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setNotice("");
    if (up && form.password.length < 6) return setError(t.short);
    setBusy(true);
    try {
      const { error: failure } = up ? await signUp(form.email, form.password, form.name) : await signIn(form.email, form.password);
      if (failure) {
        setError(failure.message);
      } else if (up) {
        // A new account signs straight in and lands on the audio-guided onboarding
        const { error: signInFailure } = await signIn(form.email, form.password);
        if (signInFailure) {
          setMode("in");
          setForm((f) => ({ ...f, password: "" }));
          setNotice(t.created);
        } else {
          navigate("/welcome", { replace: true, state: { onboarding: true } });
        }
      }
    } catch {
      setError(t.unexpected);
    } finally {
      setBusy(false);
    }
  };

  const [question, answer] = up ? t.toIn : t.toUp;

  return (
    <div className="grid min-h-screen bg-background lg:grid-cols-[1.1fr_1fr]">
      <ReadingSample t={t} />
      <section className="relative flex items-center justify-center p-10">
        <button onClick={() => setLang(lang === "en" ? "ar" : "en")} className="absolute end-4 top-4 rounded-md border border-border px-2.5 py-1 text-[12.5px] text-muted-foreground hover:bg-muted">
          {t.other}
        </button>
        <div className="flex w-full max-w-[360px] flex-col gap-5">
          <BrandLogo className="h-7 self-start lg:hidden" />
          <div>
            <h1 className="font-serif text-2xl font-semibold">{up ? t.up : t.in}</h1>
            <p className="text-[13px] text-muted-foreground">{up ? t.upSub : t.inSub}</p>
          </div>

          <form onSubmit={submit} className="flex flex-col gap-3.5">
            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-md bg-highlight px-3 py-2.5 text-[13px]">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-ink" /><span>{error}</span>
              </div>
            )}
            {notice && (
              <div role="status" className="flex items-start gap-2 rounded-md bg-muted px-3 py-2.5 text-[13px]">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-primary" /><span>{notice}</span>
              </div>
            )}
            {up && (
              <Field id="name" label={t.name}>
                <div className={box(false)}><input id="name" className={input} value={form.name} onChange={set("name")} autoComplete="name" required /></div>
              </Field>
            )}
            <Field id="email" label={t.email}>
              <div className={box(Boolean(error) && !up)}>
                <input id="email" type="email" dir="ltr" className={input} value={form.email} onChange={set("email")} autoComplete="email" required />
              </div>
            </Field>
            <Field id="password" label={t.pass} hint={up ? t.hint : undefined}>
              <div className={box(Boolean(error) && !up)}>
                <input id="password" type={showPass ? "text" : "password"} dir="ltr" className={input} value={form.password} onChange={set("password")}
                  autoComplete={up ? "new-password" : "current-password"} required />
                <button type="button" onClick={() => setShowPass((v) => !v)} className="text-[12.5px] text-muted-foreground hover:text-foreground">
                  {showPass ? t.hide : t.show}
                </button>
              </div>
            </Field>
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              {busy ? (up ? t.busyUp : t.busyIn) : up ? t.goUp : t.goIn}
            </Button>
          </form>

          <p className="text-center text-[13px] text-muted-foreground">
            {question} <button onClick={swap} className="font-medium text-primary hover:underline">{answer}</button>
          </p>
        </div>
      </section>
    </div>
  );
};
