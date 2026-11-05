"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Check, Loader2, ShieldHalf } from "lucide-react";
import AppShell from "@/components/AppShell";
import DropZone from "@/components/DropZone";
import { ApiError, api } from "@/lib/api";

const STEPS = [
  "Extraction du texte (et OCR si nécessaire)",
  "Détection des données (Presidio + spaCy)",
  "Analyse du contexte (modèle local Ollama)",
  "Remplacement dans le document",
  "Contrôle : aucune donnée réelle restante",
];

export default function AnonymizePage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);

  // Progression indicative : le serveur ne renvoie qu'un résultat final.
  useEffect(() => {
    if (!busy) { setStep(0); return; }
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 4500);
    return () => clearInterval(t);
  }, [busy]);

  async function run() {
    if (!file) return;
    setBusy(true); setError(null);
    try {
      const s = await api.createSession(file, name.trim() || undefined);
      router.push(`/sessions/${s.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Anonymisation impossible.");
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <h1 className="t-title">Anonymiser un document</h1>
      <p className="mt-2 max-w-[60ch] text-ink-dim">
        Le document est analysé sur ce serveur uniquement. Vous obtenez une version étiquetée, à mise en page identique,
        et une session qui garde la correspondance chiffrée.
      </p>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-4">
          <DropZone file={file} onFile={setFile} />
          <label className="block space-y-1.5">
            <span className="text-sm text-ink-dim">Nom de la session (facultatif)</span>
            <input className="input" value={name} maxLength={200} placeholder="Contrat fournisseur — mars"
                   onChange={(e) => setName(e.target.value)} disabled={busy} />
          </label>
          {error && <p role="alert" className="text-sm text-danger">{error}</p>}
          <button className="btn-primary" disabled={!file || busy} onClick={run}>
            <ShieldHalf size={16} aria-hidden /> {busy ? "Anonymisation en cours…" : "Lancer l'anonymisation"}
          </button>
        </div>

        <ol className="panel space-y-3 p-5" aria-label="Étapes du traitement" aria-live="polite">
          {STEPS.map((label, i) => {
            const state = !busy ? "idle" : i < step ? "done" : i === step ? "active" : "idle";
            return (
              <li key={label} className={`flex items-start gap-3 text-sm ${state === "idle" ? "text-ink-dim" : "text-ink"}`}>
                <span className="mt-0.5 grid size-5 shrink-0 place-items-center">
                  {state === "done" ? <Check size={16} className="text-matrix" aria-hidden />
                    : state === "active" ? <Loader2 size={16} className="animate-spin text-cyan-neon" aria-hidden />
                    : <span className="size-1.5 rounded-full bg-edge" />}
                </span>
                {label}
              </li>
            );
          })}
        </ol>
      </div>
    </AppShell>
  );
}
