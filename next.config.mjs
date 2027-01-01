// Keep Next.js from editing the repository's project specification.
export default {
  async headers() {
    return [
      {
        source: "/credits",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        source: "/api/:path*",
        headers: [{ key: "Cache-Control", value: "private, no-store" }],
      },
    ];
  },
  agentRules: false,
  experimental: { agentUpgrade: false },
};
