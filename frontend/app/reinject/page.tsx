"use client";

import { useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import ReinjectPanel from "@/components/ReinjectPanel";
import { api, fmtDate } from "@/lib/api";
import type { SessionItem } from "@/lib/types";

export default function ReinjectPage() {
  const [sessions, setSessions] = useState<SessionItem[] | null>(null);
  const [sessionId, setSessionId] = useState("");

  useEffect(() => {
    api.listSessions().then((s) => { setSessions(s); if (s[0]) setSessionId(s[0].id); }).catch(() => setSessions([]));
  }, []);

  return (
    <AppShell>
      <h1 className="t-title">Ré-injecter les données réelles</h1>
      <p className="mt-2 max-w-[60ch] text-ink-dim">
        Choisissez la session d'origine, puis déposez le document qui contient ses étiquettes ([NOM_1], [HOTEL_1]…).
        Les valeurs réelles reviennent à leur place, mise en page conservée.
      </p>

      <div className="mt-8 max-w-2xl space-y-6">
        {sessions && sessions.length === 0 ? (
          <p className="panel p-6 text-ink-dim">Aucune session : anonymisez d'abord un document.</p>
        ) : (
          <>
            <label className="block space-y-1.5">
              <span className="text-sm text-ink-dim">Session</span>
              <select className="input" value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
                {(sessions ?? []).map((s) => (
                  <option key={s.id} value={s.id}>{s.name} — {fmtDate(s.created_at)} ({s.entity_count} données)</option>
                ))}
              </select>
            </label>
            {sessionId && <ReinjectPanel sessionId={sessionId} />}
          </>
        )}
      </div>
    </AppShell>
  );
}
