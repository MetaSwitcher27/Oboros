import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        void: "#07090E",
        deep: "#111726",
        edge: "#1E2740",
        cyan: { neon: "#00F0FF" },
        violet: { neon: "#7B2CBF" },
        matrix: "#00FF66",
        amber: { warn: "#FFB020" },
        danger: "#FF4D6D",
        ink: { DEFAULT: "#DCE4F5", dim: "#8B97B5" },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-grotesk)", "var(--font-inter)", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      boxShadow: {
        neon: "0 0 0 1px rgba(0,240,255,.35), 0 0 24px -4px rgba(0,240,255,.35)",
        matrix: "0 0 0 1px rgba(0,255,102,.4), 0 0 20px -6px rgba(0,255,102,.4)",
      },
    },
  },
  plugins: [],
};
export default config;
