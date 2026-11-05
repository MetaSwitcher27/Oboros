import type {
  AuditLog, CompareData, LoginResult, Reinjection, SessionItem, User,
} from "./types";

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData;
  const res = await fetch(`/api${path}`, {
    credentials: "include",
    ...init,
    headers: {
      ...(init.body && !isForm ? { "Content-Type": "application/json" } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      const j = await res.json();
      detail = typeof j.detail === "string"
        ? j.detail
        : Array.isArray(j.detail) ? j.detail.map((d: { msg: string }) => d.msg).join(" ; ") : detail;
    } catch { /* corps non JSON */ }
    throw new ApiError(res.status, detail);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

const json = (body: unknown) => ({ method: "POST", body: JSON.stringify(body) });
const patch = (body: unknown) => ({ method: "PATCH", body: JSON.stringify(body) });

export const api = {
  // Auth
  register: (b: { email: string; password: string; phone?: string; channel: "email" | "sms" }) =>
    request<{ status: string; channel: string }>("/auth/register", json(b)),
  login: (email: string, password: string) =>
    request<LoginResult>("/auth/login", json({ email, password })),
  verifyOtp: (email: string, code: string) =>
    request<{ status: string; user: User }>("/auth/verify-otp", json({ email, code })),
  resendOtp: (email: string) => request<void>("/auth/resend-otp", json({ email })),
  logout: () => request<void>("/auth/logout", { method: "POST" }),
  me: () => request<User>("/auth/me"),

  // Sessions
  listSessions: () => request<SessionItem[]>("/sessions"),
  getSession: (id: string) => request<SessionItem>(`/sessions/${id}`),
  createSession: (file: File, name?: string) => {
    const f = new FormData();
    f.append("file", file);
    if (name) f.append("name", name);
    return request<SessionItem>("/sessions", { method: "POST", body: f });
  },
  compare: (id: string) => request<CompareData>(`/sessions/${id}/compare`),
  reinject: (id: string, file: File) => {
    const f = new FormData();
    f.append("file", file);
    return request<Reinjection>(`/sessions/${id}/reinject`, { method: "POST", body: f });
  },
  listReinjections: (id: string) => request<Reinjection[]>(`/sessions/${id}/reinjections`),
  downloadUrl: (id: string, which: "original" | "tagged") => `/api/sessions/${id}/download/${which}`,
  reinjectionUrl: (id: string, run: string) => `/api/sessions/${id}/reinjections/${run}/download`,

  // Admin
  adminSessions: () => request<SessionItem[]>("/admin/sessions"),
  adminPatchSession: (id: string, b: { name?: string; status?: "ready" | "review" }) =>
    request<SessionItem>(`/admin/sessions/${id}`, patch(b)),
  adminDeleteSession: (id: string) => request<void>(`/admin/sessions/${id}`, { method: "DELETE" }),
  adminAudit: (q: { action?: string; user_email?: string; offset?: number; limit?: number }) => {
    const p = new URLSearchParams();
    Object.entries(q).forEach(([k, v]) => v !== undefined && v !== "" && p.set(k, String(v)));
    return request<{ total: number; items: AuditLog[] }>(`/admin/audit-logs?${p}`);
  },
  adminUsers: () => request<User[]>("/admin/users"),
  adminPatchUser: (id: string, b: { is_active?: boolean; role?: "user" | "admin" }) =>
    request<User>(`/admin/users/${id}`, patch(b)),
};

export const fmtDate = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { dateStyle: "medium", timeStyle: "short" });

export const fmtSize = (n: number) =>
  n < 1024 ? `${n} o` : n < 1048576 ? `${(n / 1024).toFixed(1)} Ko` : `${(n / 1048576).toFixed(1)} Mo`;
