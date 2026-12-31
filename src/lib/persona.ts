import { sql } from "drizzle-orm";
import { database } from "./history";
export async function personaText(user: string, id: string) {
  const [p] = await database().execute<{ name: string; description: string }>(
    sql`select name,description from personas where owner_id=${user} and id=${id}`,
  );
  return p ? p.name + "\n" + p.description : null;
}
