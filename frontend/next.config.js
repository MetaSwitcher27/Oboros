/** @type {import('next').NextConfig} */
const BACKEND_URL = process.env.BACKEND_URL || "http://localhost:8000";

module.exports = {
  poweredByHeader: false,
  reactStrictMode: true,
  // Le navigateur ne parle qu'à Next (même origine) → cookie HttpOnly SameSite=Lax, pas de CORS.
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/:path*` }];
  },
  // L'anonymisation (NER + LLM) peut dépasser 30 s : on relève le délai du proxy.
  experimental: { proxyTimeout: 300_000 },
};
