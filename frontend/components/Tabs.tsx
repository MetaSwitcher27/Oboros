"use client";

export default function Tabs<T extends string>({
  tabs, value, onChange,
}: { tabs: { id: T; label: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div role="tablist" className="flex gap-1 overflow-x-auto border-b border-edge">
      {tabs.map((t) => (
        <button key={t.id} role="tab" aria-selected={value === t.id} onClick={() => onChange(t.id)}
          className={`-mb-px whitespace-nowrap border-b-2 px-4 py-2.5 text-sm transition-colors ${
            value === t.id ? "border-cyan-neon text-cyan-neon" : "border-transparent text-ink-dim hover:text-ink"}`}>
          {t.label}
        </button>
      ))}
    </div>
  );
}
