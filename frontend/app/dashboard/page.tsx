"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { FilePlus2, RotateCcw } from "lucide-react";
import AppShell from "@/components/AppShell";
import StatusBadge from "@/components/StatusBadge";
import { ApiError, api, fmtDate, fmtSize } from "@/lib/api";
import type { SessionItem } from "@/lib/types";

export default function Dashboard() {
  const [sessions, setSessions] = useState<SessionItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.listSessions().then(setSessions).catch((e) => setError(e instanceof ApiError ? e.message : "Chargement impossible."));
  }, []);

  const stats = useMemo(() => {
    const s = sessions ?? [];
    return [
      { label: "Sessions", value: s.length },
      { label: "Données masquées", value: s.reduce((n, x) => n + x.entity_count, 0) },
      { label: "Ré-injections", value: s.reduce((n, x) => n + x.reinjection_count, 0) },
      { label: "À vérifier", value: s.filter((x) => x.status === "review").length },
    ];
  }, [sessions]);

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="t-title">Tableau de bord</h1>
        <div className="flex gap-2">
          <Link href="/anonymize" className="btn-primary"><FilePlus2 size={16} aria-hidden /> Anonymiser un document</Link>
          <Link href="/reinject" className="btn-ghost"><RotateCcw size={16} aria-hidden /> Ré-injecter</Link>
        </div>
      </div>

      <dl className="panel mt-6 grid grid-cols-2 divide-edge sm:grid-cols-4 sm:divide-x">
        {stats.map((s) => (
          <div key={s.label} className="p-5">
            <dt className="text-sm text-ink-dim">{s.label}</dt>
            <dd className={`mt-1 font-display text-3xl font-semibold ${s.label === "À vérifier" && s.value ? "text-amber-warn" : "text-cyan-neon"}`}>
              {sessions ? s.value : "–"}
            </dd>
          </div>
        ))}
      </dl>

      <section className="mt-8">
        <h2 className="t-sub mb-3">Vos sessions</h2>
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        {sessions && sessions.length === 0 && (
          <div className="panel p-8 text-center">
            <p className="t-sub">Aucune session pour le moment</p>
            <p className="mt-1 text-sm text-ink-dim">Déposez un document pour créer votre première session.</p>
            <Link href="/anonymize" className="btn-primary mt-5">Anonymiser un document</Link>
          </div>
        )}
        {sessions && sessions.length > 0 && (
          <div className="panel scroll-thin overflow-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-ink-dim">
                <tr>
                  <th className="px-4 py-3 font-medium">Session</th>
                  <th className="px-4 py-3 font-medium">Statut</th>
                  <th className="px-4 py-3 text-right font-medium">Données</th>
                  <th className="px-4 py-3 text-right font-medium">Ré-injections</th>
                  <th className="px-4 py-3 font-medium">Créée le</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id} className="border-t border-edge/70 hover:bg-cyan-neon/[0.03]">
                    <td className="px-4 py-3">
                      <Link href={`/sessions/${s.id}`} className="text-cyan-neon hover:underline">{s.name}</Link>
                      <p className="t-tag">{s.original_filename} · {fmtSize(s.size_bytes)}</p>
                    </td>
                    <td className="px-4 py-3"><StatusBadge status={s.status} /></td>
                    <td className="px-4 py-3 text-right font-mono">{s.entity_count}</td>
                    <td className="px-4 py-3 text-right font-mono">{s.reinjection_count}</td>
                    <td className="whitespace-nowrap px-4 py-3 t-tag">{fmtDate(s.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AppShell>
  );
}
