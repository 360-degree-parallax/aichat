import { sql } from "drizzle-orm";
import { catalog } from "./originals";

// The talk, if its world is there for this reader.
export const talk = (user: string, chat: string) => sql`from chats c
 join works w on w.id::text=lower(c.opening->>'workId')
 where c.owner_id=${user} and c.id=${chat} and c.opening->>'preview'='false'
 and ${catalog(sql`w.owner_id`)} and not w.suspended`;
// Whether the page `r` is open in this talk: by its turns, or by flares.
export const opened = (user: string, chat: string) =>
  sql`((r.live->>'opensAt')::int<=(select count(*) from chat_turns x where x.chat_id=${chat} and x.status='complete')
 or exists(select 1 from realm_unlocks u where u.owner_id=${user} and u.realm_id=r.id))`;
