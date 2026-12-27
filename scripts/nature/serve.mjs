/** Hands three.js, bake.html and the downloaded models to the browser. */
import http from "node:http";
import { fileURLToPath } from "node:url";
import { readFile } from "node:fs/promises";
const HERE = fileURLToPath(new URL(".", import.meta.url)),
  T = fileURLToPath(new URL("../../node_modules/three/", import.meta.url)),
  P = process.cwd().replace(/\\/g, "/") + "/";
export const serve = (port) =>
  new Promise((r) => {
    const s = http
      .createServer(async (q, a) => {
        const u = decodeURIComponent(q.url.split("?")[0]);
        try {
          const f = u.startsWith("/three/") ? T + u.slice(7) : (u === "/bake.html" ? HERE : P) + u.slice(1);
          const b = await readFile(f);
          a.setHeader(
            "content-type",
            /\.m?js$/.test(u)
              ? "text/javascript"
              : /html$/.test(u)
                ? "text/html"
                : /jpg$/.test(u)
                  ? "image/jpeg"
                  : "application/octet-stream",
          );
          a.end(b);
        } catch {
          a.statusCode = 404;
          a.end();
        }
      })
      .listen(port, "127.0.0.1", () => r(s));
  });
