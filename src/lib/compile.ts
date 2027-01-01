import ts from "typescript";
// Turns an author's JSX into plain script. It is only translated here and
// never run on the server.
export function compile(
  source: string,
): { code: string } | { line: number | null; error: string } {
  const r = ts.transpileModule(source, {
    fileName: "page.tsx",
    reportDiagnostics: true,
    compilerOptions: {
      jsx: ts.JsxEmit.React,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      removeComments: true,
    },
  });
  const wrong = r.diagnostics?.find(
    (d) => d.category === ts.DiagnosticCategory.Error,
  );
  if (wrong)
    return {
      line:
        wrong.file && wrong.start !== undefined
          ? wrong.file.getLineAndCharacterOfPosition(wrong.start).line + 1
          : null,
      error: ts.flattenDiagnosticMessageText(wrong.messageText, " "),
    };
  if (!/\bexports\.default\b/.test(r.outputText))
    return { line: null, error: "export default가 있어야 화면이 나와요." };
  return { code: r.outputText };
}
