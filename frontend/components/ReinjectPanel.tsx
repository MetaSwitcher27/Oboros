"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, Download, RotateCcw } from "lucide-react";
import DropZone from "./DropZone";
import { ApiError, api, fmtDate } from "@/lib/api";
import type { Reinjection } from "@/lib/types";

/** Charge un document étiqueté et ré-injecte les données réelles de la session. */
export default function ReinjectPanel({ sessionId, onDone }: { sessionId: string; onDone?: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Reinjection | null>(null);

  useEffect(() => { setResult(null); setError(null); }, [sessionId]);

  async function run() {
    if (!file) return;
    setBusy(true); setError(null); setResult(null);
    try {
      setResult(await api.reinject(sessionId, file));
      setFile(null);
      onDone?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Ré-injection impossible.");
    } finally { setBusy(false); }
  }

  return (
    <div className="space-y-4">
      <DropZone file={file} onFile={setFile} label="Glissez le document étiqueté ici" />
      <button className="btn-primary" disabled={!file || busy} onClick={run}>
        <RotateCcw size={16} aria-hidden /> {busy ? "Ré-injection en cours…" : "Ré-injecter les données"}
      </button>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}

      {result && (
        <div className="panel-glow space-y-3 p-4" role="status">
          <p className="t-sub text-matrix">
            {result.resolved_count} étiquette{result.resolved_count > 1 ? "s" : ""} remplacée{result.resolved_count > 1 ? "s" : ""}
          </p>
          {result.unresolved_labels.length > 0 && (
            <p className="flex items-start gap-2 text-sm text-amber-warn">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />
              <span>
                Étiquettes inconnues de cette session, laissées telles quelles :{" "}
                <span className="font-mono">{result.unresolved_labels.join(", ")}</span>. Vérifiez que vous avez choisi la bonne session.
              </span>
            </p>
          )}
          <a className="btn-primary" href={api.reinjectionUrl(result.session_id, result.id)}>
            <Download size={16} aria-hidden /> Télécharger le document reconstitué
          </a>
        </div>
      )}
    </div>
  );
}

export function ReinjectionHistory({ items, sessionId }: { items: Reinjection[]; sessionId: string }) {
  if (!items.length) return <p className="t-tag">Aucune ré-injection pour cette session.</p>;
  return (
    <div className="panel scroll-thin overflow-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-ink-dim">
          <tr>
            <th className="px-4 py-2 font-medium">Date</th>
            <th className="px-4 py-2 font-medium">Document</th>
            <th className="px-4 py-2 text-right font-medium">Remplacées</th>
            <th className="px-4 py-2 text-right font-medium">Inconnues</th>
            <th className="px-4 py-2"><span className="sr-only">Téléchargement</span></th>
          </tr>
        </thead>
        <tbody>
          {items.map((r) => (
            <tr key={r.id} className="border-t border-edge/70">
              <td className="whitespace-nowrap px-4 py-2 t-tag">{fmtDate(r.created_at)}</td>
              <td className="max-w-[16rem] truncate px-4 py-2">{r.input_filename}</td>
              <td className="px-4 py-2 text-right font-mono">{r.resolved_count}</td>
              <td className={`px-4 py-2 text-right font-mono ${r.unresolved_labels.length ? "text-amber-warn" : ""}`}>
                {r.unresolved_labels.length}
              </td>
              <td className="px-4 py-2 text-right">
                <a className="text-cyan-neon hover:underline" href={api.reinjectionUrl(sessionId, r.id)}>Télécharger</a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
