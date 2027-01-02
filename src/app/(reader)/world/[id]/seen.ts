// Which pages this device has been into, so a fresh one can say it just opened.
const key = (chat: string) => "lucid:seen:" + chat;
export function seen(chat: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(key(chat)) ?? "[]");
  } catch {
    return [];
  }
}
export function see(chat: string, page: string) {
  try {
    localStorage.setItem(
      key(chat),
      JSON.stringify([...new Set([...seen(chat), page])]),
    );
  } catch {
    // A private window may refuse. It only says "just opened" once more.
  }
}
