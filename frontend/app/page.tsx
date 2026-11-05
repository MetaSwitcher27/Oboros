"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";

export default function Landing() {
  const { user, loading } = useAuth();
  const router = useRouter();
  useEffect(() => { if (!loading && user) router.replace("/dashboard"); }, [loading, user, router]);

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 sm:px-6">
      <header className="flex items-center justify-between py-5">
        <Logo size={26} />
        <div className="flex gap-2">
          <Link href="/login" className="btn-ghost">Se connecter</Link>
          <Link href="/register" className="btn-primary">Créer un compte</Link>
        </div>
      </header>

      <main className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <h1 className="t-display">
            Vos documents partent sans vos données. Elles reviennent quand vous voulez.
          </h1>
          <p className="mt-6 max-w-[58ch] text-ink-dim" style={{ fontSize: "clamp(1rem, .95rem + .35vw, 1.2rem)" }}>
            Oboros remplace les noms, entreprises, hôtels, adresses et identifiants par des étiquettes
            uniques, en conservant la mise en page. Le traitement reste sur votre serveur : aucun service externe.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className="btn-primary">Anonymiser un document</Link>
            <Link href="/login" className="btn-ghost">J'ai déjà un compte</Link>
          </div>
        </div>

        <div className="panel-glow p-5 font-mono text-[13px] leading-relaxed sm:p-6" aria-label="Exemple avant et après">
          <p className="t-tag mb-2">Avant</p>
          <p className="text-ink">
            <span className="chip-real">Jean Dupont</span> a réservé une chambre à l'
            <span className="chip-real">Hôtel Pirate</span>, 12 rue des Lilas. Contact :{" "}
            <span className="chip-real">+33 6 12 34 56 78</span>.
          </p>
          <div className="my-5 border-t border-dashed border-edge" />
          <p className="t-tag mb-2">Après</p>
          <p className="text-ink">
            <span className="chip-label">[NOM_1]</span> a réservé une chambre à l'
            <span className="chip-label">[HOTEL_1]</span>, <span className="chip-label">[ADRESSE_1]</span>. Contact :{" "}
            <span className="chip-label">[TEL_1]</span>.
          </p>
        </div>
      </main>
    </div>
  );
}
