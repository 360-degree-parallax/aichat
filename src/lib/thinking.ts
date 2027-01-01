type Setting =
  { thinking: { type: "disabled" | "between_tools" } } | { effort: "low" };

// Thinking shares the output limit with the answer and is on by default, so an
// unset level can spend the whole limit before the first word of the reply.
const setting = (model: string): Setting | undefined => {
  if (model.startsWith("claude-haiku-5-5"))
    return { thinking: { type: "disabled" } };
  if (model.startsWith("claude-sonnet-5-5"))
    return { thinking: { type: "between_tools" } };
  // These models always think; effort is the only control.
  if (/^claude-(opus-5-[56]|sonnet-5-6)/.test(model)) return { effort: "low" };
};
export const thinks = (model: string) => "effort" in (setting(model) ?? {});
export const restrain = (model: string) => {
  const anthropic = setting(model);
  return anthropic && { anthropic };
};
