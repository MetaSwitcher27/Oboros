"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";
import AuthCard from "@/components/AuthCard";
import { ApiError, api } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [f, setF] = useState({ email: "", password: "", phone: "", channel: "email" as "email" | "sms" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: "email" | "password" | "phone") => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: e.target.value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api.register({ ...f, phone: f.phone || undefined });
      router.push(`/verify?email=${encodeURIComponent(f.email)}&channel=${f.channel}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Inscription impossible.");
    } finally { setBusy(false); }
  }

  return (
    <AuthCard title="Créer un compte" subtitle="Votre compte doit être vérifié par un code à 6 chiffres avant le premier accès.">
      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-sm text-ink-dim">Adresse e-mail</span>
          <input className="input" type="email" required autoComplete="email" value={f.email} onChange={set("email")} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-sm text-ink-dim">Mot de passe (10 caractères minimum)</span>
          <input className="input" type="password" required minLength={10} autoComplete="new-password"
                 value={f.password} onChange={set("password")} />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm text-ink-dim">Recevoir le code par</legend>
          <div className="flex gap-3">
            {(["email", "sms"] as const).map((c) => (
              <label key={c} className={`flex-1 cursor-pointer rounded-md border px-3 py-2.5 text-center text-sm transition-colors ${
                f.channel === c ? "border-cyan-neon bg-cyan-neon/10 text-cyan-neon" : "border-edge text-ink-dim"}`}>
                <input type="radio" name="channel" className="sr-only" checked={f.channel === c}
                       onChange={() => setF({ ...f, channel: c })} />
                {c === "email" ? "E-mail" : "SMS"}
              </label>
            ))}
          </div>
        </fieldset>
        <label className="block space-y-1.5">
          <span className="text-sm text-ink-dim">
            Téléphone {f.channel === "sms" ? "" : "(facultatif)"} — format international
          </span>
          <input className="input" type="tel" placeholder="+33612345678" required={f.channel === "sms"}
                 autoComplete="tel" value={f.phone} onChange={set("phone")} />
        </label>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <button className="btn-primary w-full" disabled={busy}>{busy ? "Création…" : "Créer mon compte"}</button>
      </form>
      <p className="mt-6 text-sm text-ink-dim">
        Déjà inscrit ? <Link href="/login" className="text-cyan-neon hover:underline">Se connecter</Link>
      </p>
    </AuthCard>
  );
}
