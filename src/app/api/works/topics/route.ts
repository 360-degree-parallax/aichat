import { topics } from "../../../../lib/discover";
import { owner } from "../../../../lib/history";
import { status } from "../../../../lib/studio";
export async function GET(req: Request) {
  const user = await owner(req);
  return user ? topics(user) : status(401);
}
