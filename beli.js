import { initializeApp } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js";
import { getAnalytics, isSupported as isAnalyticsSupported } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-analytics.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const LOGIN_URL = "https://login-tunggu-aku.vercel.app/";
const PRIMARY_IG = "chandraeveryone";
const EXTRA_IG_ACCOUNTS = [
  { handle: "candraeveryone", url: "https://www.instagram.com/candraeveryone?dmpr=cnhwYmlkbGZqY3Zz" },
  { handle: "chandraeveyone", url: "https://www.instagram.com/chandraeveyone/" },
];
const ACCOUNT_NUMBER = "901721034690";
const QRIS_IMAGE_PATH = "/qris.jpg";
const QRIS_MERCHANT = "AKIMITSU WRITING - ART";
const QRIS_NMID = "ID1026678806856";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

isAnalyticsSupported()
  .then((supported) => {
    if (supported) getAnalytics(app);
  })
  .catch(() => {});

const OperationType = Object.freeze({
  CREATE: "create",
  UPDATE: "update",
  DELETE: "delete",
  LIST: "list",
  GET: "get",
  WRITE: "write",
});

function handleFirestoreError(error, operationType, path) {
  const errInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error("Firestore Error: ", JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, "test", "connection"));
  } catch (error) {
    if (error instanceof Error && error.message.includes("the client is offline")) {
      console.error("Please check your Firebase configuration.");
    }
  }
}
testConnection();

const DEFAULT_STORE = {
  onlinePrice: 108000,
  printEnabled: false,
  printPrice: 0,
  paymentInstructions: "",
  confirmUrl: `https://www.instagram.com/${PRIMARY_IG}/`,
};

const state = {
  authReady: false,
  user: null,
  isAdmin: false,
  store: { ...DEFAULT_STORE },
  myOrders: [],
  adminOrders: [],
  adminTab: "orders", // "orders" | "settings"
  orderFilter: "all",
  confirmDeleteOrderId: null,
  copyFeedback: "",
  payCopyFeedback: "",
  notice: null,
  busy: false,
};

let copyTimer = null;
let payCopyTimer = null;

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  if (attrs) {
    for (const [key, val] of Object.entries(attrs)) {
      if (val === null || val === undefined || val === false) continue;
      if (key === "class") node.className = String(val);
      else if (key === "text") node.textContent = String(val);
      else if (key.startsWith("on") && typeof val === "function") {
        node.addEventListener(key.slice(2).toLowerCase(), val);
      } else if (val === true) {
        node.setAttribute(key, "");
      } else {
        node.setAttribute(key, String(val));
      }
    }
  }
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) {
      for (const item of child) {
        if (item !== null && item !== undefined && item !== false) {
          node.appendChild(typeof item === "string" ? document.createTextNode(item) : item);
        }
      }
    } else {
      node.appendChild(typeof child === "string" ? document.createTextNode(child) : child);
    }
  }
  return node;
}

function makeSvg(size, viewBox, paths, stroke = false) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("fill", stroke ? "none" : "currentColor");
  if (stroke) {
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
  }
  for (const def of paths) {
    if (typeof def === "string") {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", def);
      svg.appendChild(p);
    } else {
      const node = document.createElementNS(ns, def.tag);
      for (const [k, v] of Object.entries(def.attrs)) node.setAttribute(k, String(v));
      svg.appendChild(node);
    }
  }
  return svg;
}

function iconLock() {
  return makeSvg(
    15,
    "0 0 24 24",
    [
      { tag: "rect", attrs: { x: 4, y: 11, width: 16, height: 10, rx: 2 } },
      { tag: "path", attrs: { d: "M8 11V7a4 4 0 0 1 8 0v4" } },
    ],
    true
  );
}

function iconClose() {
  return makeSvg(
    18,
    "0 0 24 24",
    ["M18 6 6 18", "M6 6l12 12"],
    true
  );
}

function iconExternal() {
  return makeSvg(
    20,
    "0 0 24 24",
    ["M15 3h6v6", "M10 14 21 3", "M21 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5"],
    true
  );
}

function iconCopy() {
  return makeSvg(
    17,
    "0 0 24 24",
    [
      { tag: "rect", attrs: { x: 9, y: 9, width: 12, height: 12, rx: 2 } },
      { tag: "path", attrs: { d: "M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" } },
    ],
    true
  );
}

function createGoogleLogoSvg() {
  return makeSvg(18, "0 0 48 48", [
    { tag: "path", attrs: { fill: "#EA4335", d: "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" } },
    { tag: "path", attrs: { fill: "#4285F4", d: "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" } },
    { tag: "path", attrs: { fill: "#FBBC05", d: "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" } },
    { tag: "path", attrs: { fill: "#34A853", d: "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" } },
  ]);
}

function setNotice(type, text, extra = {}) {
  state.notice = text ? { type, text, ...extra } : null;
}

function formatRupiahCard(amount) {
  const n = Number(amount) > 0 ? Math.round(Number(amount)) : 108000;
  return `Rp ${n.toLocaleString("id-ID")},-`;
}

function formatDate(ts) {
  if (!ts) return "—";
  try {
    const date = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
    return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(date);
  } catch {
    return "—";
  }
}

function safeHttpsUrl(url) {
  if (typeof url !== "string") return "";
  const trimmed = url.trim();
  return /^https:\/\/[^\s]+$/i.test(trimmed) ? trimmed : "";
}

function statusLabel(status) {
  if (status === "approved") return "Disetujui";
  if (status === "rejected") return "Ditolak";
  return "Menunggu";
}

function friendlyAuthError(err) {
  const code = err?.code || "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "Login Google dibatalkan. Silakan coba lagi.";
  }
  if (code === "auth/popup-blocked") {
    return "Popup login diblokir browser. Izinkan popup lalu coba lagi.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Login Google belum diaktifkan di Firebase Console.";
  }
  if (code === "auth/unauthorized-domain") {
    return `Domain "${window.location.hostname}" belum diizinkan di Firebase Console. Buka Authentication → Settings → Authorized domains → Add domain, lalu tambahkan domain tersebut.`;
  }
  if (code === "auth/user-disabled") {
    return "Akun Google ini sedang dinonaktifkan (disabled) di Firebase Authentication. Buka Firebase Console → Authentication → Users, cari email akun Anda, klik ikon tiga titik (⋮), lalu pilih Enable account.";
  }
  return err?.message || "Gagal masuk dengan akun Google.";
}

function friendlyFirestoreMessage(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("permission") || raw.includes("PERMISSION_DENIED") || raw.includes("insufficient")) {
    return "Akses database belum diizinkan. Pastikan aturan Firestore (firestore.rules) sudah diperbarui di Firebase Console.";
  }
  return "Terjadi kendala saat mengakses database.";
}

async function copyInstagramHandle(handle) {
  const text = `@${handle}`;
  try {
    await navigator.clipboard.writeText(text);
    state.copyFeedback = `Username ${text} tersalin!`;
  } catch {
    state.copyFeedback = `Salin manual: ${text}`;
  }
  render();
  if (copyTimer) clearTimeout(copyTimer);
  copyTimer = setTimeout(() => {
    state.copyFeedback = "";
    render();
  }, 2600);
}

async function copyAccountValue(value, label) {
  try {
    await navigator.clipboard.writeText(value);
    state.payCopyFeedback = `${label} ${value} tersalin!`;
  } catch {
    state.payCopyFeedback = `Salin manual ${label}: ${value}`;
  }
  render();
  if (payCopyTimer) clearTimeout(payCopyTimer);
  payCopyTimer = setTimeout(() => {
    state.payCopyFeedback = "";
    render();
  }, 2600);
}

function renderAvatar(user) {
  if (user?.photoURL && /^https:\/\//.test(user.photoURL)) {
    return el("img", {
      class: "session-avatar",
      src: user.photoURL,
      alt: "",
      referrerpolicy: "no-referrer",
    });
  }
  const initial = (user?.displayName || user?.name || user?.email || "?").trim().charAt(0).toUpperCase();
  return el("div", { class: "session-avatar is-fallback", "aria-hidden": "true", text: initial });
}

async function checkIsAdmin(user) {
  try {
    const idToken = await user.getIdToken();
    const res = await fetch("/api/auth/verify-admin", {
      method: "POST",
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (res.ok) {
      const data = await res.json();
      if (data.isAdmin === true) return true;
    }
  } catch {
    // Fallback to Firestore admins/{uid}
  }
  try {
    const adminDoc = await getDoc(doc(db, "admins", user.uid));
    return adminDoc.exists();
  } catch {
    return false;
  }
}

async function loadStoreSettings() {
  try {
    const snap = await getDoc(doc(db, "settings", "store"));
    if (snap.exists()) {
      const data = snap.data();
      state.store = {
        onlinePrice: Number(data.onlinePrice) > 0 ? Number(data.onlinePrice) : 108000,
        printEnabled: Boolean(data.printEnabled),
        printPrice: Number(data.printPrice) > 0 ? Number(data.printPrice) : 0,
        paymentInstructions: String(data.paymentInstructions || ""),
        confirmUrl: safeHttpsUrl(data.confirmUrl || "") || DEFAULT_STORE.confirmUrl,
      };
    } else {
      state.store = { ...DEFAULT_STORE };
    }
  } catch {
    // Keep default Rp 108.000,- display if Firestore settings doc isn't set yet
  }
}

async function loadMyOrders() {
  if (!state.user) {
    state.myOrders = [];
    return;
  }
  const path = "orders";
  try {
    const q = query(collection(db, path), where("uid", "==", state.user.uid), limit(50));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => {
      const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    state.myOrders = list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function loadAdminOrders() {
  const path = "orders";
  try {
    const snap = await getDocs(query(collection(db, path), limit(200)));
    const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    list.sort((a, b) => {
      const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return tb - ta;
    });
    state.adminOrders = list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function syncAuthData() {
  await loadStoreSettings();
  if (!state.user) {
    state.isAdmin = false;
    state.myOrders = [];
    state.adminOrders = [];
    return;
  }
  state.isAdmin = await checkIsAdmin(state.user);
  if (state.isAdmin) await loadAdminOrders();
  else await loadMyOrders();
}

async function handleGoogleSignIn(event) {
  if (state.busy) return;
  const btn = event?.currentTarget;
  const labelNode = btn?.querySelector("span");
  state.busy = true;
  if (btn) btn.disabled = true;
  if (labelNode) labelNode.textContent = "Menghubungkan...";
  setNotice(null);
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    console.error("Google Sign-In error:", err);
    setNotice("err", friendlyAuthError(err), {
      unauthorizedDomain: err?.code === "auth/unauthorized-domain" ? window.location.hostname : "",
      userDisabled: err?.code === "auth/user-disabled",
    });
  } finally {
    state.busy = false;
    render();
  }
}

async function handleSignOut() {
  state.busy = true;
  render();
  try {
    await signOut(auth);
    state.isAdmin = false;
    state.myOrders = [];
    state.adminOrders = [];
    setNotice("info", "Anda telah keluar dari akun Google.");
  } catch (err) {
    setNotice("err", err?.message || "Gagal keluar.");
  } finally {
    state.busy = false;
    render();
  }
}

async function handleSubmitOrder(event) {
  event.preventDefault();
  if (!state.user) return;
  const form = event.currentTarget;
  const name = (form.elements.name?.value || state.user.displayName || "").trim().slice(0, 80);
  const paymentMethod = (form.elements.paymentMethod?.value || "Instagram DM").trim().slice(0, 60);
  const note = (form.elements.note?.value || "").trim().slice(0, 400);

  if (name.length < 2) {
    setNotice("err", "Mohon isi nama lengkap (minimal 2 karakter).");
    render();
    return;
  }

  state.busy = true;
  setNotice(null);
  render();
  try {
    await addDoc(collection(db, "orders"), {
      uid: state.user.uid,
      name,
      email: String(state.user.email || "").trim().toLowerCase().slice(0, 160),
      photoURL: String(state.user.photoURL || "").slice(0, 500),
      packageId: "online",
      packageName: "Edisi lengkap (hlm. 1–231)",
      price: Number(state.store.onlinePrice) || 108000,
      paymentMethod,
      note,
      status: "pending",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await loadMyOrders();
    form.reset();
    setNotice("ok", "Konfirmasi pembelian berhasil dikirim! Mohon tunggu persetujuan penulis.");
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

async function handleApproveOrder(order) {
  state.busy = true;
  setNotice(null);
  render();
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, "orders", order.id), {
      status: "approved",
      updatedAt: serverTimestamp(),
    });
    if (order.uid) {
      batch.set(
        doc(db, "readers", order.uid),
        {
          uid: order.uid,
          name: String(order.name || "Pembaca").slice(0, 80),
          email: String(order.email || "").slice(0, 160),
          photoURL: String(order.photoURL || "").slice(0, 500),
          note: String(order.note || `Pembelian: ${order.packageName || "Edisi lengkap"}`).slice(0, 300),
          status: "approved",
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
    await loadAdminOrders();
    setNotice("ok", "Pembelian disetujui dan akses baca akun tersebut telah diaktifkan.");
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

async function handleRejectOrder(orderId) {
  state.busy = true;
  setNotice(null);
  render();
  try {
    await updateDoc(doc(db, "orders", orderId), {
      status: "rejected",
      updatedAt: serverTimestamp(),
    });
    await loadAdminOrders();
    setNotice("ok", "Status pesanan diubah menjadi ditolak.");
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

async function handleDeleteOrder(orderId) {
  state.busy = true;
  setNotice(null);
  render();
  try {
    await deleteDoc(doc(db, "orders", orderId));
    state.confirmDeleteOrderId = null;
    await loadAdminOrders();
    setNotice("ok", "Data pesanan telah dihapus.");
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

async function handleSaveSettings(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const onlinePrice = Math.max(0, Math.round(Number(form.elements.onlinePrice.value) || 108000));
  const paymentInstructions = String(form.elements.paymentInstructions.value || "").trim().slice(0, 1000);
  const rawUrl = String(form.elements.confirmUrl.value || "").trim();

  if (rawUrl && !safeHttpsUrl(rawUrl)) {
    setNotice("err", "Tautan pembayaran/konfirmasi harus diawali dengan https://");
    render();
    return;
  }

  state.busy = true;
  setNotice(null);
  render();
  try {
    await setDoc(doc(db, "settings", "store"), {
      onlinePrice,
      printEnabled: false,
      printPrice: 0,
      paymentInstructions,
      confirmUrl: rawUrl,
      updatedAt: serverTimestamp(),
    });
    await loadStoreSettings();
    setNotice("ok", "Pengaturan harga dan pembayaran berhasil disimpan.");
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

function renderNotice() {
  if (!state.notice) return null;
  const domain = state.notice.unauthorizedDomain;
  const userDisabled = Boolean(state.notice.userDisabled);
  return el(
    "div",
    {
      class: `notice is-${state.notice.type}`,
      role: state.notice.type === "err" ? "alert" : "status",
    },
    el("div", { text: state.notice.text }),
    domain
      ? el(
          "div",
          { class: "actions", style: "margin-top:.65rem" },
          el("button", {
            type: "button",
            class: "btn-mini",
            text: "Salin Domain",
            onClick: async (e) => {
              const btn = e.currentTarget;
              try {
                await navigator.clipboard.writeText(domain);
                btn.textContent = "Domain Tersalin!";
              } catch {
                btn.textContent = domain;
              }
            },
          }),
          el("a", {
            class: "btn-mini",
            href: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/settings`,
            target: "_blank",
            rel: "noopener noreferrer",
            text: "Buka Pengaturan Firebase →",
          })
        )
      : null,
    userDisabled
      ? el(
          "div",
          { class: "actions", style: "margin-top:.65rem" },
          el("a", {
            class: "btn-mini",
            href: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`,
            target: "_blank",
            rel: "noopener noreferrer",
            text: "Buka Daftar Users Firebase →",
          })
        )
      : null
  );
}

function renderBuyCard() {
  const igUrl = safeHttpsUrl(state.store.confirmUrl) || `https://www.instagram.com/${PRIMARY_IG}/`;
  const priceText = formatRupiahCard(state.store.onlinePrice);

  return el(
    "section",
    { class: "buy-card", "aria-label": "Pembelian Edisi Lengkap" },
    el(
      "div",
      { class: "buy-cover-col" },
      el("img", {
        class: "buy-cover",
        src: "/cover-front.jpg",
        width: "832",
        height: "1214",
        alt: "Sampul novel Tunggu Aku di Periode Selanjutnya",
      })
    ),
    el(
      "div",
      { class: "buy-body" },
      el(
        "a",
        { class: "buy-close", href: "/", "aria-label": "Kembali ke beranda" },
        iconClose()
      ),
      el("p", { class: "buy-eyebrow" }, iconLock(), el("span", { text: "Edisi lengkap" })),
      el("h1", { class: "buy-title", text: "Lanjutkan kisah sampai halaman terakhir" }),
      el(
        "p",
        { class: "buy-desc" },
        "Untuk membaca kelanjutan novel ",
        el("strong", { text: "Tunggu Aku di Periode Selanjutnya" }),
        " dari ",
        el("strong", { text: "Bab 5 — Lena" }),
        " sampai halaman 231, silakan beli edisi lengkapnya lalu masuk dengan akun Google Anda."
      ),
      el(
        "div",
        { class: "buy-price-row" },
        el(
          "div",
          { class: "buy-edition" },
          el("strong", { text: "Edisi lengkap (hlm. 1–231)" }),
          el("em", { text: "Akimitsu (Chandra Purna Irawan)" })
        ),
        el("div", { class: "buy-price", text: priceText })
      ),
      el(
        "a",
        {
          class: "buy-cta-primary",
          href: igUrl,
          target: "_blank",
          rel: "noopener noreferrer",
        },
        el(
          "span",
          { class: "buy-cta-label" },
          el("span", { text: "Beli lewat Instagram" }),
          el("strong", { text: `@${PRIMARY_IG}` })
        ),
        iconExternal()
      ),
      el(
        "button",
        {
          type: "button",
          class: "buy-cta-copy",
          onClick: () => copyInstagramHandle(PRIMARY_IG),
        },
        iconCopy(),
        el("span", { text: "Salin username Instagram" })
      ),
      el(
        "div",
        { class: "buy-alt-ig" },
        el("span", { text: "Instagram lain:" }),
        ...EXTRA_IG_ACCOUNTS.map((acct) =>
          el(
            "span",
            { class: "buy-alt-ig-item" },
            el("a", {
              href: acct.url,
              target: "_blank",
              rel: "noopener noreferrer",
              text: `@${acct.handle}`,
            }),
            el("button", {
              type: "button",
              class: "btn-mini",
              text: "Salin",
              onClick: () => copyInstagramHandle(acct.handle),
            })
          )
        )
      ),
      el("div", { class: "buy-copy-feedback", role: "status", text: state.copyFeedback })
    )
  );
}

function renderPaymentPanel() {
  const priceNumber = Number(state.store.onlinePrice) > 0 ? Math.round(Number(state.store.onlinePrice)) : 108000;
  const priceText = formatRupiahCard(priceNumber);

  return el(
    "section",
    { class: "pay-panel", id: "pembayaran", "aria-label": "Pembayaran QRIS dan Rekening" },
    el(
      "div",
      { class: "pay-panel-head" },
      el("h2", { text: "Pembayaran via QRIS & Rekening" }),
      el("p", {
        text: "Silakan bayar sesuai nominal menggunakan QRIS di bawah ini atau ke nomor rekening resmi penulis.",
      })
    ),
    el(
      "div",
      { class: "pay-grid" },
      el(
        "div",
        { class: "qris-col" },
        el(
          "a",
          {
            class: "qris-frame",
            href: QRIS_IMAGE_PATH,
            target: "_blank",
            rel: "noopener noreferrer",
            "aria-label": `Perbesar QRIS ${QRIS_MERCHANT}`,
          },
          el("img", {
            class: "qris-img",
            src: QRIS_IMAGE_PATH,
            alt: `QRIS ${QRIS_MERCHANT} NMID ${QRIS_NMID}`,
          })
        ),
        el(
          "div",
          { class: "qris-meta" },
          el("strong", { text: QRIS_MERCHANT }),
          el("span", { text: `NMID: ${QRIS_NMID}` })
        ),
        el(
          "a",
          {
            class: "btn-mini",
            href: QRIS_IMAGE_PATH,
            target: "_blank",
            rel: "noopener noreferrer",
          },
          iconExternal(),
          el("span", { text: "Perbesar / Unduh QRIS" })
        )
      ),
      el(
        "div",
        { class: "pay-details" },
        el(
          "div",
          { class: "acct-card" },
          el("span", { class: "acct-label", text: "Nominal Pembayaran" }),
          el(
            "div",
            { class: "acct-row" },
            el("span", { class: "acct-price", text: priceText }),
            el(
              "button",
              {
                type: "button",
                class: "btn-mini",
                onClick: () => copyAccountValue(String(priceNumber), "Nominal"),
              },
              iconCopy(),
              el("span", { text: "Salin Nominal" })
            )
          )
        ),
        el(
          "div",
          { class: "acct-card" },
          el("span", { class: "acct-label", text: "Nomor Rekening" }),
          el(
            "div",
            { class: "acct-row" },
            el("span", { class: "acct-num", text: ACCOUNT_NUMBER }),
            el(
              "button",
              {
                type: "button",
                class: "btn-mini",
                onClick: () => copyAccountValue(ACCOUNT_NUMBER, "Nomor rekening"),
              },
              iconCopy(),
              el("span", { text: "Salin Nomor" })
            )
          )
        ),
        el("div", { class: "pay-copy-feedback", role: "status", text: state.payCopyFeedback }),
        el(
          "ol",
          { class: "pay-steps" },
          el(
            "li",
            null,
            "Scan QRIS ",
            el("strong", { text: QRIS_MERCHANT }),
            " dari aplikasi bank/e-wallet berlogo QRIS, atau transfer ke nomor rekening ",
            el("strong", { text: ACCOUNT_NUMBER }),
            "."
          ),
          el(
            "li",
            null,
            "Simpan bukti transfer, lalu kirim melalui DM Instagram ",
            el("strong", { text: `@${PRIMARY_IG}` }),
            " / ",
            el("strong", { text: "@candraeveryone" }),
            "."
          ),
          el(
            "li",
            null,
            "Setelah bukti pembayaran dikirim, tekan tombol ",
            el("strong", { text: "Menuju Halaman Baca" }),
            " di bawah untuk membuka halaman pembaca novel."
          )
        )
      )
    )
  );
}

function renderSessionBar(badgeText, badgeClass) {
  return el(
    "div",
    { class: "session-bar" },
    el(
      "div",
      { class: "session-identity" },
      renderAvatar(state.user),
      el(
        "div",
        { class: "session-who" },
        el("strong", { text: state.user?.displayName || "Pembaca" }),
        el("span", { text: state.user?.email || "" })
      )
    ),
    el(
      "div",
      { class: "session-controls" },
      badgeText ? el("span", { class: `status-badge ${badgeClass}`, text: badgeText }) : null,
      el("button", {
        type: "button",
        class: "btn-mini",
        disabled: state.busy,
        text: "Keluar",
        onClick: handleSignOut,
      })
    )
  );
}

function renderAuthSection() {
  if (!state.user) {
    return el(
      "section",
      { class: "auth-panel" },
      el("h2", { text: "Menuju Halaman Baca" }),
      el("p", {
        class: "auth-sub",
        text: "Setelah menghubungi Instagram untuk membeli atau melakukan pembayaran, tekan tombol di bawah untuk langsung menuju halaman baca novel.",
      }),
      el(
        "div",
        { class: "actions" },
        el(
          "a",
          {
            class: "btn-solid",
            href: LOGIN_URL,
            target: "_blank",
            rel: "noopener noreferrer",
            text: "Menuju Halaman Baca →",
          }
        ),
        el("a", {
          class: "btn-ghost",
          href: "/",
          text: "Kembali ke Beranda",
        })
      )
    );
  }

  if (state.isAdmin) {
    return renderAdminPanel();
  }

  return renderBuyerPanel();
}

function renderBuyerPanel() {
  const hasApproved = state.myOrders.some((o) => o.status === "approved");
  return el(
    "section",
    { class: "auth-panel" },
    renderSessionBar(hasApproved ? "Akses Aktif" : "Akun Pembeli", hasApproved ? "is-approved" : "is-pending"),
    renderNotice(),
    state.store.paymentInstructions
      ? el("div", { class: "pay-info" }, el("strong", { text: "Instruksi pembayaran" }), state.store.paymentInstructions)
      : null,
    hasApproved
      ? el(
          "div",
          { class: "notice is-ok" },
          "Pembelian Anda telah disetujui. ",
          el("a", {
            href: LOGIN_URL,
            target: "_blank",
            rel: "noopener noreferrer",
            text: "Masuk untuk membaca novel →",
          })
        )
      : null,
    el(
      "form",
      { onSubmit: handleSubmitOrder },
      el("h2", { text: "Konfirmasi pembelian Anda" }),
      el("p", {
        class: "auth-sub",
        text: `Kirim konfirmasi untuk Edisi lengkap (${formatRupiahCard(state.store.onlinePrice)}) agar akses akun Google ini segera diaktifkan oleh penulis.`,
      }),
      el(
        "div",
        { class: "field-grid" },
        el(
          "label",
          { class: "field" },
          el("span", { text: "Nama lengkap" }),
          el("input", {
            type: "text",
            name: "name",
            required: true,
            maxlength: "80",
            value: state.user?.displayName || "",
            placeholder: "Nama Anda",
          })
        ),
        el(
          "label",
          { class: "field" },
          el("span", { text: "Pembayaran lewat" }),
          el(
            "select",
            { name: "paymentMethod" },
            el("option", { value: "QRIS", text: "QRIS (AKIMITSU WRITING - ART)" }),
            el("option", { value: "Transfer Rekening", text: `Transfer Rekening (${ACCOUNT_NUMBER})` }),
            el("option", { value: "Instagram DM", text: "DM Instagram" })
          )
        )
      ),
      el(
        "label",
        { class: "field" },
        el("span", { text: "Username Instagram / catatan bukti bayar (opsional)" }),
        el("textarea", {
          name: "note",
          rows: "2",
          maxlength: "400",
          placeholder: "Contoh: sudah DM dari @username, transfer a.n. ...",
        })
      ),
      el(
        "div",
        { class: "actions" },
        el("button", {
          type: "submit",
          class: "btn-solid",
          disabled: state.busy,
          text: state.busy ? "Mengirim..." : "Kirim Konfirmasi Pembelian",
        }),
        el("a", {
          class: "btn-ghost",
          href: LOGIN_URL,
          target: "_blank",
          rel: "noopener noreferrer",
          text: "Masuk untuk Membaca",
        })
      )
    ),
    el(
      "div",
      { class: "section-divider" },
      el("h2", { text: "Status pesanan Anda" }),
      state.myOrders.length === 0
        ? el("p", { class: "empty", text: "Belum ada konfirmasi pembelian dari akun Google ini." })
        : el(
            "div",
            { class: "order-list" },
            state.myOrders.map((o) =>
              el(
                "article",
                { class: "order-card" },
                el(
                  "div",
                  { class: "order-top" },
                  el(
                    "div",
                    null,
                    el("strong", { text: `${o.packageName || "Edisi lengkap"} — ${formatRupiahCard(o.price)}` }),
                    el("div", { class: "order-meta", text: `${o.paymentMethod || "—"} • ${formatDate(o.createdAt)}` })
                  ),
                  el("span", { class: `status-badge is-${o.status || "pending"}`, text: statusLabel(o.status) })
                ),
                o.note ? el("p", { class: "order-note", text: `“${o.note}”` }) : null,
                o.status === "approved"
                  ? el(
                      "div",
                      { class: "actions" },
                      el("a", {
                        class: "btn-solid",
                        href: LOGIN_URL,
                        target: "_blank",
                        rel: "noopener noreferrer",
                        text: "Masuk untuk Membaca",
                      })
                    )
                  : null
              )
            )
          )
    )
  );
}

function renderAdminOrdersPanel() {
  const counts = {
    all: state.adminOrders.length,
    pending: state.adminOrders.filter((o) => o.status === "pending").length,
    approved: state.adminOrders.filter((o) => o.status === "approved").length,
    rejected: state.adminOrders.filter((o) => o.status === "rejected").length,
  };
  const filtered =
    state.orderFilter === "all"
      ? state.adminOrders
      : state.adminOrders.filter((o) => o.status === state.orderFilter);

  return el(
    "div",
    null,
    el(
      "div",
      { class: "filter-row" },
      [
        ["all", `Semua (${counts.all})`],
        ["pending", `Menunggu (${counts.pending})`],
        ["approved", `Disetujui (${counts.approved})`],
        ["rejected", `Ditolak (${counts.rejected})`],
      ].map(([key, label]) =>
        el("button", {
          type: "button",
          class: `filter-chip${state.orderFilter === key ? " is-active" : ""}`,
          text: label,
          onClick: () => {
            state.orderFilter = key;
            render();
          },
        })
      ),
      el("button", {
        type: "button",
        class: "btn-mini",
        disabled: state.busy,
        text: "Muat Ulang",
        onClick: async () => {
          state.busy = true;
          render();
          try {
            await loadAdminOrders();
          } catch (err) {
            setNotice("err", friendlyFirestoreMessage(err));
          } finally {
            state.busy = false;
            render();
          }
        },
      })
    ),
    filtered.length === 0
      ? el("p", { class: "empty", text: "Belum ada pesanan pada kategori ini." })
      : el(
          "div",
          { class: "order-list" },
          filtered.map((o) => {
            const confirming = state.confirmDeleteOrderId === o.id;
            return el(
              "article",
              { class: "order-card" },
              el(
                "div",
                { class: "order-top" },
                el(
                  "div",
                  { class: "session-identity" },
                  renderAvatar(o),
                  el(
                    "div",
                    null,
                    el("strong", { text: o.name || "Pembeli" }),
                    el("div", { class: "order-meta", text: o.email || "" }),
                    el("div", {
                      class: "order-meta",
                      text: `${o.packageName || "Edisi lengkap"} • ${formatRupiahCard(o.price)} • ${formatDate(o.createdAt)}`,
                    })
                  )
                ),
                el("span", { class: `status-badge is-${o.status || "pending"}`, text: statusLabel(o.status) })
              ),
              o.note ? el("p", { class: "order-note", text: `“${o.note}”` }) : null,
              el(
                "div",
                { class: "actions" },
                o.status !== "approved"
                  ? el("button", {
                      type: "button",
                      class: "btn-approve",
                      disabled: state.busy,
                      text: "Setujui & Buka Akses",
                      onClick: () => handleApproveOrder(o),
                    })
                  : null,
                o.status !== "rejected"
                  ? el("button", {
                      type: "button",
                      class: "btn-mini",
                      disabled: state.busy,
                      text: "Tolak",
                      onClick: () => handleRejectOrder(o.id),
                    })
                  : null,
                confirming
                  ? el(
                      "span",
                      { class: "confirm-inline" },
                      el("button", {
                        type: "button",
                        class: "btn-danger",
                        disabled: state.busy,
                        text: "Yakin Hapus",
                        onClick: () => handleDeleteOrder(o.id),
                      }),
                      el("button", {
                        type: "button",
                        class: "btn-mini",
                        text: "Batal",
                        onClick: () => {
                          state.confirmDeleteOrderId = null;
                          render();
                        },
                      })
                    )
                  : el("button", {
                      type: "button",
                      class: "btn-mini btn-delete-link",
                      disabled: state.busy,
                      text: "Hapus",
                      onClick: () => {
                        state.confirmDeleteOrderId = o.id;
                        render();
                      },
                    })
              )
            );
          })
        )
  );
}

function renderAdminSettingsPanel() {
  return el(
    "form",
    { onSubmit: handleSaveSettings },
    el(
      "label",
      { class: "field" },
      el("span", { text: "Harga Edisi Lengkap (Rp)" }),
      el("input", {
        type: "number",
        name: "onlinePrice",
        min: "1000",
        step: "1000",
        value: String(state.store.onlinePrice || 108000),
      })
    ),
    el(
      "label",
      { class: "field" },
      el("span", { text: "Tautan tujuan tombol Beli (Instagram / checkout, wajib https://)" }),
      el("input", {
        type: "url",
        name: "confirmUrl",
        maxlength: "300",
        value: state.store.confirmUrl || DEFAULT_STORE.confirmUrl,
        placeholder: `https://www.instagram.com/${PRIMARY_IG}/`,
      })
    ),
    el(
      "label",
      { class: "field" },
      el("span", { text: "Instruksi pembayaran tambahan (opsional)" }),
      el("textarea", {
        name: "paymentInstructions",
        rows: "3",
        maxlength: "1000",
        placeholder: "Tulis detail pembayaran resmi Anda jika ingin ditampilkan kepada pembeli yang sudah login...",
        text: state.store.paymentInstructions || "",
      })
    ),
    el(
      "div",
      { class: "actions" },
      el("button", {
        type: "submit",
        class: "btn-solid",
        disabled: state.busy,
        text: state.busy ? "Menyimpan..." : "Simpan Pengaturan",
      })
    )
  );
}

function renderAdminPanel() {
  const pendingCount = state.adminOrders.filter((o) => o.status === "pending").length;
  return el(
    "section",
    { class: "auth-panel" },
    renderSessionBar("Penulis / Admin", "is-approved"),
    el(
      "div",
      { class: "tabs", role: "tablist" },
      el("button", {
        type: "button",
        role: "tab",
        "aria-selected": String(state.adminTab === "orders"),
        class: `tab-btn${state.adminTab === "orders" ? " is-active" : ""}`,
        text: `Pesanan Masuk (${pendingCount})`,
        onClick: () => {
          state.adminTab = "orders";
          render();
        },
      }),
      el("button", {
        type: "button",
        role: "tab",
        "aria-selected": String(state.adminTab === "settings"),
        class: `tab-btn${state.adminTab === "settings" ? " is-active" : ""}`,
        text: "Harga & Instagram",
        onClick: () => {
          state.adminTab = "settings";
          render();
        },
      })
    ),
    renderNotice(),
    state.adminTab === "orders" ? renderAdminOrdersPanel() : renderAdminSettingsPanel()
  );
}

function render() {
  const mount = document.getElementById("storeApp");
  if (!mount) return;
  mount.textContent = "";
  mount.appendChild(renderBuyCard());
  mount.appendChild(renderPaymentPanel());
  mount.appendChild(renderAuthSection());
}

onAuthStateChanged(auth, async (user) => {
  state.user = user;
  state.authReady = true;
  try {
    await syncAuthData();
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  }
  render();
});

loadStoreSettings().then(render);
render();
