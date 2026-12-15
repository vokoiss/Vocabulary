import type { IncomingMessage, ServerResponse } from "node:http";
import react from "@vitejs/plugin-react";
import { defineConfig, type ViteDevServer } from "vite";

function progressApi() {
  return {
    name: "progress-api",
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: (error?: unknown) => void) => {
        const path = req.url?.split("?")[0];
        if (path !== "/api/progress") {
          next();
          return;
        }
        void serveProgress(server, req, res).catch(() => {
          if (res.headersSent) return;
          res.statusCode = 500;
          res.setHeader("content-type", "application/json");
          res.end(JSON.stringify({ error: "progress api failed" }));
        });
      });
    },
  };
}

async function serveProgress(server: ViteDevServer, req: IncomingMessage, res: ServerResponse) {
  const mod = (await server.ssrLoadModule("/api/progress.ts")) as {
    GET?: (request: Request) => Promise<Response>;
    PUT?: (request: Request) => Promise<Response>;
  };
  const request = await toWebRequest(req);
  const handler = req.method === "PUT" ? mod.PUT : req.method === "GET" ? mod.GET : undefined;
  if (!handler) {
    res.statusCode = 405;
    res.end();
    return;
  }
  const response = await handler(request);
  res.statusCode = response.status;
  const type = response.headers.get("content-type");
  if (type) res.setHeader("content-type", type);
  const cache = response.headers.get("cache-control");
  if (cache) res.setHeader("cache-control", cache);
  res.end(Buffer.from(await response.arrayBuffer()));
}

async function toWebRequest(req: IncomingMessage): Promise<Request> {
  const host = req.headers.host ?? "127.0.0.1:5173";
  const url = new URL(req.url ?? "/", `http://${host}`);
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(", "));
  }
  const method = req.method ?? "GET";
  if (method === "GET" || method === "HEAD") return new Request(url, { method, headers });
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  return new Request(url, { method, headers, body: new Uint8Array(Buffer.concat(chunks)) });
}

export default defineConfig({
  plugins: [react(), progressApi()],
  server: {
    host: "127.0.0.1",
    port: 5173,
    strictPort: true,
  },
});
