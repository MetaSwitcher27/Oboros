"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { EntityItem } from "@/lib/types";

export default function EntityTable({ entities }: { entities: EntityItem[] }) {
  const [reveal, setReveal] = useState(false);
  if (!entities.length) return <p className="t-tag">Aucune donnée personnelle détectée dans ce document.</p>;

  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-edge px-4 py-2.5">
        <h3 className="t-sub">Table de correspondance ({entities.length})</h3>
        <button className="btn-ghost !px-3 !py-1.5" onClick={() => setReveal((r) => !r)}>
          {reveal ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />}
          {reveal ? "Masquer" : "Afficher les valeurs"}
        </button>
      </div>
      <div className="scroll-thin max-h-[55vh] overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 bg-deep text-ink-dim">
            <tr>
              <th className="px-4 py-2 font-medium">Étiquette</th>
              <th className="px-4 py-2 font-medium">Type</th>
              <th className="px-4 py-2 font-medium">Valeur réelle</th>
              <th className="px-4 py-2 text-right font-medium">Occurrences</th>
            </tr>
          </thead>
          <tbody>
            {entities.map((e) => (
              <tr key={e.label} className="border-t border-edge/70">
                <td className="px-4 py-2"><span className="chip-label">{e.label}</span></td>
                <td className="px-4 py-2 t-tag">{e.type}</td>
                <td className={`px-4 py-2 ${reveal ? "" : "select-none blur-[5px]"}`}>{e.value}</td>
                <td className="px-4 py-2 text-right font-mono">{e.occurrences}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
