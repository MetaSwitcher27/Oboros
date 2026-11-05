"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import AppShell from "@/components/AppShell";
import StatusBadge from "@/components/StatusBadge";
import Tabs from "@/components/Tabs";
import { useAuth } from "@/components/AuthProvider";
import { ApiError, api, fmtDate } from "@/lib/api";
import type { AuditLog, SessionItem, User } from "@/lib/types";

type Tab = "sessions" | "audit" | "users";
const ACTIONS = [
  "LOGIN", "LOGIN_FAILED", "OTP_FAILED", "USER_REGISTER", "SESSION_CREATE", "MAPPING_REVEAL",
  "DOWNLOAD_ORIGINAL", "DOWNLOAD_TAGGED", "REINJECT", "DOWNLOAD_REINJECTION",
  "ADMIN_SESSION_UPDATE", "ADMIN_SESSION_DELETE", "ADMIN_USER_UPDATE",
];

function SessionsAdmin() {
  const [items, setItems] = useState<SessionItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api.adminSessions().then(setItems).catch((e) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  const wrap = async (fn: () => Promise<unknown>) => {
    setError(null);
    try { await fn(); await load(); } catch (e) { setError(e instanceof ApiError ? e.message : "Action impossible."); }
  };

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="panel scroll-thin overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-ink-dim">
            <tr>
              <th className="px-4 py-3 font-medium">Session</th>
              <th className="px-4 py-3 font-medium">Propriétaire</th>
              <th className="px-4 py-3 font-medium">Statut</th>
              <th className="px-4 py-3 font-medium">Créée le</th>
              <th className="px-4 py-3"><span className="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            {items.map((s) => (
              <tr key={s.id} className="border-t border-edge/70">
                <td className="px-4 py-2">
                  <input className="input !py-1.5" defaultValue={s.name} maxLength={200} aria-label={`Nom de la session ${s.name}`}
                         onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== s.name) void wrap(() => api.adminPatchSession(s.id, { name: v })); }} />
                </td>
                <td className="px-4 py-2 t-tag">{s.owner_email}</td>
                <td className="px-4 py-2">
                  <div className="flex items-center gap-2">
                    <StatusBadge status={s.status} />
                    <select className="input !w-auto !py-1" value={s.status} aria-label="Changer le statut"
                            onChange={(e) => void wrap(() => api.adminPatchSession(s.id, { status: e.target.value as "ready" | "review" }))}>
                      <option value="ready">anonymisé</option>
                      <option value="review">à vérifier</option>
                    </select>
                  </div>
                </td>
                <td className="whitespace-nowrap px-4 py-2 t-tag">{fmtDate(s.created_at)}</td>
                <td className="px-4 py-2 text-right">
                  <button className="btn-danger !px-3 !py-1.5" onClick={() => {
                    if (window.confirm(`Supprimer définitivement « ${s.name} » ? Le mapping chiffré et les fichiers seront détruits.`))
                      void wrap(() => api.adminDeleteSession(s.id));
                  }}>
                    <Trash2 size={14} aria-hidden /> Supprimer
                  </button>
                </td>
              </tr>
            ))}
            {items.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center t-tag">Aucune session.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AuditAdmin() {
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [action, setAction] = useState("");
  const [email, setEmail] = useState("");
  const [offset, setOffset] = useState(0);
  const LIMIT = 50;

  useEffect(() => {
    api.adminAudit({ action, user_email: email, offset, limit: LIMIT })
      .then((r) => { setLogs(r.items); setTotal(r.total); }).catch(() => {});
  }, [action, email, offset]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        <select className="input !w-auto" value={action} onChange={(e) => { setOffset(0); setAction(e.target.value); }} aria-label="Filtrer par action">
          <option value="">Toutes les actions</option>
          {ACTIONS.map((a) => <option key={a}>{a}</option>)}
        </select>
        <input className="input !w-64" placeholder="Filtrer par e-mail" value={email}
               onChange={(e) => { setOffset(0); setEmail(e.target.value); }} />
      </div>
      <div className="panel scroll-thin overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-ink-dim">
            <tr>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Utilisateur</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Ressource</th>
              <th className="px-4 py-3 font-medium">IP</th>
              <th className="px-4 py-3 font-medium">Détails</th>
            </tr>
          </thead>
          <tbody>
            {logs.map((l) => (
              <tr key={l.id} className="border-t border-edge/70 align-top">
                <td className="whitespace-nowrap px-4 py-2 t-tag">{fmtDate(l.created_at)}</td>
                <td className="px-4 py-2">{l.user_email ?? "—"}</td>
                <td className="px-4 py-2 font-mono text-xs text-cyan-neon">{l.action}</td>
                <td className="px-4 py-2 t-tag">{l.resource_type ? `${l.resource_type} ${l.resource_id?.slice(0, 8) ?? ""}` : "—"}</td>
                <td className="px-4 py-2 t-tag">{l.ip ?? "—"}</td>
                <td className="max-w-[18rem] truncate px-4 py-2 t-tag" title={l.details ? JSON.stringify(l.details) : ""}>
                  {l.details ? JSON.stringify(l.details) : ""}
                </td>
              </tr>
            ))}
            {logs.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center t-tag">Aucune entrée.</td></tr>}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between">
        <span className="t-tag">{total} entrées</span>
        <div className="flex gap-2">
          <button className="btn-ghost" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - LIMIT))}>Précédent</button>
          <button className="btn-ghost" disabled={offset + LIMIT >= total} onClick={() => setOffset(offset + LIMIT)}>Suivant</button>
        </div>
      </div>
    </div>
  );
}

function UsersAdmin() {
  const { user: me } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => api.adminUsers().then(setUsers).catch((e) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  const patch = async (id: string, b: { is_active?: boolean; role?: "user" | "admin" }) => {
    setError(null);
    try { await api.adminPatchUser(id, b); await load(); } catch (e) { setError(e instanceof ApiError ? e.message : "Action impossible."); }
  };

  return (
    <div className="space-y-3">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <div className="panel scroll-thin overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-ink-dim">
            <tr>
              <th className="px-4 py-3 font-medium">Utilisateur</th>
              <th className="px-4 py-3 font-medium">Rôle</th>
              <th className="px-4 py-3 font-medium">Vérifié</th>
              <th className="px-4 py-3 font-medium">Dernière connexion</th>
              <th className="px-4 py-3 font-medium">Compte</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-edge/70">
                <td className="px-4 py-2">{u.email}<p className="t-tag">{u.phone ?? "pas de téléphone"}</p></td>
                <td className="px-4 py-2">
                  <select className="input !w-auto !py-1" value={u.role} disabled={u.id === me?.id}
                          onChange={(e) => void patch(u.id, { role: e.target.value as "user" | "admin" })}>
                    <option value="user">utilisateur</option>
                    <option value="admin">admin</option>
                  </select>
                </td>
                <td className="px-4 py-2">{u.is_verified ? "oui" : "non"}</td>
                <td className="whitespace-nowrap px-4 py-2 t-tag">{u.last_login_at ? fmtDate(u.last_login_at) : "jamais"}</td>
                <td className="px-4 py-2">
                  <button className={u.is_active ? "btn-danger !px-3 !py-1.5" : "btn-ghost !px-3 !py-1.5"} disabled={u.id === me?.id}
                          onClick={() => void patch(u.id, { is_active: !u.is_active })}>
                    {u.is_active ? "Désactiver" : "Réactiver"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default function AdminPage() {
  const [tab, setTab] = useState<Tab>("sessions");
  return (
    <AppShell adminOnly>
      <h1 className="t-title">Administration</h1>
      <div className="mt-6">
        <Tabs<Tab> value={tab} onChange={setTab} tabs={[
          { id: "sessions", label: "Sessions" },
          { id: "audit", label: "Journal d'audit" },
          { id: "users", label: "Utilisateurs" },
        ]} />
      </div>
      <div className="mt-6">
        {tab === "sessions" && <SessionsAdmin />}
        {tab === "audit" && <AuditAdmin />}
        {tab === "users" && <UsersAdmin />}
      </div>
    </AppShell>
  );
}
