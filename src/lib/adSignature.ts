import { createHash, timingSafeEqual } from "node:crypto";

// AppLixir web callback, MD5 and TID mode. Never trust query.secretKey.
export function signedReward(
  p: URLSearchParams,
  key: string,
  game: string,
  secret: string,
) {
  const id = p.get("userId") ?? "",
    tid = p.get("tid") ?? "",
    sig = p.get("signature") ?? "";
  if (
    !key ||
    !game ||
    !secret ||
    p.get("gameApiKey") !== key ||
    p.get("gameId") !== game ||
    !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(id) ||
    !tid ||
    tid.length > 256 ||
    !/^[0-9a-f]{32}$/.test(sig)
  )
    return null;
  const expected = createHash("md5")
    .update(key + game + id + tid + secret)
    .digest();
  return timingSafeEqual(expected, Buffer.from(sig, "hex"))
    ? { id, tid }
    : null;
}
