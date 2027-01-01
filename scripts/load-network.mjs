// Preload in the disposable Next process. Refuse external API traffic,
// including a production Supabase URL accidentally baked into a build.
const localFetch = globalThis.fetch;
globalThis.fetch = (resource, ...args) => {
  const url = new URL(resource instanceof Request ? resource.url : resource);
  if (url.origin !== "http://127.0.0.1:55433")
    throw Error("Unexpected load-test provider");
  return localFetch(resource, ...args);
};
