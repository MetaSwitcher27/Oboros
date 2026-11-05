"use client";

import { useEffect, useRef } from "react";

interface Ripple { x: number; y: number; t: number }
interface Bokeh { x: number; y: number; r: number; vx: number; a: number; c: number }

/**
 * Vague de points lumineux fidèle au visuel de référence :
 * - ruban dense de points (maillage) qui se tord et ondule, doublé d'un ruban plus flou en arrière-plan ;
 * - halo diffus le long du ruban et bulles de bokeh qui dérivent (effet « trouble ») ;
 * - filaments verticaux fins terminés par un point brillant avec halo ;
 * - mélange additif ; un clic/toucher n'importe où fait onduler la vague ;
 * - position="top" : suspendue en haut, derrière le titre ; position="bottom" : posée en bas ;
 * - z-index -1, jamais d'interception des clics, pause onglet masqué, image fixe si « réduire les animations ».
 */
export default function WaveCanvas({ position = "bottom" }: { position?: "top" | "bottom" }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const flip = position === "top";

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const GAP = 8, ROWS = 18;
    let w = 0, h = 0, raf = 0, t = 0;
    const ripples: Ripple[] = [];

    // Sprites de halo pré-rendus (beaucoup plus rapides que shadowBlur)
    const sprite = (rgb: string) => {
      const c = document.createElement("canvas"); c.width = c.height = 64;
      const g = c.getContext("2d")!;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, `rgba(${rgb},1)`); grad.addColorStop(0.35, `rgba(${rgb},0.35)`); grad.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
      return c;
    };
    const SP = [sprite("0,240,255"), sprite("40,120,255"), sprite("123,44,191"), sprite("210,255,255")];
    const glow = (s: HTMLCanvasElement, x: number, y: number, size: number, a: number) => {
      ctx.globalAlpha = a; ctx.drawImage(s, x - size / 2, y - size / 2, size, size);
    };

    let bokeh: Bokeh[] = [];
    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const box = canvas.getBoundingClientRect();
      w = box.width; h = box.height;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      bokeh = Array.from({ length: Math.max(5, Math.round(w / 170)) }, () => ({
        x: Math.random() * w, y: h * (0.25 + Math.random() * 0.6), r: 16 + Math.random() * 46,
        vx: (Math.random() - 0.5) * 6, a: 0.12 + Math.random() * 0.22, c: Math.floor(Math.random() * 3),
      }));
    };

    const ripple = (x: number, y: number, now: number) => {
      let dy = 0;
      for (const r of ripples) {
        const age = (now - r.t) / 1000;
        const d = Math.hypot(x - r.x, y - r.y) - age * 320;
        dy += 20 * Math.exp(-age * 1.4) * Math.exp(-(d * d) / 3600) * Math.cos(d / 9);
      }
      return dy;
    };

    // Un ruban : maillage de points + filaments. layer 0 = net (devant), 1 = flou (derrière)
    const ribbon = (now: number, layer: number) => {
      const back = layer === 1, gap = back ? GAP * 2 : GAP, rows = back ? 9 : ROWS;
      const ph = back ? 1.3 : 0, amp = back ? 1.25 : 1, alpha = back ? 0.4 : 1;
      for (let x = 0; x <= w + gap; x += gap) {
        const k = x / w, col = Math.round(x / GAP);
        const centre = h * 0.64 + (Math.sin(k * 5.2 + t * 0.8 + ph) * h * 0.12 + Math.sin(k * 11 - t * 1.3 + ph) * h * 0.035) * amp
          + ripple(x, h * 0.64, now);
        // le ruban se tord : épaisseur variable le long de x
        const thick = h * (0.07 + 0.09 * Math.abs(Math.sin(k * 3.1 + t * 0.35 + ph))) * amp;
        let top = centre;
        for (let r = 0; r < rows; r++) {
          const u = r / (rows - 1) - 0.5;
          const y = centre + u * thick * 2 + Math.sin(k * 6 + t * 0.7 + r * 0.45) * 5;
          if (y < top) top = y;
          const tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(x * 0.035 + r * 0.8 + t * 2.2));
          const edge = 1 - Math.abs(u) * 0.9;
          const s = back ? 2.2 : 1.1 + 1.1 * edge;
          ctx.globalAlpha = (0.2 + 0.7 * edge) * tw * alpha;
          ctx.fillStyle = r % 5 === 0 ? "rgb(190,250,255)" : "rgb(0,225,255)";
          ctx.fillRect(x - s / 2, y - s / 2, s, s);
        }
        // filaments verticaux : très nombreux, hauteur maximale au centre, irrégulière
        const env = Math.pow(Math.sin(Math.PI * Math.min(Math.max(k, 0), 1)), 1.1);
        const len = h * 0.62 * env * (0.18 + 0.82 * (0.5 + 0.5 * Math.sin(col * 1.9 + t * 0.45) * Math.cos(col * 0.37 + t * 0.2)));
        if (len > 8 && (back ? col % 3 === 0 : col % 2 === 0)) {
          ctx.globalAlpha = 0.34 * alpha; ctx.strokeStyle = "rgb(60,200,255)"; ctx.lineWidth = 0.7;
          ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, top - len); ctx.stroke();
          const hot = col % 6 === 0;
          glow(hot ? SP[2] : SP[0], x, top - len, back ? 20 : 13, 0.85 * alpha);
          ctx.globalAlpha = alpha; ctx.fillStyle = hot ? "rgb(220,190,255)" : "rgb(220,255,255)";
          ctx.fillRect(x - 1, top - len - 1, 2, 2);
        }
      }
    };

    const draw = (now: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      if (flip) { ctx.translate(0, h); ctx.scale(1, -1); }
      ctx.globalCompositeOperation = "lighter";
      for (let i = ripples.length - 1; i >= 0; i--) if (now - ripples[i].t > 2800) ripples.splice(i, 1);

      // halo diffus le long du ruban (effet trouble)
      for (let x = 0; x <= w + 40; x += 36) {
        const k = x / w;
        const c = h * 0.64 + Math.sin(k * 5.2 + t * 0.8) * h * 0.12;
        glow(SP[1], x, c, h * 0.55, 0.16);
        glow(SP[0], x, c, h * 0.28, 0.12);
      }
      // bokeh
      for (const b of bokeh) {
        if (!reduce) { b.x += b.vx / 60; if (b.x < -b.r) b.x = w + b.r; else if (b.x > w + b.r) b.x = -b.r; }
        glow(SP[b.c === 2 ? 2 : b.c], b.x, b.y + Math.sin(t * 0.5 + b.r) * 8, b.r * 2.4, b.a);
      }
      ribbon(now, 1);
      ribbon(now, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
    };

    let last = performance.now();
    const loop = (now: number) => { t += (now - last) / 1000; last = now; draw(now); raf = requestAnimationFrame(loop); };
    const start = () => { cancelAnimationFrame(raf); last = performance.now(); if (reduce) draw(last); else raf = requestAnimationFrame(loop); };
    const onVisibility = () => (document.hidden ? cancelAnimationFrame(raf) : start());
    const onResize = () => { resize(); start(); };
    const onDown = (e: PointerEvent) => {
      if (reduce) return;
      const box = canvas.getBoundingClientRect();
      const y = e.clientY - box.top;
      ripples.push({ x: e.clientX - box.left, y: flip ? h - y : y, t: performance.now() });
    };

    resize(); start();
    window.addEventListener("resize", onResize);
    window.addEventListener("pointerdown", onDown);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      window.removeEventListener("pointerdown", onDown);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [flip]);

  const mask = `linear-gradient(to ${flip ? "bottom" : "top"}, #000 55%, transparent)`;
  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-x-0 h-[58vh] w-full ${flip ? "top-0" : "bottom-0"}`}
      style={{ zIndex: -1, opacity: 0.9, maskImage: mask, WebkitMaskImage: mask }}
    />
  );
}
