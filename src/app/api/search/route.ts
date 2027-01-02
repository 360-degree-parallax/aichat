import { protectedRoute } from "../../../lib/security";
import { reader } from "../../../lib/safety";
import { find } from "../../../lib/discover";
import { status } from "../../../lib/studio";
async function handleGET(req: Request) {
  const user = await reader(req);
  if (user instanceof Response) return user;
  const q = new URL(req.url).searchParams.get("q")?.trim() ?? "";
  const word = q.replace(/^[@#]/, "");
  return !word || q.length > 100 || q.includes("\0")
    ? status(400)
    : find(user, word);
}

export const GET = protectedRoute(handleGET);
