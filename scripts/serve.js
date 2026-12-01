const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const root = path.resolve(__dirname, "../frontend");
const port = Number(process.env.PORT || 5500);
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".md": "text/plain",
};
function handler(req, res) {
  if (!["GET", "HEAD"].includes(req.method)) {
    res.writeHead(405);
    return res.end();
  }
  let file;
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    file = path.resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
    if (!file.startsWith(root + path.sep)) throw new Error("outside root");
  } catch {
    res.writeHead(400);
    return res.end("Invalid path");
  }
  fs.readFile(file, (error, data) => {
    if (error) {
      res.writeHead(404);
      return res.end("Not found");
    }
    res.writeHead(200, {
      "Content-Type": (types[path.extname(file)] || "application/octet-stream") + "; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    });
    res.end(req.method === "HEAD" ? undefined : data);
  });
}
if (require.main === module) {
  http
    .createServer(handler)
    .listen(port, "127.0.0.1", () =>
      console.log(
        `Campus Rewards: http://127.0.0.1:${port}\nKeep this terminal open. Press Ctrl+C to stop.`,
      ),
    )
    .on("error", (error) => {
      console.error(
        error.code === "EADDRINUSE"
          ? `Port ${port} is busy. Open the existing server, or set PORT to another port.`
          : error.message,
      );
      process.exitCode = 1;
    });
}
module.exports = handler;
