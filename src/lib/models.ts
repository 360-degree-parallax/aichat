import { z } from "zod";
// Kept apart from pricing so that screens can import it.
export const models = z.enum([
  "claude-sonnet-5-5",
  "claude-haiku-5-5",
  "claude-opus-5-5",
]);
export type Model = z.infer<typeof models>;
