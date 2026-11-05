"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";

/** Balayage de dégradé cyan → violet → vert après chaque changement d'interface (pas au premier chargement). */
export default function PageTransition() {
  const path = usePathname();
  const first = useRef(true);
  const [n, setN] = useState(0);

  useEffect(() => {
    if (first.current) { first.current = false; return; }
    setN((k) => k + 1);
  }, [path]);

  return n ? <div key={n} aria-hidden="true" className="ob-sweep" /> : null;
}
