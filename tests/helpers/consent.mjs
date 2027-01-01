export async function accept(token) {
  const url = "http://127.0.0.1:3000/api/safety";
  const headers = {
    authorization: "Bearer " + token,
    "content-type": "application/json",
  };
  const { version } = await (await fetch(url, { headers })).json();
  const r = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      version,
      birth: "1990-01-01",
      terms: true,
      privacy: true,
    }),
  });
  if (!r.ok) throw Error("Fixture consent failed: " + r.status);
}
