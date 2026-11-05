"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import AuthCard from "@/components/AuthCard";
import { useAuth } from "@/components/AuthProvider";
import { ApiError, api } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const { user, refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (user) router.replace("/dashboard"); }, [user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = await api.login(email, password);
      if (r.status === "otp_required") {
        router.push(`/verify?email=${encodeURIComponent(email)}&channel=${r.channel}`);
      } else {
        await refresh();
        router.replace("/dashboard");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Connexion impossible.");
    } finally { setBusy(false); }
  }

  return (
    <AuthCard title="Se connecter" subtitle="Un code à 6 chiffres vous sera envoyé pour confirmer votre identité.">
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-sm text-ink-dim">Adresse e-mail</span>
          <input className="input" type="email" required autoComplete="email" value={email}
                 onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-ink-dim">Mot de passe</span>
          <input className="input" type="password" required autoComplete="current-password" value={password}
                 onChange={(e) => setPassword(e.target.value)} />
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Vérification…" : "Recevoir mon code"}</button>
      </form>
      <p className="mt-6 text-sm text-ink-dim">
        Pas encore de compte ? <Link href="/register" className="text-cyan-neon hover:underline">Créer un compte</Link>
      </p>
    </AuthCard>
  );
}
