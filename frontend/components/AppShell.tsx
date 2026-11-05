"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { FilePlus2, LayoutDashboard, LogOut, RotateCcw, ShieldCheck, ShieldHalf } from "lucide-react";
import { useAuth } from "./AuthProvider";

const NAV = [
  { href: "/dashboard", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/anonymize", label: "Anonymiser", icon: FilePlus2 },
  { href: "/reinject", label: "Ré-injecter", icon: RotateCcw },
];

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-2 font-display font-semibold tracking-tight">
      <ShieldHalf size={size} className="text-cyan-neon" aria-hidden />
      Anonym<span className="text-cyan-neon">Guard</span>
    </span>
  );
}

export default function AppShell({ children, adminOnly = false }: { children: React.ReactNode; adminOnly?: boolean }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const path = usePathname();

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
    if (!loading && user && adminOnly && user.role !== "admin") router.replace("/dashboard");
  }, [loading, user, adminOnly, router]);

  if (loading || !user) {
    return <div className="grid min-h-screen place-items-center t-tag">Vérification de la session…</div>;
  }

  const items = user.role === "admin" ? [...NAV, { href: "/admin", label: "Administration", icon: ShieldCheck }] : NAV;

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 sm:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-edge py-4">
        <Link href="/dashboard"><Logo /></Link>
        <nav className="flex flex-wrap items-center gap-1" aria-label="Navigation principale">
          {items.map(({ href, label, icon: Icon }) => {
            const active = path === href || path.startsWith(href + "/");
            return (
              <Link key={href} href={href}
                className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-sm transition-colors ${
                  active ? "bg-cyan-neon/10 text-cyan-neon" : "text-ink-dim hover:text-ink"}`}>
                <Icon size={16} aria-hidden /> {label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center gap-3">
          <span className="t-tag hidden sm:inline">{user.email} · {user.role}</span>
          <button className="btn-ghost !px-3 !py-2" onClick={async () => { await logout(); router.replace("/login"); }}>
            <LogOut size={16} aria-hidden /> Se déconnecter
          </button>
        </div>
      </header>
      <main className="flex-1 py-8">{children}</main>
    </div>
  );
}
