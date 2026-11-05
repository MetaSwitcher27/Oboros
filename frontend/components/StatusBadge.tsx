import { AlertTriangle, CheckCircle2 } from "lucide-react";

export default function StatusBadge({ status }: { status: "ready" | "review" }) {
  return status === "ready" ? (
    <span className="inline-flex items-center gap-1.5 rounded border border-matrix/40 bg-matrix/10 px-2 py-0.5 font-mono text-xs text-matrix">
      <CheckCircle2 size={12} aria-hidden /> anonymisé
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded border border-amber-warn/50 bg-amber-warn/10 px-2 py-0.5 font-mono text-xs text-amber-warn">
      <AlertTriangle size={12} aria-hidden /> à vérifier
    </span>
  );
}
