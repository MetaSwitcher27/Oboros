"use client";

import { useEffect, useRef } from "react";

/** Ondulation au clic/toucher, comme un doigt qui touche l'eau : trois anneaux cyan, violet, vert. */
export default function ClickRipple() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const onDown = (e: PointerEvent) => {
      if (reduce || !host.current) return;
      const el = document.createElement("span");
      el.className = "ob-ripple";
      el.style.left = `${e.clientX}px`;
      el.style.top = `${e.clientY}px`;
      el.innerHTML = "<i></i><i></i><i></i>";
      host.current.appendChild(el);
      window.setTimeout(() => el.remove(), 1700);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, []);

  return <div ref={host} aria-hidden="true" className="pointer-events-none fixed inset-0 z-[60] overflow-hidden" />;
}
