"use client";

import { useMemo, useRef, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { EntityItem } from "@/lib/types";

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function highlight(text: string, tokens: string[], cls: string): React.ReactNode[] {
  const uniq = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean))).sort((a, b) => b.length - a.length);
  if (!uniq.length) return [text];
  const re = new RegExp(uniq.map((t) => t.split(/\s+/).map(esc).join("\\s+")).join("|"), "g");
  const out: React.ReactNode[] = [];
  let last = 0, key = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m[0].length === 0) { re.lastIndex++; continue; }
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(<span key={key++} className={cls}>{m[0]}</span>);
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return out;
}

const LABEL_RE = /\[[A-Z][A-Z_]*_\d+\]/g;

/** Comparaison côte à côte : document d'origine (données réelles) ↔ document étiqueté. */
export default function DiffViewer({
  original, tagged, entities,
}: { original: string; tagged: string; entities: EntityItem[] }) {
  const [reveal, setReveal] = useState(false);
  const left = useRef<HTMLDivElement>(null);
  const right = useRef<HTMLDivElement>(null);
  const syncing = useRef(false);

  const leftNodes = useMemo(() => highlight(original, entities.map((e) => e.value), "chip-real"), [original, entities]);
  const rightNodes = useMemo(() => highlight(tagged, tagged.match(LABEL_RE) ?? [], "chip-label"), [tagged]);

  const sync = (from: HTMLDivElement | null, to: HTMLDivElement | null) => {
    if (!from || !to || syncing.current) return;
    syncing.current = true;
    const ratio = from.scrollTop / Math.max(from.scrollHeight - from.clientHeight, 1);
    to.scrollTop = ratio * (to.scrollHeight - to.clientHeight);
    requestAnimationFrame(() => { syncing.current = false; });
  };

  const pane = "scroll-thin h-[60vh] overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-[13px] leading-relaxed";

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <section className="panel overflow-hidden" aria-label="Document d'origine">
        <header className="flex items-center justify-between border-b border-edge px-4 py-2.5">
          <h3 className="t-sub">Document d'origine</h3>
          <button className="btn-ghost !px-3 !py-1.5" onClick={() => setReveal((r) => !r)}>
            {reveal ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
            {reveal ? "Masquer les données" : "Afficher les données"}
          </button>
        </header>
        <div ref={left} onScroll={() => sync(left.current, right.current)}
             className={`${pane} ${reveal ? "" : "select-none blur-[6px]"}`} aria-hidden={!reveal}>
          {leftNodes}
        </div>
      </section>

      <section className="panel overflow-hidden" aria-label="Document étiqueté">
        <header className="flex items-center justify-between border-b border-edge px-4 py-2.5">
          <h3 className="t-sub">Document étiqueté</h3>
          <span className="t-tag">{(tagged.match(LABEL_RE) ?? []).length} étiquettes</span>
        </header>
        <div ref={right} onScroll={() => sync(right.current, left.current)} className={pane}>
          {rightNodes}
        </div>
      </section>
    </div>
  );
}
