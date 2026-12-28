import { PGlite } from "@electric-sql/pglite";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
process.env.LOCAL = "1";
global.localDb = new PGlite(process.env.TEST_DB ? "memory://" : "./.demo-data");
await global.localDb.waitReady;
const handle = (await import("./api/cart.js")).default;
createServer(async (req, res) => {
  let path = req.url.split("?")[0];
  if (path === "/api/cart") {
    let body = "";
    for await (let data of req) body += data;
    req.body = body;
    return handle(req, res);
  }
  try {
    if (path === "/") path = "/index.html";
    if (!/^\/[\w.-]+$/.test(path)) throw Error();
    res.setHeader(
      "content-type",
      {
        js: "text/javascript",
        css: "text/css",
        html: "text/html",
        svg: "image/svg+xml",
      }[path.split(".").pop()] || "text/plain",
    );
    res.end(await readFile("public" + path));
  } catch {
    res.statusCode = 404;
    res.end();
  }
}).listen(process.env.PORT || 3000, "127.0.0.1", () =>
  console.log("Open http://127.0.0.1:" + (process.env.PORT || 3000)),
);
