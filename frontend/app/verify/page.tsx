"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import AuthCard from "@/components/AuthCard";
import { useAuth } from "@/components/AuthProvider";
import OtpInput from "@/components/OtpInput";
import { ApiError, api } from "@/lib/api";

function VerifyForm() {
  const params = useSearchParams();
  const router = useRouter();
  const { refresh } = useAuth();
  const email = params.get("email") ?? "";
  const channel = params.get("channel") === "sms" ? "SMS" : "e-mail";
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function verify(value: string) {
    if (value.length !== 6 || busy) return;
    setBusy(true); setError(null);
    try {
      await api.verifyOtp(email, value);
      await refresh();
      router.replace("/dashboard");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Vérification impossible.");
      setCode("");
    } finally { setBusy(false); }
  }

  async function resend() {
    setError(null); setInfo(null);
    try { await api.resendOtp(email); setInfo("Un nouveau code vient d'être envoyé."); setCooldown(60); }
    catch (err) { setError(err instanceof ApiError ? err.message : "Envoi impossible."); }
  }

  return (
    <AuthCard title="Saisissez votre code"
              subtitle={`Code à 6 chiffres envoyé par ${channel} à ${email}. Il expire dans 10 minutes.`}>
      <div className="space-y-5">
        <OtpInput value={code} onChange={(v) => { setCode(v); if (v.length === 6) void verify(v); }} />
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {info && <p role="status" className="text-sm text-matrix">{info}</p>}
        <button className="btn-primary w-full" disabled={busy || code.length !== 6} onClick={() => verify(code)}>
          {busy ? "Vérification…" : "Valider le code"}
        </button>
        <button className="btn-ghost w-full" disabled={cooldown > 0} onClick={resend}>
          {cooldown > 0 ? `Renvoyer le code dans ${cooldown} s` : "Renvoyer le code"}
        </button>
      </div>
    </AuthCard>
  );
}

export default function VerifyPage() {
  return <Suspense fallback={null}><VerifyForm /></Suspense>;
}
