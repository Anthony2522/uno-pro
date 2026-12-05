import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/uno/api";
import { errorMessage } from "@/lib/uno/errors";
import { useLanguage } from "@/lib/uno/i18n";

type GoogleAccounts = {
  initialize(config: {
    client_id: string;
    callback: (response: {credential: string}) => void;
    nonce: string;
    ux_mode: "popup";
    auto_select: false;
  }): void;
  renderButton(target: HTMLElement, options: {
    theme: string; size: string; width: number; text: string; shape: string; locale: string;
  }): void;
};

declare global { interface Window { google?: { accounts: { id: GoogleAccounts } } } }

let scriptPromise: Promise<void> | null = null;
function loadGoogle() {
  if (window.google) return Promise.resolve();
  if (!scriptPromise) scriptPromise = new Promise<void>((resolve, reject) => {
    const element = document.createElement("script");
    element.src = "https://accounts.google.com/gsi/client";
    element.async = true;
    element.onload = () => resolve();
    element.onerror = () => {
      element.remove();
      scriptPromise = null;
      reject(new Error("Login Google indisponível."));
    };
    document.head.appendChild(element);
  });
  return scriptPromise;
}

export function GoogleSignInButton({ onCredential, token, disabled = false }: {
  onCredential: (credential: string) => Promise<void>;
  token?: string;
  disabled?: boolean;
}) {
  const { language } = useLanguage();
  const container = useRef<HTMLDivElement>(null);
  const handler = useRef(onCredential);
  const [error, setError] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);
  handler.current = onCredential;

  useEffect(() => {
    let mounted = true;
    let renewal: ReturnType<typeof setTimeout> | undefined;
    if (disabled) return;
    setEnabled(false);
    void api.authConfig().then(async config => {
      if (!mounted || !config.google_client_id) return;
      const [, { nonce }] = await Promise.all([loadGoogle(), api.googleChallenge(token)]);
      const target = container.current;
      const google = window.google?.accounts.id;
      if (!mounted || !target || !google) return;
      google.initialize({
        client_id: config.google_client_id,
        nonce,
        ux_mode: "popup",
        auto_select: false,
        callback: response => {
          if (!mounted) return;
          setBusy(true);
          setError(null);
          void handler.current(response.credential).catch(error => {
            if (mounted) setError(errorMessage(error));
          }).finally(() => {
            if (!mounted) return;
            setBusy(false);
            setAttempt(value => value + 1);
          });
        },
      });
      target.replaceChildren();
      google.renderButton(target, {
        theme: "outline", size: "large", width: 252, text: token ? "continue_with" : "signin_with",
        shape: "pill", locale: language === "pt" ? "pt-BR" : "en",
      });
      setEnabled(true);
      renewal = setTimeout(() => setAttempt(value => value + 1), 9 * 60_000);
    }).catch(error => { if (mounted) setError(errorMessage(error)); });
    return () => { mounted = false; clearTimeout(renewal); };
  }, [attempt, disabled, language, token]);

  return <div className="grid gap-2">
    <div ref={container} aria-label="Entrar com Google" inert={disabled || busy} hidden={!enabled || disabled}
      className={enabled && !disabled ? "flex min-h-11 items-center justify-center" : "hidden"} />
    {(!enabled || disabled) && (
      <Button type="button" variant="glass" className="w-full" disabled title="Login Google indisponível.">
        Entrar com Google
      </Button>
    )}
    {error && <p role="alert" className="text-center text-sm text-destructive">{error}</p>}
  </div>;
}
