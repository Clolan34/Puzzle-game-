import { createServer, type IncomingMessage } from "node:http";
import { realpath, stat, readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { service, Fault } from "./service";
import { operator, OperatorFault, loopbackOperatorPeer } from "./operator";
import { operatorHTML, operatorJS, operatorCSS } from "./operator-page";
const api = service(process.env.DATABASE_PATH || "relic.sqlite"),
  root = resolve(process.env.RELIC_STATIC_ROOT || "dist"),
  buckets = new Map<string, { n: number; until: number }>(),
  allowed = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
const ops = operator(api.db, process.env.RELIC_ADMIN_ACCOUNTS);
if (ops.misconfigured)
  console.error(
    "Relic Isles: operator configuration invalid; console disabled.",
  );
async function readJson(req: IncomingMessage, limit = 512000) {
  const chunks: Buffer[] = [];
  let count = 0;
  const declared = Number(req.headers["content-length"] ?? 0);
  if (declared > limit) throw new Fault(413, "Request too large.");
  for await (const chunk of req) {
    const b = Buffer.from(chunk);
    count += b.length;
    if (count > limit) throw new Fault(413, "Request too large.");
    chunks.push(b);
  }
  if (
    count &&
    !/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] ?? "")
  )
    throw new Fault(415, "Send JSON requests as application/json.");
  let body;
  try {
    body = count ? JSON.parse(Buffer.concat(chunks).toString()) : {};
  } catch {
    throw new Fault(400, "Invalid JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body))
    throw new Fault(400, "Invalid request.");
  return body;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of buckets) if (v.until < now) buckets.delete(k);
  api.db.prepare("DELETE FROM sessions WHERE expires<?").run(now);
  api.db.prepare("DELETE FROM tickets WHERE expires<?").run(now);
}, 60000).unref();
createServer(async (req, res) => {
  try {
    const p = new URL(req.url ?? "/", "http://localhost").pathname;
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("X-Frame-Options", "DENY");
    if (
      p === "/operator" ||
      p === "/operator.js" ||
      p === "/operator.css" ||
      p.startsWith("/operator/")
    ) {
      res.setHeader("Cache-Control", "no-store");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; form-action 'none'; base-uri 'none'",
      );
      res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
      if (
        !ops.enabled ||
        !loopbackOperatorPeer(
          req.socket.remoteAddress,
          req.headers.host,
          req.headers.origin,
        ) ||
        req.headers.forwarded ||
        req.headers["x-forwarded-for"] ||
        req.headers["x-forwarded-host"] ||
        req.headers["x-real-ip"]
      )
        throw new Fault(404, "Operator console unavailable.");
      if (p === "/operator" || p === "/operator.js" || p === "/operator.css") {
        if (req.method !== "GET" && req.method !== "HEAD")
          throw new Fault(405, "Method unavailable.");
        const [type, payload] =
          p === "/operator"
            ? ["text/html; charset=utf-8", operatorHTML]
            : p === "/operator.js"
              ? ["application/javascript; charset=utf-8", operatorJS]
              : ["text/css; charset=utf-8", operatorCSS];
        res.setHeader("Content-Type", type);
        res.end(req.method === "HEAD" ? undefined : payload);
        return;
      }
      if (!p.startsWith("/operator/api/"))
        throw new Fault(404, "Unknown operator route.");
      if (req.method !== "GET" && req.method !== "PUT")
        throw new Fault(405, "Method unavailable.");
      const key = "operator-" + req.socket.remoteAddress,
        now = Date.now();
      let bucket = buckets.get(key);
      if (!bucket || bucket.until <= now) {
        bucket = { n: 0, until: now + 60000 };
        buckets.set(key, bucket);
      }
      if (++bucket.n > 100) throw new Fault(429, "Try again shortly.");
      const token =
        /^Bearer (rla_[A-Za-z0-9_-]{43})$/.exec(
          req.headers.authorization ?? "",
        )?.[1] ?? "";
      const body = await readJson(req, 42000);
      const result = ops.route(
        req.method,
        p.slice("/operator/api/".length),
        body,
        token,
      );
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(result));
      return;
    }
    if (!p.startsWith("/api/")) {
      if (req.method !== "GET" && req.method !== "HEAD")
        throw new Fault(405, "Method unavailable.");
      let decoded: string;
      try {
        decoded = decodeURIComponent(p === "/" ? "/index.html" : p);
      } catch {
        throw new Fault(400, "Invalid file path.");
      }
      const f = resolve(root, "." + decoded);
      const actual = await realpath(f).catch(() => "");
      const actualRoot = await realpath(root).catch(() => root);
      if (
        !f.startsWith(root + sep) ||
        !actual.startsWith(actualRoot + sep) ||
        !(await stat(actual).catch(() => null))?.isFile()
      )
        throw new Fault(404, "File unavailable.");
      const mime: Record<string, string> = {
        ".js": "application/javascript",
        ".html": "text/html",
        ".css": "text/css",
        ".svg": "image/svg+xml",
        ".webp": "image/webp",
        ".png": "image/png",
        ".woff": "font/woff",
        ".woff2": "font/woff2",
      };
      res.setHeader(
        "Content-Type",
        mime[extname(f)] ?? "application/octet-stream",
      );
      res.end(req.method === "HEAD" ? undefined : await readFile(actual));
      return;
    }
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Vary", "Origin");
    const origin = req.headers.origin;
    if (origin) {
      let same = false;
      try {
        const u = new URL(origin);
        same =
          ["http:", "https:"].includes(u.protocol) &&
          u.host === req.headers.host;
      } catch {}
      if (!same && !allowed.includes(origin))
        throw new Fault(403, "Origin unavailable.");
      res.setHeader("Access-Control-Allow-Origin", origin);
    }
    if (req.method === "OPTIONS") {
      res
        .writeHead(204, {
          "Access-Control-Allow-Methods": "GET,POST,PUT,DELETE,OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type,Authorization",
        })
        .end();
      return;
    }
    if (!["GET", "POST", "PUT", "DELETE"].includes(req.method ?? ""))
      throw new Fault(405, "Method unavailable.");
    const authRoute = [
        "/api/login",
        "/api/guest",
        "/api/register",
        "/api/account",
      ].includes(p),
      k = req.socket.remoteAddress + "-" + authRoute,
      now = Date.now();
    let bucket = buckets.get(k);
    if (!bucket || bucket.until <= now) {
      bucket = { n: 0, until: now + 60000 };
      buckets.set(k, bucket);
    }
    if (++bucket.n > (authRoute ? 15 : 180))
      throw new Fault(429, "Try again shortly.");
    const body = await readJson(req);
    const result = await api.route(
      req.method ?? "GET",
      p.slice(5),
      body,
      /^Bearer ([A-Za-z0-9_-]{43})$/i.exec(
        req.headers.authorization ?? "",
      )?.[1] ?? "",
    );
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify(result));
  } catch (e) {
    const expected = e instanceof Fault || e instanceof OperatorFault;
    res.writeHead(expected ? e.code : 500, {
      "Content-Type": "application/json",
    });
    res.end(
      JSON.stringify({
        error: expected ? e.message : "Request failed.",
      }),
    );
  }
}).listen(
  Number(process.env.PORT || 4141),
  process.env.BIND_HOST || "127.0.0.1",
);
