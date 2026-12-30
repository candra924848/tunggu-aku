import express from "express";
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
const readerJsPath = path.join(__dirname, "reader.js");
const firebaseConfigJsPath = path.join(__dirname, "firebase-config.js");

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

// Explicit static file allowlist
app.get("/reader.js", (_req, res) => {
  res.type("application/javascript; charset=utf-8").sendFile(readerJsPath);
});

app.get("/firebase-config.js", (_req, res) => {
  res.type("application/javascript; charset=utf-8").sendFile(firebaseConfigJsPath);
});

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
