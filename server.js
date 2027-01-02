import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { firebaseConfig } from "./firebase-config.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = "0.0.0.0";
const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || "candra924848@gmail.com").trim().toLowerCase();

const indexHtmlPath = path.join(__dirname, "index.html");
const beliHtmlPath = path.join(__dirname, "beli.html");
const beliJsPath = path.join(__dirname, "beli.js");
const adminHtmlPath = path.join(__dirname, "admin.html");
const adminJsPath = path.join(__dirname, "admin.js");
const iklanHtmlPath = path.join(__dirname, "iklan.html");
const introJsPath = path.join(__dirname, "intro.js");
const readerJsPath = path.join(__dirname, "reader.js");
const firebaseConfigJsPath = path.join(__dirname, "firebase-config.js");
const SLIDE_ASSETS = {
  "Main_1x_8a1778f9.png": path.join(__dirname, "public", "assets", "aistudio", "Main_1x_8a1778f9.png"),
  "Slide2_1x_15c77fd5.png": path.join(__dirname, "public", "assets", "aistudio", "Slide2_1x_15c77fd5.png"),
  "Slide3_1x_c9aafcab.png": path.join(__dirname, "public", "assets", "aistudio", "Slide3_1x_c9aafcab.png"),
};

let cachedFrontCover = null;
function getFrontCoverBuffer() {
  if (cachedFrontCover) return cachedFrontCover;
  try {
    const html = fs.readFileSync(indexHtmlPath, "utf8");
    const match = html.match(/<img[^>]+src="data:(image\/jpeg);base64,([^"]+)"/);
    if (match && match[2]) {
      cachedFrontCover = Buffer.from(match[2], "base64");
      return cachedFrontCover;
    }
  } catch {
    return null;
  }
  return null;
}

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

// Verifies a Firebase Google ID token via Google Identity Toolkit without exposing ADMIN_EMAIL to clients
app.post("/api/auth/verify-admin", async (req, res) => {
  const authHeader = req.headers.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return res.status(401).json({ isAdmin: false, error: "Token autentikasi tidak ditemukan." });
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) {
    return res.status(401).json({ isAdmin: false, error: "Token autentikasi tidak valid." });
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
      }
    );
    if (!verifyRes.ok) {
      return res.status(401).json({ isAdmin: false, error: "Sesi Google tidak valid atau telah berakhir." });
    }
    const payload = await verifyRes.json();
    const user = Array.isArray(payload.users) ? payload.users[0] : null;
    if (!user || typeof user.email !== "string") {
      return res.status(401).json({ isAdmin: false });
    }
    const isAdmin =
      Boolean(user.emailVerified) && user.email.trim().toLowerCase() === ADMIN_EMAIL;
    return res.json({ isAdmin });
  } catch {
    return res.status(502).json({ isAdmin: false, error: "Gagal memverifikasi sesi Google." });
  }
});

// Serves the front cover JPEG extracted from index.html without duplicating base64 payloads
app.get("/cover-front.jpg", (_req, res) => {
  const buf = getFrontCoverBuffer();
  if (!buf) {
    return res.status(404).end();
  }
  res.setHeader("Content-Type", "image/jpeg");
  res.setHeader("Cache-Control", "public, max-age=86400");
  return res.send(buf);
});

// Explicit static file allowlist
app.get("/beli", (_req, res) => {
  res.sendFile(beliHtmlPath);
});

app.get("/beli.html", (_req, res) => {
  res.sendFile(beliHtmlPath);
});

app.get("/beli.js", (_req, res) => {
  res.type("application/javascript; charset=utf-8").sendFile(beliJsPath);
});

app.get("/admin", (_req, res) => {
  res.sendFile(adminHtmlPath);
});

app.get("/admin.html", (_req, res) => {
  res.sendFile(adminHtmlPath);
});

app.get("/admin.js", (_req, res) => {
  res.type("application/javascript; charset=utf-8").sendFile(adminJsPath);
});

app.get("/reader.js", (_req, res) => {
  res.type("application/javascript; charset=utf-8").sendFile(readerJsPath);
});

app.get("/firebase-config.js", (_req, res) => {
  res.type("application/javascript; charset=utf-8").sendFile(firebaseConfigJsPath);
});

app.get("/iklan", (_req, res) => {
  res.sendFile(iklanHtmlPath);
});

app.get("/iklan.html", (_req, res) => {
  res.sendFile(iklanHtmlPath);
});

app.get("/intro.js", (_req, res) => {
  res.type("application/javascript; charset=utf-8").sendFile(introJsPath);
});

app.get("/assets/aistudio/:file", (req, res) => {
  const fileName = String(req.params.file || "");
  const target = Object.prototype.hasOwnProperty.call(SLIDE_ASSETS, fileName)
    ? SLIDE_ASSETS[fileName]
    : null;
  if (!target || !fs.existsSync(target)) {
    return res.status(404).end();
  }
  res.setHeader("Cache-Control", "public, max-age=86400");
  return res.sendFile(target);
});

app.get("/robots.txt", (req, res) => {
  const origin = getRequestOrigin(req);
  res
    .type("text/plain; charset=utf-8")
    .send(
      [
        "User-agent: *",
        "Allow: /",
        "Disallow: /admin",
        "Disallow: /api/",
        `Sitemap: ${origin}/sitemap.xml`,
      ].join("\n")
    );
});

app.get("/sitemap.xml", (req, res) => {
  const origin = getRequestOrigin(req);
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${origin}/</loc>
    <changefreq>weekly</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>${origin}/beli</loc>
    <changefreq>weekly</changefreq>
    <priority>0.9</priority>
  </url>
  <url>
    <loc>${origin}/iklan</loc>
    <changefreq>monthly</changefreq>
    <priority>0.8</priority>
  </url>
</urlset>`;
  res.type("application/xml; charset=utf-8").send(xml);
});

function getRequestOrigin(req) {
  const envUrl = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
  if (/^https?:\/\/[^\s]+$/i.test(envUrl)) return envUrl;
  const proto = String(req.headers["x-forwarded-proto"] || req.protocol || "https")
    .split(",")[0]
    .trim();
  const host = String(req.headers["x-forwarded-host"] || req.get("host") || "localhost:3000")
    .split(",")[0]
    .trim()
    .replace(/[<>"'\s]/g, "");
  return `${proto === "http" ? "http" : "https"}://${host}`;
}

app.get("/", (_req, res) => {
  res.sendFile(indexHtmlPath);
});

app.get("/index.html", (_req, res) => {
  res.sendFile(indexHtmlPath);
});

app.use((req, res) => {
  if (req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "Endpoint tidak ditemukan." });
  }
  if (req.method === "GET" || req.method === "HEAD") {
    return res.sendFile(indexHtmlPath);
  }
  return res.status(405).json({ error: "Method tidak diizinkan." });
});

app.listen(PORT, HOST, () => {
  console.log(`Server listening on http://${HOST}:${PORT}`);
});
