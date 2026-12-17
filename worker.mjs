import grammar from "./chart-commands.cjs";
import parser from "./browser-parser.mjs";
export { complete } from "./autocomplete.mjs";

const origins = new Set(["https://adamshap.github.io", "https://adam-hale-shapiro.com"]);
const devOrigin = /^http:\/\/(?:localhost|127\.0\.0\.1):\d{1,5}$/;
const maxBytes = 4096;
class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function payload(request) {
  const type=request.headers.get("content-type") || "";
  const browserJSON=request.headers.has("Origin") && /^text\/plain(?:\s*;|$)/i.test(type);
  if (!browserJSON && !/^application\/json(?:\s*;|$)/i.test(type))
    throw new RequestError(415, "Use application/json.");
  if (!request.body) throw new RequestError(400, "Provide a request.");
  const reader = request.body.getReader();
  const buffer = new Uint8Array(maxBytes);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (size + value.length > maxBytes) {
        await reader.cancel();
        throw new RequestError(413, "Request is too long.");
      }
      buffer.set(value, size);
      size += value.length;
    }
  } finally {
    reader.releaseLock();
  }
  try { return JSON.parse(new TextDecoder().decode(buffer.subarray(0, size))); }
  catch { throw new RequestError(400, "Provide valid JSON."); }
}

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const origin = request.headers.get("origin");
    const headers = new Headers({ "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", Vary: "Origin" });
    const respond = (body, status = 200) => Response.json(body, { status, headers });
    if (origin && !origins.has(origin) && !(env.ALLOW_LOCAL_PREVIEW === "true" && devOrigin.test(origin)))
      return respond({ error: "Origin is unavailable." }, 403);
    if (origin) headers.set("Access-Control-Allow-Origin", origin);
    if (path === "/health" && request.method === "GET") return respond({ ready: true, version: 1 });
    if (!["/v1/interpret", "/v1/complete"].includes(path)) return respond({ error: "Not found." }, 404);
    if (request.method === "OPTIONS") {
      headers.set("Access-Control-Allow-Methods", "POST, OPTIONS");
      headers.set("Access-Control-Allow-Headers", "Content-Type");
      headers.set("Access-Control-Max-Age", "600");
      return new Response(null, { status: 204, headers });
    }
    if (request.method !== "POST") return respond({ error: "Use POST." }, 405);
    try {
      const body = await payload(request);
      if (typeof body?.text !== "string" || body.text.length > 600)
        return respond({ error: "Enter up to 600 characters." }, 400);
      if (path === "/v1/complete") return respond(parser.complete(body.text, body.context || {}));
      const parts = parser.split(body.text);
      if (parts.length > 12) return respond({ error: "Run up to 12 commands at a time." }, 400);
      return respond({ commands: parts.map(text => {
        const command = parser.parse(text);
        return { text, command, intent: grammar.chartRequestIntent(command, text) };
      }) });
    } catch (error) {
      return respond({ error: error instanceof RequestError ? error.message : "Chart Genie could not process that request." },
        error instanceof RequestError ? error.status : 500);
    } finally {
      grammar.clearRequestCache();
    }
  },
};
