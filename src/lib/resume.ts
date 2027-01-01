// The answer someone gave before they had an account. It waits in this tab
// until the story can take it, so it never shows in an address.
export type Answer = { id: string; choice?: number; text?: string };
const key = "lucid:answer";
export function keep(answer: Answer | null) {
  try {
    if (answer) sessionStorage.setItem(key, JSON.stringify(answer));
    else sessionStorage.removeItem(key);
  } catch {}
}
export function kept(id: string): Answer | null {
  try {
    const a = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return a?.id === id ? a : null;
  } catch {
    return null;
  }
}
