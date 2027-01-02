import { IdentityPoolClient } from "google-auth-library";
import { getVercelOidcToken } from "@vercel/oidc";
import { createVertex } from "@ai-sdk/google-vertex";
import { estimate } from "./cost";
import { z } from "zod";
export const vertexIds = [
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.1-flash-lite",
  "gemini-4-argon",
  "gemini-3.1-pro-preview",
  "gemini-4-neon",
  "gemini-4-hydrogen",
  "gemini-4-carbon",
] as const;
const price = z.strictObject({
  base: z.int().min(1).max(10000),
  step: z.int().min(0).max(1000),
});
export function vertexPricing(id: string) {
  if (
    !vertexIds.some((v) => v === id) ||
    !process.env.GOOGLE_VERTEX_PROJECT ||
    process.env.GOOGLE_VERTEX_API_KEY ||
    !["global", "us", "eu"].includes(
      process.env.GOOGLE_VERTEX_LOCATION || "global",
    )
  )
    return;
  try {
    const rates = estimate(id, { inputTokens: 0, outputTokens: 0 }).rates;
    if (!rates?.input || !rates.output || !rates.read) return;
    const config = price.parse(
      JSON.parse(process.env.VERTEX_PRICES || "{}")[id],
    );
    return {
      ...config,
      name: id
        .split("-")
        .map((s) => s[0].toUpperCase() + s.slice(1))
        .join(" "),
    };
  } catch {
    return;
  }
}
let provider: ReturnType<typeof createVertex> | undefined;
export function vertexModel(id: string) {
  if (
    !vertexIds.some((v) => v === id) ||
    !process.env.GOOGLE_VERTEX_PROJECT ||
    process.env.GOOGLE_VERTEX_API_KEY
  )
    throw Error("Vertex model unavailable");
  provider ??= createVertex({
    googleAuthOptions: googleOptions(),
    project: process.env.GOOGLE_VERTEX_PROJECT,
    location: process.env.GOOGLE_VERTEX_LOCATION || "global",
  });
  return provider(id);
}
export function googleOptions() {
  const audience = process.env.GOOGLE_VERTEX_WIF_AUDIENCE;
  const raw = process.env.GOOGLE_VERTEX_CREDENTIALS_JSON;
  if (audience) {
    if (
      raw ||
      !/^\/\/iam\.googleapis\.com\/projects\/\d+\/locations\/global\/workloadIdentityPools\/[a-z0-9-]+\/providers\/[a-z0-9-]+$/.test(
        audience,
      )
    )
      throw Error("Invalid Vertex federation configuration");
    return {
      authClient: new IdentityPoolClient({
        audience,
        subject_token_type: "urn:ietf:params:oauth:token-type:jwt",
        token_url: "https://sts.googleapis.com/v1/token",
        subject_token_supplier: {
          getSubjectToken: async () => getVercelOidcToken(),
        },
        scopes: ["https://www.googleapis.com/auth/cloud-platform"],
      }),
    };
  }
  if (raw) {
    try {
      const credentials = z
        .object({
          type: z.literal("service_account"),
          client_email: z.email().endsWith(".iam.gserviceaccount.com"),
          private_key: z.string().startsWith("-----BEGIN PRIVATE KEY-----"),
        })
        .parse(JSON.parse(raw));
      return { credentials };
    } catch {
      throw Error("Invalid Vertex service account");
    }
  }
}
