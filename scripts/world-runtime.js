/* eslint-disable */
// Runs inside the closed frame, next to the author's page.
const React = require("react");
const { createRoot } = require("react-dom/client");
const { code, story, data, still } = window.__start;
delete window.__start;
const send = (type, more) => parent.postMessage({ type, ...more }, "*");
// Fatal when nothing is left on the screen.
let alive = false;
const fail = (e, fatal) =>
  send("error", {
    text: String((e && e.message) || e).slice(0, 300),
    fatal: fatal || !alive,
  });
addEventListener("error", (e) => fail(e.error || e.message));
addEventListener("unhandledrejection", (e) => fail(e.reason));

const style = document.createElement("style");
style.textContent =
  '*{box-sizing:border-box}html,body,#root{min-height:100%}html{--dock:96px;-webkit-text-size-adjust:100%}body{margin:0;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Apple SD Gothic Neo","Noto Sans KR","Malgun Gothic",sans-serif;word-break:keep-all;overflow-wrap:anywhere;-webkit-tap-highlight-color:transparent}#root{display:flow-root;min-height:100vh;padding-bottom:var(--dock)}button,input,textarea,select{font:inherit;color:inherit}button{cursor:pointer}img{max-width:100%}' +
  (still ? "::-webkit-scrollbar{display:none}" : "");
document.head.append(style);

let kept = data;
const save = (next) => {
  kept = next;
  // Only what can be written down survives. Anything else says so here.
  const text = JSON.stringify(next === undefined ? null : next);
  if (text.length > 60000) throw Error("저장할 내용이 너무 많아요.");
  send("save", { data: JSON.parse(text) });
};
const asked = new Map();
const image = (name) => {
  if (!asked.has(name)) {
    let done;
    const wait = new Promise((r) => (done = r));
    wait.done = done;
    asked.set(name, wait);
    send("image", { name: String(name) });
  }
  return asked.get(name);
};
addEventListener("message", (e) => {
  if (e.source !== parent || !e.data || e.data.type !== "image") return;
  const wait = asked.get(e.data.name);
  if (wait) wait.done(e.data.blob ? URL.createObjectURL(e.data.blob) : null);
});
const fever = {
  story,
  save,
  load: () => kept,
  // State that is still there the next time this talk's world is opened.
  useSave(first) {
    const [value, set] = React.useState(() =>
      kept === null || kept === undefined
        ? typeof first === "function"
          ? first()
          : first
        : kept,
    );
    const was = React.useRef(value);
    React.useEffect(() => {
      if (was.current === value) return;
      was.current = value;
      save(value);
    }, [value]);
    return [value, set];
  },
  image,
  Image({ name, alt = "", ...rest }) {
    const [src, set] = React.useState(null);
    React.useEffect(() => {
      let on = true;
      set(null);
      image(name).then((url) => on && set(url));
      return () => {
        on = false;
      };
    }, [name]);
    return React.createElement(src ? "img" : "span", {
      ...rest,
      ...(src ? { src, alt } : { "aria-hidden": true }),
    });
  },
  back: () => send("back"),
};
const libraries = { react: { ...React, default: React }, fever };
Object.defineProperty(libraries.react, "__esModule", { value: true });
window.__page = {
  exports: {},
  require(name) {
    if (!Object.hasOwn(libraries, name))
      throw Error("react와 fever만 불러올 수 있어요: " + name);
    return libraries[name];
  },
  React,
  fever,
};
const script = document.createElement("script");
// The names in front work without an import. A page may still declare its own.
script.textContent =
  '(function(exports,require,React,fever,useState,useEffect,useRef,useMemo,useCallback,useReducer){"use strict";{' +
  code +
  "\n}}).call(undefined,__page.exports,__page.require,__page.React,__page.fever,React_.useState,React_.useEffect,React_.useRef,React_.useMemo,React_.useCallback,React_.useReducer)";
window.React_ = React;
document.head.append(script);
const Page = window.__page.exports.default;
if (Page) {
  let broken = false;
  createRoot(document.getElementById("root"), {
    onUncaughtError(e) {
      broken = true;
      fail(e, true);
    },
    onCaughtError: (e) => fail(e),
  }).render(React.createElement(Page));
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      if (broken) return;
      alive = true;
      send("ready");
    }),
  );
}
