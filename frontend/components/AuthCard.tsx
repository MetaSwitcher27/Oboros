import Link from "next/link";
import { Logo } from "./AppShell";

export default function AuthCard({ title, subtitle, children }: {
  title: string; subtitle?: string; children: React.ReactNode;
}) {
  return (
    <div className="grid min-h-screen place-items-center px-4 py-10">
      <div className="w-full max-w-md">
        <Link href="/" className="mb-8 inline-block"><Logo size={26} /></Link>
        <div className="panel-glow p-6 sm:p-8">
          <h1 className="t-title">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-ink-dim">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
