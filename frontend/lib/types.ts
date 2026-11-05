export type Role = "user" | "admin";

export interface User {
  id: string;
  email: string;
  phone: string | null;
  role: Role;
  is_verified: boolean;
  is_active: boolean;
  created_at: string;
  last_login_at: string | null;
}

export interface SessionItem {
  id: string;
  name: string;
  status: "ready" | "review";
  original_filename: string;
  kind: "pdf" | "docx" | "txt" | "image";
  mime_type: string;
  size_bytes: number;
  entity_count: number;
  leak_warnings: number;
  reinjection_count: number;
  created_at: string;
  updated_at: string;
  owner_email?: string;
}

export interface EntityItem {
  label: string;
  type: string;
  value: string;
  occurrences: number;
}

export interface CompareData {
  original_text: string;
  tagged_text: string;
  entities: EntityItem[];
}

export interface Reinjection {
  id: string;
  session_id: string;
  input_filename: string;
  resolved_count: number;
  unresolved_labels: string[];
  output_size: number;
  created_at: string;
}

export interface AuditLog {
  id: number;
  user_id: string | null;
  user_email: string | null;
  action: string;
  resource_type: string | null;
  resource_id: string | null;
  ip: string | null;
  details: Record<string, unknown> | null;
  created_at: string;
}

export type LoginResult =
  | { status: "otp_required"; channel: "email" | "sms" }
  | { status: "ok"; user: User };
