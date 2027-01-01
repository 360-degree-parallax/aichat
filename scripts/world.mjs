// Builds public/world.js: React and the few functions an author's page may use.
// Run it again after changing world-runtime.js or upgrading React.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const { minify } = createRequire(import.meta.url)("next/dist/compiled/terser");
const read = (path) =>
  readFileSync(new URL("../" + path, import.meta.url), "utf8");
const files = {
  react: "node_modules/react/cjs/react.production.js",
  scheduler: "node_modules/scheduler/cjs/scheduler.production.js",
  "react-dom": "node_modules/react-dom/cjs/react-dom.production.js",
  "react-dom/client":
    "node_modules/react-dom/cjs/react-dom-client.production.js",
  start: "scripts/world-runtime.js",
};
const source =
  '(function(){var process={env:{NODE_ENV:"production"}},m={' +
  Object.entries(files)
    .map(
      ([name, path]) =>
        JSON.stringify(name) +
        ":function(require,exports,module){" +
        read(path) +
        "}",
    )
    .join(",") +
  '},c={};function r(n){if(!c[n]){c[n]={exports:{}};m[n](r,c[n].exports,c[n])}return c[n].exports}r("start")})();';
const { code } = await minify(source, { compress: true, mangle: true });
writeFileSync(new URL("../public/world.js", import.meta.url), code + "\n");
console.log(code.length + " bytes");
