import { initializeApp } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const LOGIN_URL = "https://login-tunggu-aku.vercel.app/";
const PRIMARY_IG = "chandraeveryone";
const DEFAULT_STORE = {
  onlinePrice: 30000,
  printEnabled: true,
  printPrice: 108000,
  paymentInstructions: "",
  confirmUrl: `https://www.instagram.com/${PRIMARY_IG}/`,
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const state = {
  authReady: false,
  user: null,
  isAdmin: false,
  tab: "orders", // "orders" | "readers" | "settings"
  readers: [],
  orders: [],
  store: { ...DEFAULT_STORE },
  readerFilter: "all",
  readerSearch: "",
  orderFilter: "all",
  orderSearch: "",
  confirmDeleteReaderId: null,
  confirmDeleteOrderId: null,
  notice: null,
  busy: false,
};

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

function makeSvg(size, viewBox, paths) {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", viewBox);
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("aria-hidden", "true");
  for (const def of paths) {
    const node = document.createElementNS(ns, def.tag);
    for (const [k, v] of Object.entries(def.attrs)) node.setAttribute(k, String(v));
    svg.appendChild(node);
  }
  return svg;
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

function formatRupiah(amount, fallback = 30000) {
  const n = Number(amount) > 0 ? Math.round(Number(amount)) : fallback;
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

function statusLabel(status, forReader = false) {
  if (status === "approved") return forReader ? "Akses Full" : "Disetujui";
  if (status === "rejected") return forReader ? "Dicabut / Ditolak" : "Ditolak";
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
    return `Domain "${window.location.hostname}" belum diizinkan di Firebase Console. Buka Authentication → Settings → Authorized domains → Add domain.`;
  }
  if (code === "auth/user-disabled") {
    return "Akun Google admin ini sedang dinonaktifkan (disabled) di Firebase Authentication. Buka Firebase Console → Authentication → Users, klik ikon tiga titik (⋮) pada akun Anda, lalu pilih Enable account.";
  }
  return err?.message || "Gagal masuk dengan akun Google.";
}

function friendlyFirestoreMessage(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("permission") || raw.includes("PERMISSION_DENIED") || raw.includes("insufficient")) {
    return "Akses database belum diizinkan. Pastikan firestore.rules terbaru sudah dipasang di Firebase Console dan email admin Anda sudah dimasukkan (atau dokumen admins/{UID_ANDA} sudah dibuat).";
  }
  return "Terjadi kendala saat mengakses database.";
}

function renderAvatar(person) {
  if (person?.photoURL && /^https:\/\//.test(person.photoURL)) {
    return el("img", {
      class: "session-avatar",
      src: person.photoURL,
      alt: "",
      referrerpolicy: "no-referrer",
    });
  }
  const initial = (person?.displayName || person?.name || person?.email || "?").trim().charAt(0).toUpperCase();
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

async function loadAllAdminData() {
  const errors = [];
  await Promise.all([
    getDocs(query(collection(db, "readers"), limit(300)))
      .then((snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => {
          const ta = a.updatedAt?.toMillis ? a.updatedAt.toMillis() : a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tb = b.updatedAt?.toMillis ? b.updatedAt.toMillis() : b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
        state.readers = list;
      })
      .catch((err) => {
        errors.push(friendlyFirestoreMessage(err));
      }),
    getDocs(query(collection(db, "orders"), limit(200)))
      .then((snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => {
          const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
          const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
          return tb - ta;
        });
        state.orders = list;
      })
      .catch((err) => {
        errors.push(friendlyFirestoreMessage(err));
      }),
    getDoc(doc(db, "settings", "store"))
      .then((snap) => {
        if (snap.exists()) {
          const data = snap.data();
          state.store = {
            onlinePrice: Number(data.onlinePrice) > 0 ? Number(data.onlinePrice) : 30000,
            printEnabled: data.printEnabled === undefined ? true : Boolean(data.printEnabled),
            printPrice: Number(data.printPrice) > 0 ? Number(data.printPrice) : 108000,
            paymentInstructions: String(data.paymentInstructions || ""),
            confirmUrl: safeHttpsUrl(data.confirmUrl || "") || DEFAULT_STORE.confirmUrl,
          };
        }
      })
      .catch(() => {}),
  ]);
  if (errors.length > 0) {
    const isPerm = errors.some((m) => m.includes("Akses database belum diizinkan"));
    setNotice("err", errors[0], { permissionDenied: isPerm });
  }
}

async function copyTextValue(text, label, btn) {
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (btn) {
      const prev = btn.textContent;
      btn.textContent = `${label} Tersalin!`;
      setTimeout(() => {
        btn.textContent = prev;
      }, 1800);
    }
  } catch {
    setNotice("info", `Salin manual ${label}: ${text}`);
    render();
  }
}

function csvCell(val) {
  const str = String(val ?? "").replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function exportOrdersCsv(list) {
  const rows = [
    ["Tanggal", "Nama", "Email", "UID", "Metode Pemesanan", "Paket", "Harga", "Status", "Catatan"],
    ...list.map((o) => [
      formatDate(o.createdAt),
      o.name || "",
      o.email || "",
      o.uid || "",
      o.paymentMethod || "",
      o.packageName || "Edisi Online (hlm. 1–231)",
      o.price ?? 30000,
      statusLabel(o.status),
      o.note || "",
    ]),
  ];
  const csv = "\uFEFF" + rows.map((r) => r.map(csvCell).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "konfirmasi-pembelian.csv";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function renderDbShortcuts() {
  const base = `https://console.firebase.google.com/project/${firebaseConfig.projectId}`;
  return el(
    "div",
    { class: "db-bar", "aria-label": "Pintasan Database Firebase" },
    el("span", { class: "db-bar-label", text: `Database (${firebaseConfig.projectId}):` }),
    el("a", {
      class: "btn-mini",
      href: `${base}/firestore/databases/-default-/data/~2Forders`,
      target: "_blank",
      rel: "noopener noreferrer",
      text: "Tabel orders ↗",
    }),
    el("a", {
      class: "btn-mini",
      href: `${base}/firestore/databases/-default-/data/~2Freaders`,
      target: "_blank",
      rel: "noopener noreferrer",
      text: "Tabel readers ↗",
    }),
    el("a", {
      class: "btn-mini",
      href: `${base}/firestore/rules`,
      target: "_blank",
      rel: "noopener noreferrer",
      text: "Firestore Rules ↗",
    }),
    el("a", {
      class: "btn-mini",
      href: `${base}/authentication/users`,
      target: "_blank",
      rel: "noopener noreferrer",
      text: "Users Auth ↗",
    })
  );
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
    state.readers = [];
    state.orders = [];
    setNotice("info", "Anda telah keluar dari konsol admin.");
  } catch (err) {
    setNotice("err", err?.message || "Gagal keluar.");
  } finally {
    state.busy = false;
    render();
  }
}

async function handleGrantManualAccess(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const uid = String(form.elements.uid.value || "").trim();
  const name = String(form.elements.name.value || "Pembaca").trim().slice(0, 80) || "Pembaca";
  const email = String(form.elements.email.value || "").trim().toLowerCase().slice(0, 160);
  const note = String(form.elements.note.value || "Akses full diberikan admin").trim().slice(0, 300);

  if (uid.length < 6 || /[\/\s]/.test(uid)) {
    setNotice("err", "UID Firebase tidak valid. Salin UID dari Firebase Console → Authentication → Users.");
    render();
    return;
  }
  if (email.length < 3 || !email.includes("@")) {
    setNotice("err", "Mohon masukkan alamat email akun pembaca yang valid.");
    render();
    return;
  }

  state.busy = true;
  setNotice(null);
  render();
  try {
    await setDoc(
      doc(db, "readers", uid),
      {
        uid,
        name,
        email,
        note,
        status: "approved",
        accessLevel: "full",
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    form.reset();
    await loadAllAdminData();
    setNotice("ok", `Akses baca full berhasil diaktifkan untuk ${email} (${uid}).`);
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

async function handleUpdateReaderStatus(reader, status) {
  state.busy = true;
  setNotice(null);
  render();
  try {
    await setDoc(
      doc(db, "readers", reader.id),
      {
        uid: reader.uid || reader.id,
        name: String(reader.name || "Pembaca").slice(0, 80),
        email: String(reader.email || "").slice(0, 160),
        note: String(reader.note || "").slice(0, 300),
        status,
        accessLevel: status === "approved" ? "full" : "none",
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await loadAllAdminData();
    setNotice(
      "ok",
      status === "approved"
        ? `Akses baca full diaktifkan untuk ${reader.email || reader.name || reader.id}.`
        : `Akses baca untuk ${reader.email || reader.name || reader.id} telah dicabut.`
    );
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

async function handleDeleteReader(uid) {
  state.busy = true;
  setNotice(null);
  render();
  try {
    await deleteDoc(doc(db, "readers", uid));
    state.confirmDeleteReaderId = null;
    await loadAllAdminData();
    setNotice("ok", "Data pembaca telah dihapus.");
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
          accessLevel: "full",
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
    await loadAllAdminData();
    setNotice("ok", `Pesanan disetujui dan akses baca full aktif untuk ${order.email || order.name}.`);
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
    await loadAllAdminData();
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
    await loadAllAdminData();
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
  const onlinePrice = Math.max(0, Math.round(Number(form.elements.onlinePrice.value) || 30000));
  const printPrice = Math.max(0, Math.round(Number(form.elements.printPrice?.value) || 108000));
  const confirmUrl = String(form.elements.confirmUrl.value || "").trim();
  const paymentInstructions = String(form.elements.paymentInstructions.value || "").trim().slice(0, 1000);

  if (confirmUrl && !safeHttpsUrl(confirmUrl)) {
    setNotice("err", "Tautan tujuan harus diawali dengan https://");
    render();
    return;
  }

  state.busy = true;
  setNotice(null);
  render();
  try {
    await setDoc(doc(db, "settings", "store"), {
      onlinePrice,
      printEnabled: printPrice > 0,
      printPrice,
      paymentInstructions,
      confirmUrl,
      updatedAt: serverTimestamp(),
    });
    await loadAllAdminData();
    setNotice("ok", "Pengaturan harga dan tautan Instagram berhasil disimpan.");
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
  const permissionDenied = Boolean(state.notice.permissionDenied);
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
          { class: "actions notice-actions" },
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
          { class: "actions notice-actions" },
          el("a", {
            class: "btn-mini",
            href: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`,
            target: "_blank",
            rel: "noopener noreferrer",
            text: "Buka Daftar Users Firebase →",
          })
        )
      : null,
    permissionDenied
      ? el(
          "div",
          { class: "actions notice-actions" },
          el("a", {
            class: "btn-mini",
            href: `https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore/rules`,
            target: "_blank",
            rel: "noopener noreferrer",
            text: "Buka Firestore Rules →",
          })
        )
      : null
  );
}

function renderReadersTab() {
  const counts = {
    all: state.readers.length,
    pending: state.readers.filter((r) => r.status === "pending").length,
    approved: state.readers.filter((r) => r.status === "approved").length,
    rejected: state.readers.filter((r) => r.status === "rejected").length,
  };
  const q = state.readerSearch.trim().toLowerCase();
  const filtered = state.readers.filter((r) => {
    if (state.readerFilter !== "all" && r.status !== state.readerFilter) return false;
    if (!q) return true;
    return [r.name, r.email, r.uid, r.id, r.note].some((v) => String(v || "").toLowerCase().includes(q));
  });

  const usersUrl = `https://console.firebase.google.com/project/${firebaseConfig.projectId}/authentication/users`;

  return el(
    "div",
    null,
    el(
      "form",
      { class: "grant-box", onSubmit: handleGrantManualAccess },
      el("h3", { text: "Tambah Akses Baca Full Manual" }),
      el(
        "p",
        null,
        "Salin ",
        el("strong", { text: "User UID" }),
        " pembeli dari ",
        el("a", { href: usersUrl, target: "_blank", rel: "noopener noreferrer", text: "Firebase Console → Authentication → Users" }),
        ", lalu aktifkan akses penuh di bawah ini."
      ),
      el(
        "div",
        { class: "field-grid" },
        el(
          "label",
          { class: "field" },
          el("span", { text: "UID Firebase Pengguna *" }),
          el("input", {
            type: "text",
            name: "uid",
            required: true,
            placeholder: "Contoh: aBcDeFg12345...",
          })
        ),
        el(
          "label",
          { class: "field" },
          el("span", { text: "Email Akun Pembaca *" }),
          el("input", {
            type: "email",
            name: "email",
            required: true,
            maxlength: "160",
            placeholder: "pembeli@gmail.com",
          })
        ),
        el(
          "label",
          { class: "field" },
          el("span", { text: "Nama Pembaca" }),
          el("input", {
            type: "text",
            name: "name",
            maxlength: "80",
            placeholder: "Nama pembeli",
          })
        ),
        el(
          "label",
          { class: "field" },
          el("span", { text: "Catatan (opsional)" }),
          el("input", {
            type: "text",
            name: "note",
            maxlength: "300",
            placeholder: "Contoh: Lunas via DM Instagram / WhatsApp",
          })
        )
      ),
      el(
        "div",
        { class: "actions" },
        el("button", {
          type: "submit",
          class: "btn-solid",
          disabled: state.busy,
          text: state.busy ? "Mengaktifkan..." : "Berikan Akses Full",
        }),
        el("a", {
          class: "btn-mini",
          href: usersUrl,
          target: "_blank",
          rel: "noopener noreferrer",
          text: "Lihat UID di Firebase →",
        })
      )
    ),
    el(
      "div",
      { class: "toolbar" },
      el("input", {
        type: "search",
        class: "search-input",
        "data-reader-search": "true",
        placeholder: "Cari email, nama, atau UID...",
        value: state.readerSearch,
        onInput: (e) => {
          state.readerSearch = e.currentTarget.value;
          render();
        },
      }),
      el(
        "div",
        { class: "filter-row" },
        [
          ["all", `Semua (${counts.all})`],
          ["pending", `Menunggu (${counts.pending})`],
          ["approved", `Akses Full (${counts.approved})`],
          ["rejected", `Dicabut (${counts.rejected})`],
        ].map(([key, label]) =>
          el("button", {
            type: "button",
            class: `filter-chip${state.readerFilter === key ? " is-active" : ""}`,
            text: label,
            onClick: () => {
              state.readerFilter = key;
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
            await loadAllAdminData();
            state.busy = false;
            render();
          },
        })
      )
    ),
    filtered.length === 0
      ? el("p", { class: "empty", text: "Belum ada akun pembaca pada filter ini." })
      : el(
          "div",
          { class: "card-list" },
          filtered.map((r) => {
            const confirming = state.confirmDeleteReaderId === r.id;
            return el(
              "article",
              { class: "item-card" },
              el(
                "div",
                { class: "item-top" },
                el(
                  "div",
                  { class: "session-identity" },
                  renderAvatar(r),
                  el(
                    "div",
                    null,
                    el("strong", { text: r.name || "Pembaca" }),
                    el("div", { class: "item-meta", text: r.email || "—" }),
                    el("div", { class: "item-meta uid-chip", text: `UID: ${r.uid || r.id}` }),
                    el("div", { class: "item-meta", text: `Diperbarui: ${formatDate(r.updatedAt || r.createdAt)}` })
                  )
                ),
                el("span", { class: `status-badge is-${r.status || "pending"}`, text: statusLabel(r.status, true) })
              ),
              r.note ? el("p", { class: "item-note", text: `“${r.note}”` }) : null,
              el(
                "div",
                { class: "actions" },
                r.status !== "approved"
                  ? el("button", {
                      type: "button",
                      class: "btn-approve",
                      disabled: state.busy,
                      text: "Berikan Akses Full",
                      onClick: () => handleUpdateReaderStatus(r, "approved"),
                    })
                  : null,
                r.status === "approved"
                  ? el("button", {
                      type: "button",
                      class: "btn-mini",
                      disabled: state.busy,
                      text: "Cabut Akses",
                      onClick: () => handleUpdateReaderStatus(r, "rejected"),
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
                        onClick: () => handleDeleteReader(r.id),
                      }),
                      el("button", {
                        type: "button",
                        class: "btn-mini",
                        text: "Batal",
                        onClick: () => {
                          state.confirmDeleteReaderId = null;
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
                        state.confirmDeleteReaderId = r.id;
                        render();
                      },
                    })
              )
            );
          })
        )
  );
}

function renderOrdersTab() {
  const counts = {
    all: state.orders.length,
    pending: state.orders.filter((o) => o.status === "pending").length,
    approved: state.orders.filter((o) => o.status === "approved").length,
    rejected: state.orders.filter((o) => o.status === "rejected").length,
  };
  const q = state.orderSearch.trim().toLowerCase();
  const filtered = state.orders.filter((o) => {
    if (state.orderFilter !== "all" && o.status !== state.orderFilter) return false;
    if (!q) return true;
    return [o.name, o.email, o.uid, o.paymentMethod, o.note].some((v) => String(v || "").toLowerCase().includes(q));
  });

  return el(
    "div",
    null,
    el(
      "div",
      { class: "toolbar" },
      el("input", {
        type: "search",
        class: "search-input",
        "data-order-search": "true",
        placeholder: "Cari nama, email, metode (IG/WA), catatan, atau UID...",
        value: state.orderSearch,
        onInput: (e) => {
          state.orderSearch = e.currentTarget.value;
          render();
        },
      }),
      el(
        "div",
        { class: "actions" },
        el("button", {
          type: "button",
          class: "btn-mini",
          disabled: filtered.length === 0,
          text: "Unduh CSV",
          onClick: () => exportOrdersCsv(filtered),
        }),
        el("button", {
          type: "button",
          class: "btn-mini",
          disabled: state.busy,
          text: "Muat Ulang",
          onClick: async () => {
            state.busy = true;
            render();
            await loadAllAdminData();
            state.busy = false;
            render();
          },
        })
      )
    ),
    el(
      "div",
      { class: "toolbar" },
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
        )
      )
    ),
    filtered.length === 0
      ? el("p", { class: "empty", text: "Belum ada konfirmasi pembelian pada filter ini." })
      : el(
          "div",
          { class: "card-list" },
          filtered.map((o) => {
            const confirming = state.confirmDeleteOrderId === o.id;
            return el(
              "article",
              { class: "item-card" },
              el(
                "div",
                { class: "item-top" },
                el(
                  "div",
                  { class: "session-identity" },
                  renderAvatar(o),
                  el(
                    "div",
                    null,
                    el(
                      "div",
                      { class: "meta-inline" },
                      el("strong", { text: o.name || "Pembeli" }),
                      o.paymentMethod ? el("span", { class: "method-chip", text: o.paymentMethod }) : null
                    ),
                    el("div", { class: "item-meta", text: o.email || "—" }),
                    o.uid ? el("div", { class: "item-meta uid-chip", text: `UID: ${o.uid}` }) : null,
                    el("div", {
                      class: "item-meta",
                      text: `${o.packageName || "Edisi lengkap"} • ${formatRupiah(o.price)} • ${formatDate(o.createdAt)}`,
                    })
                  )
                ),
                el("span", { class: `status-badge is-${o.status || "pending"}`, text: statusLabel(o.status) })
              ),
              o.note ? el("p", { class: "item-note", text: `“${o.note}”` }) : null,
              el(
                "div",
                { class: "actions" },
                o.status !== "approved"
                  ? el("button", {
                      type: "button",
                      class: "btn-approve",
                      disabled: state.busy,
                      text: "Setujui & Buka Akses Full",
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
                o.email
                  ? el("button", {
                      type: "button",
                      class: "btn-mini",
                      text: "Salin Email",
                      onClick: (e) => copyTextValue(o.email, "Email", e.currentTarget),
                    })
                  : null,
                o.uid
                  ? el("button", {
                      type: "button",
                      class: "btn-mini",
                      text: "Salin UID",
                      onClick: (e) => copyTextValue(o.uid, "UID", e.currentTarget),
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

function renderSettingsTab() {
  return el(
    "form",
    { onSubmit: handleSaveSettings },
    el(
      "div",
      { class: "field-grid" },
      el(
        "label",
        { class: "field" },
        el("span", { text: "Harga Edisi Online (Rp)" }),
        el("input", {
          type: "number",
          name: "onlinePrice",
          min: "1000",
          step: "1000",
          value: String(state.store.onlinePrice || 30000),
        })
      ),
      el(
        "label",
        { class: "field" },
        el("span", { text: "Harga Buku Fisik (Rp)" }),
        el("input", {
          type: "number",
          name: "printPrice",
          min: "1000",
          step: "1000",
          value: String(state.store.printPrice || 108000),
        })
      )
    ),
    el(
      "label",
      { class: "field" },
      el("span", { text: "Tautan tujuan tombol Beli (wajib https://)" }),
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
      el("span", { text: "Catatan / instruksi pemesanan tambahan (opsional)" }),
      el("textarea", {
        name: "paymentInstructions",
        rows: "3",
        maxlength: "1000",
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

function render() {
  const mount = document.getElementById("adminApp");
  if (!mount) return;
  const activeReaderSearch = document.activeElement?.getAttribute?.("data-reader-search") === "true";
  const activeOrderSearch = document.activeElement?.getAttribute?.("data-order-search") === "true";
  const caretPos = activeReaderSearch || activeOrderSearch ? document.activeElement.selectionStart : null;
  mount.textContent = "";

  if (!state.authReady) {
    mount.appendChild(
      el("section", { class: "panel" }, el("p", { class: "empty", text: "Memeriksa sesi admin..." }))
    );
    return;
  }

  if (!state.user) {
    mount.appendChild(
      el(
        "section",
        { class: "panel" },
        el("p", { class: "eyebrow", text: "Konsol Database Admin" }),
        el("h1", { text: "Konfirmasi Pembelian & Akses Pembaca" }),
        el("p", {
          class: "sub",
          text: "Masuk dengan akun Google admin untuk mengakses database konfirmasi pembelian, mengunduh CSV, dan memberikan akses baca full.",
        }),
        renderNotice(),
        el(
          "div",
          { class: "actions" },
          el(
            "button",
            {
              type: "button",
              class: "gsi-btn",
              disabled: state.busy,
              onClick: handleGoogleSignIn,
            },
            createGoogleLogoSvg(),
            el("span", { text: state.busy ? "Menghubungkan..." : "Masuk sebagai Admin" })
          ),
          el("a", {
            class: "btn-ghost",
            href: LOGIN_URL,
            target: "_blank",
            rel: "noopener noreferrer",
            text: "Menuju Halaman Baca →",
          })
        )
      )
    );
    return;
  }

  if (!state.isAdmin) {
    mount.appendChild(
      el(
        "section",
        { class: "panel" },
        el(
          "div",
          { class: "session-bar" },
          el(
            "div",
            { class: "session-identity" },
            renderAvatar(state.user),
            el(
              "div",
              { class: "session-who" },
              el("strong", { text: state.user.displayName || "Pengguna" }),
              el("span", { text: state.user.email || "" })
            )
          ),
          el("button", {
            type: "button",
            class: "btn-mini",
            onClick: handleSignOut,
            text: "Keluar",
          })
        ),
        el("div", {
          class: "notice is-err",
          role: "alert",
          text: "Akun Google ini tidak terdaftar sebagai admin penulis. Silakan keluar dan masuk dengan akun admin.",
        }),
        el(
          "div",
          { class: "actions" },
          el("a", {
            class: "btn-solid",
            href: LOGIN_URL,
            target: "_blank",
            rel: "noopener noreferrer",
            text: "Menuju Halaman Baca →",
          }),
          el("a", { class: "btn-ghost", href: "/beli", text: "Kembali ke Halaman Beli" })
        )
      )
    );
    return;
  }

  const approvedReadersCount = state.readers.filter((r) => r.status === "approved").length;
  const pendingReadersCount = state.readers.filter((r) => r.status === "pending").length;
  const pendingOrdersCount = state.orders.filter((o) => o.status === "pending").length;

  mount.appendChild(
    el(
      "section",
      { class: "panel" },
      el(
        "div",
        { class: "session-bar" },
        el(
          "div",
          { class: "session-identity" },
          renderAvatar(state.user),
          el(
            "div",
            { class: "session-who" },
            el("strong", { text: state.user.displayName || "Penulis / Admin" }),
            el("span", { text: state.user.email || "" })
          )
        ),
        el(
          "div",
          { class: "session-controls" },
          el("span", { class: "status-badge is-approved", text: "Admin Aktif" }),
          el("button", {
            type: "button",
            class: "btn-mini",
            disabled: state.busy,
            text: "Keluar",
            onClick: handleSignOut,
          })
        )
      ),
      el(
        "div",
        { class: "stats-row" },
        el(
          "div",
          { class: "stat-card is-ok" },
          el("span", { text: "Pembaca Akses Full" }),
          el("strong", { text: String(approvedReadersCount) })
        ),
        el(
          "div",
          { class: "stat-card is-warn" },
          el("span", { text: "Menunggu Persetujuan" }),
          el("strong", { text: String(pendingReadersCount) })
        ),
        el(
          "div",
          { class: "stat-card" },
          el("span", { text: "Pesanan Baru" }),
          el("strong", { text: String(pendingOrdersCount) })
        )
      ),
      renderDbShortcuts(),
      el(
        "div",
        { class: "tabs", role: "tablist" },
        el("button", {
          type: "button",
          role: "tab",
          "aria-selected": String(state.tab === "orders"),
          class: `tab-btn${state.tab === "orders" ? " is-active" : ""}`,
          text: `Konfirmasi Pembelian (${pendingOrdersCount})`,
          onClick: () => {
            state.tab = "orders";
            render();
          },
        }),
        el("button", {
          type: "button",
          role: "tab",
          "aria-selected": String(state.tab === "readers"),
          class: `tab-btn${state.tab === "readers" ? " is-active" : ""}`,
          text: `Akses Baca Full (${approvedReadersCount})`,
          onClick: () => {
            state.tab = "readers";
            render();
          },
        }),
        el("button", {
          type: "button",
          role: "tab",
          "aria-selected": String(state.tab === "settings"),
          class: `tab-btn${state.tab === "settings" ? " is-active" : ""}`,
          text: "Harga & Instagram",
          onClick: () => {
            state.tab = "settings";
            render();
          },
        })
      ),
      renderNotice(),
      state.tab === "orders"
        ? renderOrdersTab()
        : state.tab === "readers"
          ? renderReadersTab()
          : renderSettingsTab()
    )
  );
  if (activeReaderSearch || activeOrderSearch) {
    const sel = activeOrderSearch ? "[data-order-search]" : "[data-reader-search]";
    const nextSearch = mount.querySelector(sel);
    if (nextSearch) {
      nextSearch.focus();
      if (caretPos !== null) nextSearch.setSelectionRange(caretPos, caretPos);
    }
  }
}

onAuthStateChanged(auth, async (user) => {
  state.user = user;
  state.authReady = true;
  if (user) {
    state.isAdmin = await checkIsAdmin(user);
    if (state.isAdmin) {
      await loadAllAdminData();
    }
  } else {
    state.isAdmin = false;
    state.readers = [];
    state.orders = [];
  }
  render();
});

render();
