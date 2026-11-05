"use client";

import { useRef, useState } from "react";
import { FileText, UploadCloud, X } from "lucide-react";
import { fmtSize } from "@/lib/api";

const ACCEPT = ".pdf,.docx,.txt,.png,.jpg,.jpeg";

export default function DropZone({
  file, onFile, label = "Glissez un document ici",
}: { file: File | null; onFile: (f: File | null) => void; label?: string }) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const pick = (f?: File | null) => { if (f) onFile(f); };

  if (file) {
    return (
      <div className="panel flex items-center justify-between gap-3 p-4">
        <div className="flex min-w-0 items-center gap-3">
          <FileText className="shrink-0 text-cyan-neon" aria-hidden />
          <div className="min-w-0">
            <p className="truncate text-sm">{file.name}</p>
            <p className="t-tag">{fmtSize(file.size)}</p>
          </div>
        </div>
        <button className="btn-ghost !p-2" onClick={() => onFile(null)} aria-label="Retirer le fichier">
          <X size={16} />
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={() => input.current?.click()}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); pick(e.dataTransfer.files?.[0]); }}
      className={`flex w-full flex-col items-center gap-3 rounded-lg border-2 border-dashed px-6 py-12 text-center transition-colors ${
        over ? "border-cyan-neon bg-cyan-neon/5" : "border-edge hover:border-cyan-neon/50"}`}
    >
      <UploadCloud size={34} className="text-cyan-neon" aria-hidden />
      <span className="t-sub">{label}</span>
      <span className="t-tag">PDF, DOCX, TXT, PNG, JPG — 25 Mo maximum</span>
      <input ref={input} type="file" accept={ACCEPT} className="sr-only" tabIndex={-1}
             onChange={(e) => pick(e.target.files?.[0])} />
    </button>
  );
}
