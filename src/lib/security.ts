import { createHmac } from "node:crypto";
import { isIP } from "node:net";
export function network(req: Request) {
  // Only a single address overwritten by the trusted ingress is usable.
  const header = process.env.TRUSTED_IP_HEADER;
  const ip = header ? req.headers.get(header)?.trim() : null;
  if (!ip || !isIP(ip) || !process.env.IP_HASH_SECRET) return "shared";
  const normalized =
    isIP(ip) === 6 ? new URL("http://[" + ip + "]").hostname : ip;
  return createHmac("sha256", process.env.IP_HASH_SECRET)
    .update(normalized)
    .digest("hex");
}

export function needsMfa() {
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
  return !(
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    process.env.CHAT_MODE !== "claude" &&
    process.env.TOSS_MODE !== "live" &&
    process.env.ADMIN_MFA !== "required"
  );
}
// Only called after Supabase getUser validated this exact bearer token.
export function elevated(
  token: string,
  user: { id: string; is_anonymous?: boolean; factors?: { status: string }[] },
) {
  try {
    const claims = JSON.parse(
      Buffer.from(token.split(".")[1], "base64url").toString(),
    );
    return (
      !user.is_anonymous &&
      claims.sub === user.id &&
      claims.aal === "aal2" &&
      user.factors?.some((f) => f.status === "verified") === true
    );
  } catch {
    return false;
  }
}
// Never forward request data, exceptions or database details to logs.
export function safeLog(event: string, ..._private: unknown[]) {
  console.error(
    JSON.stringify({
      event: [
        "rate_store_failed",
        "api_failed",
        "auth_failed",
        "mfa_required",
        "maintenance_failed",
      ].includes(event)
        ? event
        : "redacted",
    }),
  );
}

// Catch application errors before the framework can log SQL parameters or bodies.
export function protectedRoute(handler: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    try {
      return await handler(req);
    } catch (error) {
      safeLog("api_failed", error);
      return Response.json({ error: "internal_error" }, { status: 500 });
    }
  };
}
