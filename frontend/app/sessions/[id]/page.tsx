"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Download } from "lucide-react";
import AppShell from "@/components/AppShell";
import DiffViewer from "@/components/DiffViewer";
import EntityTable from "@/components/EntityTable";
import ReinjectPanel, { ReinjectionHistory } from "@/components/ReinjectPanel";
import StatusBadge from "@/components/StatusBadge";
import Tabs from "@/components/Tabs";
import { ApiError, api, fmtDate, fmtSize } from "@/lib/api";
import type { CompareData, Reinjection, SessionItem } from "@/lib/types";

type Tab = "compare" | "entities" | "reinject";

export default function SessionPage() {
  const { id } = useParams<{ id: string }>();
  const [session, setSession] = useState<SessionItem | null>(null);
  const [data, setData] = useState<CompareData | null>(null);
  const [runs, setRuns] = useState<Reinjection[]>([]);
  const [tab, setTab] = useState<Tab>("compare");
  const [error, setError] = useState<string | null>(null);

  const loadRuns = useCallback(() => api.listReinjections(id).then(setRuns).catch(() => {}), [id]);

  useEffect(() => {
    api.getSession(id).then(setSession).catch((e) => setError(e instanceof ApiError ? e.message : "Session introuvable."));
    void loadRuns();
  }, [id, loadRuns]);

  // Le contenu (valeurs réelles) n'est chargé — et journalisé côté serveur — qu'à la première consultation.
  useEffect(() => {
    if (tab === "reinject" || data || !session) return;
    api.compare(id).then(setData).catch((e) => setError(e instanceof ApiError ? e.message : "Chargement impossible."));
  }, [tab, data, session, id]);

  return (
    <AppShell>
      <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm text-ink-dim hover:text-ink">
        <ArrowLeft size={14} aria-hidden /> Tableau de bord
      </Link>

      {error && <p role="alert" className="mt-4 text-danger">{error}</p>}

      {session && (
        <>
          <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-3">
                <h1 className="t-title">{session.name}</h1>
                <StatusBadge status={session.status} />
              </div>
              <p className="mt-1 t-tag">
                {session.original_filename} · {fmtSize(session.size_bytes)} · {session.entity_count} données masquées · {fmtDate(session.created_at)}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <a className="btn-primary" href={api.downloadUrl(id, "tagged")}><Download size={16} aria-hidden /> Document étiqueté</a>
              <a className="btn-ghost" href={api.downloadUrl(id, "original")}><Download size={16} aria-hidden /> Document d'origine</a>
            </div>
          </div>

          {session.leak_warnings > 0 && (
            <p role="alert" className="mt-4 rounded-md border border-amber-warn/50 bg-amber-warn/10 p-3 text-sm text-amber-warn">
              {session.leak_warnings} valeur{session.leak_warnings > 1 ? "s" : ""} réelle{session.leak_warnings > 1 ? "s" : ""} semble{session.leak_warnings > 1 ? "nt" : ""} subsister
              dans le document étiqueté (texte incrusté dans une image, par exemple). Relisez-le avant de le partager.
            </p>
          )}

          <div className="mt-6">
            <Tabs<Tab> value={tab} onChange={setTab} tabs={[
              { id: "compare", label: "Comparaison" },
              { id: "entities", label: `Correspondances (${session.entity_count})` },
              { id: "reinject", label: `Ré-injection (${runs.length})` },
            ]} />
          </div>

          <div className="mt-6">
            {tab !== "reinject" && !data && !error && <p className="t-tag">Lecture des documents…</p>}
            {tab === "compare" && data && (
              <DiffViewer original={data.original_text} tagged={data.tagged_text} entities={data.entities} />
            )}
            {tab === "entities" && data && <EntityTable entities={data.entities} />}
            {tab === "reinject" && (
              <div className="grid gap-8 lg:grid-cols-2">
                <div>
                  <h2 className="t-sub mb-3">Nouvelle ré-injection</h2>
                  <ReinjectPanel sessionId={id} onDone={loadRuns} />
                </div>
                <div>
                  <h2 className="t-sub mb-3">Historique</h2>
                  <ReinjectionHistory items={runs} sessionId={id} />
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </AppShell>
  );
}
