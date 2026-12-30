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

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

isAnalyticsSupported()
  .then((supported) => {
    if (supported) getAnalytics(app);
  })
  .catch(() => {
    // Analytics optional in restricted environments
  });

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

const FONT_KEY = "tadps_reader_font";
const LAST_CHAPTER_KEY = "tadps_last_chapter";

const storage = (() => {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
})();

const INITIAL_CHAPTER_TITLES = [
  { number: 0, title: "Prolog — Janji yang Tak Tertulis", summary: "Pratayang pembuka novel." },
  { number: 1, title: "Iseng yang Kebablasan", summary: "" },
  { number: 2, title: "Dari Cafe ke Gudang", summary: "" },
  { number: 3, title: "Awal Mula Roda Dua", summary: "" },
  { number: 4, title: "Jalan Pintas", summary: "" },
  { number: 5, title: "Lena", summary: "" },
  { number: 6, title: "Telepon Tengah Malam", summary: "" },
  { number: 7, title: "Es Teh dan Nasihat Adik Sepupu", summary: "" },
  { number: 8, title: "Foto Berempat", summary: "" },
  { number: 9, title: "Debu di Dalam Helm", summary: "" },
  { number: 10, title: "Helm Pecah, Sandal Rusak", summary: "" },
  { number: 11, title: "Lama Tak Bersua", summary: "" },
  { number: 12, title: "Yasa dan Ijazah SMA", summary: "" },
  { number: 13, title: "Sidang Lebih Dulu", summary: "" },
  { number: 14, title: "Undangan yang Tak Terjawab", summary: "" },
  { number: 15, title: "Kangen", summary: "" },
];

function getEmbeddedProlog() {
  const nodes = Array.from(document.querySelectorAll("#prolog p"));
  const text = nodes.map((p) => p.textContent.trim()).filter(Boolean).join("\n\n");
  return {
    number: 0,
    title: "Prolog — Janji yang Tak Tertulis",
    summary: "Pratayang pembuka novel.",
    content: text,
    isPublished: true,
    wordCount: text ? text.split(/\s+/).length : 0,
  };
}

const state = {
  authReady: false,
  user: null,
  isAdmin: false,
  reader: null,
  chapters: [],
  adminRequests: [],
  adminChapters: [],
  adminSection: "requests", // "requests" | "chapters"
  requestFilter: "all", // "all" | "pending" | "approved" | "rejected"
  editingChapter: null,
  addingChapter: false,
  confirmDeleteRequestId: null,
  confirmDeleteChapterNum: null,
  notice: null,
  busy: false,
  readerFontPx: (() => {
    const saved = storage ? Number(storage.getItem(FONT_KEY)) : 0;
    return saved >= 16 && saved <= 28 ? saved : 20;
  })(),
  openChapter: null,
  openChapterBusy: false,
  openChapterError: null,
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

function createGoogleLogoSvg() {
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("viewBox", "0 0 48 48");
  svg.setAttribute("width", "18");
  svg.setAttribute("height", "18");
  svg.setAttribute("aria-hidden", "true");
  const paths = [
    ["#EA4335", "M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"],
    ["#4285F4", "M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"],
    ["#FBBC05", "M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"],
    ["#34A853", "M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"],
  ];
  for (const [fill, d] of paths) {
    const p = document.createElementNS(ns, "path");
    p.setAttribute("fill", fill);
    p.setAttribute("d", d);
    svg.appendChild(p);
  }
  return svg;
}

function setNotice(type, text) {
  state.notice = text ? { type, text } : null;
}

function friendlyAuthError(err) {
  const code = err?.code || "";
  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return "Login Google dibatalkan. Silakan coba lagi.";
  }
  if (code === "auth/popup-blocked") {
    return "Popup login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Login Google belum diaktifkan di Firebase Console (Authentication → Sign-in method → Google).";
  }
  if (code === "auth/unauthorized-domain") {
    return `Domain ${window.location.hostname} belum ditambahkan ke Firebase Console (Authentication → Settings → Authorized domains).`;
  }
  return err?.message || "Gagal masuk dengan akun Google.";
}

function friendlyFirestoreMessage(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("permission") || raw.includes("PERMISSION_DENIED") || raw.includes("insufficient")) {
    return "Akses database belum diizinkan. Pastikan aturan Firestore (firestore.rules) sudah diterapkan di Firebase Console.";
  }
  if (raw.includes("failed-precondition")) {
    return "Database Firestore memerlukan indeks atau inisialisasi di Firebase Console.";
  }
  return "Terjadi kendala saat mengakses database Firebase.";
}

function formatDate(ts) {
  if (!ts) return "—";
  try {
    const date = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(date);
  } catch {
    return "—";
  }
}

function statusLabel(status) {
  if (status === "approved") return "Disetujui";
  if (status === "rejected") return "Ditolak";
  return "Menunggu";
}

function countWords(text) {
  const trimmed = (text || "").trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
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
    // Fallback to Firestore admins/{uid} check below
  }

  try {
    const adminDoc = await getDoc(doc(db, "admins", user.uid));
    return adminDoc.exists();
  } catch {
    return false;
  }
}

async function loadReaderState() {
  if (!state.user) {
    state.reader = null;
    state.chapters = [];
    state.isAdmin = false;
    return;
  }

  state.isAdmin = await checkIsAdmin(state.user);
  if (state.isAdmin) {
    await loadAdminData();
    return;
  }

  const readerPath = `readers/${state.user.uid}`;
  try {
    const snap = await getDoc(doc(db, "readers", state.user.uid));
    state.reader = snap.exists() ? { id: snap.id, ...snap.data() } : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, readerPath);
  }

  if (state.reader?.status === "approved") {
    await loadPublishedChapters();
  } else {
    state.chapters = [getEmbeddedProlog()];
  }
}

async function loadPublishedChapters() {
  const path = "chapters";
  try {
    const q = query(collection(db, path), where("isPublished", "==", true), limit(100));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        number: Number(data.number ?? d.id),
        title: String(data.title || ""),
        summary: String(data.summary || ""),
        content: String(data.content || ""),
        isPublished: Boolean(data.isPublished),
        wordCount: countWords(data.content || ""),
        updatedAt: data.updatedAt || null,
      };
    });
    if (!list.some((c) => c.number === 0)) {
      list.push(getEmbeddedProlog());
    }
    list.sort((a, b) => a.number - b.number);
    state.chapters = list;
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
  }
}

async function loadAdminData() {
  const reqPath = "readers";
  const chPath = "chapters";

  const [reqSnap, chSnap] = await Promise.all([
    getDocs(query(collection(db, reqPath), limit(200))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, reqPath)
    ),
    getDocs(query(collection(db, chPath), limit(100))).catch((err) =>
      handleFirestoreError(err, OperationType.LIST, chPath)
    ),
  ]);

  const requests = reqSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  requests.sort((a, b) => {
    const ta = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
    const tb = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
    return tb - ta;
  });
  state.adminRequests = requests;

  const chapters = chSnap.docs.map((d) => {
    const data = d.data();
    return {
      id: d.id,
      number: Number(data.number ?? d.id),
      title: String(data.title || ""),
      summary: String(data.summary || ""),
      content: String(data.content || ""),
      isPublished: Boolean(data.isPublished),
      wordCount: countWords(data.content || ""),
      updatedAt: data.updatedAt || null,
    };
  });
  chapters.sort((a, b) => a.number - b.number);
  state.adminChapters = chapters;
  state.chapters = chapters.length ? chapters : [getEmbeddedProlog()];
}

async function handleGoogleSignIn() {
  state.busy = true;
  setNotice(null);
  render();
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    setNotice("err", friendlyAuthError(err));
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
    state.reader = null;
    state.adminRequests = [];
    state.adminChapters = [];
    state.chapters = [];
    state.editingChapter = null;
    state.addingChapter = false;
    setNotice("info", "Anda telah keluar dari akun Google.");
  } catch (err) {
    setNotice("err", err?.message || "Gagal keluar.");
  } finally {
    state.busy = false;
    render();
    decorateRoadmapLinks();
  }
}

async function handleRequestAccess(event) {
  event.preventDefault();
  if (!state.user) return;
  const form = event.currentTarget;
  const rawName = (form.elements.name?.value || state.user.displayName || "").trim();
  const note = (form.elements.note?.value || "").trim().slice(0, 300);
  const name = (rawName || state.user.email || "Pembaca").slice(0, 80);

  state.busy = true;
  setNotice(null);
  render();
  const path = `readers/${state.user.uid}`;
  try {
    const payload = {
      uid: state.user.uid,
      name,
      email: String(state.user.email || "").trim().toLowerCase().slice(0, 160),
      photoURL: String(state.user.photoURL || "").slice(0, 500),
      note,
      status: "pending",
      updatedAt: serverTimestamp(),
    };
    if (state.reader) {
      await updateDoc(doc(db, "readers", state.user.uid), payload);
    } else {
      await setDoc(doc(db, "readers", state.user.uid), {
        ...payload,
        createdAt: serverTimestamp(),
      });
    }
    await loadReaderState();
    setNotice("ok", "Permintaan akses baca berhasil dikirim. Mohon tunggu persetujuan penulis.");
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

async function refreshReaderStatus() {
  state.busy = true;
  setNotice(null);
  render();
  try {
    await loadReaderState();
    if (state.isAdmin) {
      setNotice("ok", "Data Panel Penulis diperbarui.");
    } else if (state.reader?.status === "approved") {
      setNotice("ok", "Akses Anda telah disetujui! Selamat membaca.");
    } else if (state.reader?.status === "rejected") {
      setNotice("err", "Permintaan akses belum disetujui penulis.");
    } else {
      setNotice("info", "Permintaan Anda masih menunggu persetujuan penulis.");
    }
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
    decorateRoadmapLinks();
  }
}

async function updateReaderStatus(uid, status) {
  state.busy = true;
  setNotice(null);
  render();
  const path = `readers/${uid}`;
  try {
    await updateDoc(doc(db, "readers", uid), {
      status,
      updatedAt: serverTimestamp(),
    });
    await loadAdminData();
    const label = status === "approved" ? "disetujui" : "ditolak";
    setNotice("ok", `Status pembaca berhasil diubah menjadi ${label}.`);
  } catch (err) {
    console.error("Failed updating reader:", path, err);
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

async function deleteReaderRequest(uid) {
  state.busy = true;
  setNotice(null);
  render();
  const path = `readers/${uid}`;
  try {
    await deleteDoc(doc(db, "readers", uid));
    state.confirmDeleteRequestId = null;
    await loadAdminData();
    setNotice("ok", "Permintaan pembaca telah dihapus.");
  } catch (err) {
    console.error("Failed deleting reader:", path, err);
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
  }
}

async function initializeChapterList() {
  state.busy = true;
  setNotice(null);
  render();
  try {
    const embedded = getEmbeddedProlog();
    const batch = writeBatch(db);
    for (const item of INITIAL_CHAPTER_TITLES) {
      const ref = doc(db, "chapters", String(item.number));
      const isProlog = item.number === 0;
      batch.set(
        ref,
        {
          number: item.number,
          title: item.title,
          summary: item.summary,
          content: isProlog ? embedded.content : "",
          isPublished: isProlog,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
    await batch.commit();
    await loadAdminData();
    setNotice("ok", "Daftar awal Prolog dan Bab 1–15 berhasil dibuat di Firestore.");
  } catch (err) {
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
    decorateRoadmapLinks();
  }
}

async function saveChapter(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const number = Number(form.elements.number.value);
  const title = form.elements.title.value.trim().slice(0, 140);
  const summary = form.elements.summary.value.trim().slice(0, 280);
  const content = String(form.elements.content.value || "").slice(0, 200000);
  const isPublished = Boolean(form.elements.isPublished.checked);

  if (!title) {
    setNotice("err", "Judul bab wajib diisi.");
    render();
    return;
  }

  state.busy = true;
  setNotice(null);
  render();
  const path = `chapters/${number}`;
  try {
    await setDoc(doc(db, "chapters", String(number)), {
      number,
      title,
      summary,
      content,
      isPublished,
      updatedAt: serverTimestamp(),
    });
    state.editingChapter = null;
    state.addingChapter = false;
    await loadAdminData();
    setNotice("ok", `${number === 0 ? "Prolog" : `Bab ${number}`} berhasil disimpan ke Firestore.`);
  } catch (err) {
    console.error("Failed saving chapter:", path, err);
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
    decorateRoadmapLinks();
  }
}

async function deleteChapter(number) {
  state.busy = true;
  setNotice(null);
  render();
  const path = `chapters/${number}`;
  try {
    await deleteDoc(doc(db, "chapters", String(number)));
    state.confirmDeleteChapterNum = null;
    state.editingChapter = null;
    await loadAdminData();
    setNotice("ok", `Bab ${number} berhasil dihapus.`);
  } catch (err) {
    console.error("Failed deleting chapter:", path, err);
    setNotice("err", friendlyFirestoreMessage(err));
  } finally {
    state.busy = false;
    render();
    decorateRoadmapLinks();
  }
}

async function openChapter(number) {
  const embedded = number === 0 ? getEmbeddedProlog() : null;
  state.openChapter = { number, title: "Memuat...", summary: "", content: "", isPublished: true };
  state.openChapterBusy = true;
  state.openChapterError = null;
  renderModal();
  document.body.classList.add("reader-modal-open");

  try {
    const cached = (state.isAdmin ? state.adminChapters : state.chapters).find((c) => c.number === number);
    if (cached && (cached.content || number !== 0)) {
      state.openChapter = cached;
    } else if (number === 0) {
      state.openChapter = embedded;
    } else {
      const snap = await getDoc(doc(db, "chapters", String(number)));
      if (!snap.exists()) {
        throw new Error("Bab ini belum tersedia.");
      }
      const data = snap.data();
      state.openChapter = {
        number: Number(data.number ?? number),
        title: String(data.title || `Bab ${number}`),
        summary: String(data.summary || ""),
        content: String(data.content || ""),
        isPublished: Boolean(data.isPublished),
      };
    }

    if (storage) {
      try {
        storage.setItem(LAST_CHAPTER_KEY, String(number));
      } catch {
        // ignore
      }
    }
  } catch (err) {
    if (number === 0 && embedded) {
      state.openChapter = embedded;
    } else {
      state.openChapterError = friendlyFirestoreMessage(err);
    }
  } finally {
    state.openChapterBusy = false;
    renderModal();
  }
}

function closeChapter() {
  state.openChapter = null;
  state.openChapterBusy = false;
  state.openChapterError = null;
  document.body.classList.remove("reader-modal-open");
  renderModal();
}

function scrollToBaca() {
  const target = document.getElementById("baca");
  if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
}

function decorateRoadmapLinks() {
  const list = document.querySelector("#bab .road");
  if (!list) return;
  const isApproved = state.isAdmin || state.reader?.status === "approved";

  const items = list.querySelectorAll("li:not(.soon)");
  items.forEach((li, idx) => {
    const num = idx + 1;
    const ch = state.chapters.find((c) => c.number === num);
    const existing = li.querySelector(".road-action");
    if (existing) existing.remove();

    if (ch && (ch.isPublished || state.isAdmin)) {
      const btn = el("button", {
        type: "button",
        class: `road-action${isApproved && ch.content ? " is-open" : ""}`,
        text: isApproved ? (ch.content ? "Baca →" : "Kosong") : "Minta akses",
        onClick: () => {
          if (isApproved) openChapter(num);
          else scrollToBaca();
        },
      });
      li.appendChild(btn);
    }
  });
}

function renderNotice() {
  if (!state.notice) return null;
  return el("div", {
    class: `reader-notice is-${state.notice.type}`,
    role: state.notice.type === "err" ? "alert" : "status",
    text: state.notice.text,
  });
}

function renderSignedOut() {
  return el(
    "div",
    { class: "reader-shell" },
    renderNotice(),
    el(
      "div",
      { class: "reader-form" },
      el("h3", { text: "Masuk dengan akun Google" }),
      el("p", {
        class: "reader-sub",
        text: "Gunakan akun Google Anda untuk mengajukan izin membaca novel online. Setelah permintaan Anda disetujui penulis, seluruh bab yang terbit dapat langsung dibuka di sini.",
      }),
      el(
        "div",
        { class: "reader-actions" },
        el(
          "button",
          {
            type: "button",
            class: "gsi-btn",
            disabled: state.busy,
            onClick: handleGoogleSignIn,
          },
          createGoogleLogoSvg(),
          el("span", { text: state.busy ? "Menghubungkan..." : "Masuk dengan Google" })
        ),
        el("button", {
          type: "button",
          class: "btn-ghost",
          text: "Baca Prolog Gratis",
          onClick: () => openChapter(0),
        })
      )
    )
  );
}

function renderUserHeader(badgeText, badgeClass) {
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
        el("strong", { text: state.reader?.name || state.user?.displayName || "Pembaca" }),
        el("span", { text: state.user?.email || "" })
      )
    ),
    el(
      "div",
      { class: "session-controls" },
      badgeText ? el("span", { class: `status-badge ${badgeClass}`, text: badgeText }) : null,
      !state.isAdmin && state.reader
        ? el("button", {
            type: "button",
            class: "btn-mini",
            disabled: state.busy,
            text: "Periksa Status",
            onClick: refreshReaderStatus,
          })
        : null,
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

function renderRequestForm(isResubmit) {
  return el(
    "div",
    { class: "reader-shell" },
    renderUserHeader(isResubmit ? "Ditolak" : "Belum terdaftar", isResubmit ? "is-rejected" : "is-pending"),
    renderNotice(),
    el(
      "form",
      { class: "reader-form", onSubmit: handleRequestAccess },
      el("h3", { text: isResubmit ? "Ajukan ulang izin baca" : "Ajukan izin baca online" }),
      el("p", {
        class: "reader-sub",
        text: isResubmit
          ? "Permintaan sebelumnya belum disetujui. Anda dapat menambahkan catatan baru lalu mengajukan ulang."
          : "Akun Google Anda sudah terverifikasi. Kirim permintaan ini agar penulis dapat menyetujui akses baca Anda.",
      }),
      el(
        "label",
        { class: "reader-field" },
        el("span", { text: "Nama tampilan" }),
        el("input", {
          type: "text",
          name: "name",
          required: true,
          maxlength: "80",
          value: state.reader?.name || state.user?.displayName || "",
          placeholder: "Nama Anda",
        })
      ),
      el(
        "label",
        { class: "reader-field" },
        el("span", { text: "Catatan singkat untuk penulis (opsional)" }),
        el("textarea", {
          name: "note",
          rows: "2",
          maxlength: "300",
          placeholder: "Misal: teman kuliah, pembaca dari media sosial, dsb.",
          text: state.reader?.note || "",
        })
      ),
      el(
        "div",
        { class: "reader-actions" },
        el("button", {
          type: "submit",
          class: "btn-solid",
          disabled: state.busy,
          text: state.busy ? "Mengirim..." : isResubmit ? "Ajukan Ulang" : "Ajukan Akses Baca",
        }),
        el("button", {
          type: "button",
          class: "btn-ghost",
          text: "Baca Prolog Gratis",
          onClick: () => openChapter(0),
        })
      )
    )
  );
}

function renderChapterGrid(chapters, isAdmin) {
  if (!chapters.length) {
    return el("p", { class: "reader-empty", text: "Belum ada bab yang diterbitkan." });
  }
  return el(
    "div",
    { class: "chapter-grid" },
    chapters.map((ch) => {
      const readable = isAdmin || ch.number === 0 || ch.isPublished;
      const meta =
        ch.number === 0
          ? "Pratayang"
          : ch.isPublished
            ? ch.content
              ? `${ch.wordCount} kata`
              : "Segera diisi"
            : "Draf";
      return el(
        "button",
        {
          type: "button",
          class: `chapter-tile${readable ? "" : " is-draft"}`,
          disabled: !readable,
          onClick: () => openChapter(ch.number),
        },
        el("span", { class: "chapter-num", text: ch.number === 0 ? "Prolog" : `Bab ${ch.number}` }),
        el("strong", { class: "chapter-title", text: ch.title }),
        el("span", { class: "chapter-meta", text: meta })
      );
    })
  );
}

function renderReaderView() {
  if (!state.reader) return renderRequestForm(false);
  if (state.reader.status === "rejected") return renderRequestForm(true);

  if (state.reader.status === "pending") {
    return el(
      "div",
      { class: "reader-shell" },
      renderUserHeader("Menunggu", "is-pending"),
      renderNotice(),
      el(
        "div",
        { class: "reader-status-box" },
        el("h3", { text: "Menunggu persetujuan penulis" }),
        el("p", {
          text: "Permintaan baca Anda telah masuk. Setelah penulis menyetujuinya, tekan “Periksa Status” untuk mulai membaca seluruh bab online.",
        }),
        el(
          "div",
          { class: "reader-actions" },
          el("button", {
            type: "button",
            class: "btn-solid",
            text: "Baca Prolog Sambil Menunggu",
            onClick: () => openChapter(0),
          })
        )
      )
    );
  }

  const lastSaved = storage ? Number(storage.getItem(LAST_CHAPTER_KEY)) : NaN;
  const canResume =
    Number.isInteger(lastSaved) && state.chapters.some((c) => c.number === lastSaved && c.content);

  return el(
    "div",
    { class: "reader-shell" },
    renderUserHeader("Disetujui", "is-approved"),
    renderNotice(),
    el(
      "div",
      { class: "reader-welcome" },
      el("h3", { text: "Daftar bab tersedia" }),
      canResume
        ? el("button", {
            type: "button",
            class: "btn-solid",
            text: lastSaved === 0 ? "Lanjutkan Prolog" : `Lanjutkan Bab ${lastSaved}`,
            onClick: () => openChapter(lastSaved),
          })
        : null
    ),
    renderChapterGrid(state.chapters, false)
  );
}

function renderAdminRequests() {
  const counts = {
    total: state.adminRequests.length,
    pending: state.adminRequests.filter((r) => r.status === "pending").length,
    approved: state.adminRequests.filter((r) => r.status === "approved").length,
    rejected: state.adminRequests.filter((r) => r.status === "rejected").length,
  };

  const filters = [
    { key: "all", label: `Semua (${counts.total})` },
    { key: "pending", label: `Menunggu (${counts.pending})` },
    { key: "approved", label: `Disetujui (${counts.approved})` },
    { key: "rejected", label: `Ditolak (${counts.rejected})` },
  ];

  const filtered =
    state.requestFilter === "all"
      ? state.adminRequests
      : state.adminRequests.filter((r) => r.status === state.requestFilter);

  const filterRow = el(
    "div",
    { class: "filter-row" },
    filters.map((f) =>
      el("button", {
        type: "button",
        class: `filter-chip${state.requestFilter === f.key ? " is-active" : ""}`,
        text: f.label,
        onClick: () => {
          state.requestFilter = f.key;
          render();
        },
      })
    ),
    el("button", {
      type: "button",
      class: "btn-mini filter-refresh",
      disabled: state.busy,
      text: "Muat Ulang",
      onClick: refreshReaderStatus,
    })
  );

  if (!filtered.length) {
    return el(
      "div",
      null,
      filterRow,
      el("p", {
        class: "reader-empty",
        text:
          state.requestFilter === "all"
            ? "Belum ada permintaan akses pembaca."
            : "Tidak ada permintaan pada status ini.",
      })
    );
  }

  return el(
    "div",
    null,
    filterRow,
    el(
      "div",
      { class: "req-list" },
      filtered.map((r) => {
        const confirming = state.confirmDeleteRequestId === r.id;
        return el(
          "article",
          { class: "req-card" },
          el(
            "div",
            { class: "req-top" },
            el(
              "div",
              { class: "session-identity" },
              renderAvatar(r),
              el(
                "div",
                null,
                el("strong", { class: "req-name", text: r.name }),
                el("div", { class: "req-email", text: r.email }),
                el("div", { class: "req-time", text: `Diajukan: ${formatDate(r.createdAt)}` })
              )
            ),
            el("span", { class: `status-badge is-${r.status}`, text: statusLabel(r.status) })
          ),
          r.note ? el("p", { class: "req-note", text: `“${r.note}”` }) : null,
          el(
            "div",
            { class: "req-actions" },
            r.status !== "approved"
              ? el("button", {
                  type: "button",
                  class: "btn-approve",
                  disabled: state.busy,
                  text: "Setujui",
                  onClick: () => updateReaderStatus(r.id, "approved"),
                })
              : null,
            r.status !== "rejected"
              ? el("button", {
                  type: "button",
                  class: "btn-mini",
                  disabled: state.busy,
                  text: r.status === "approved" ? "Cabut Akses" : "Tolak",
                  onClick: () => updateReaderStatus(r.id, "rejected"),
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
                    onClick: () => deleteReaderRequest(r.id),
                  }),
                  el("button", {
                    type: "button",
                    class: "btn-mini",
                    text: "Batal",
                    onClick: () => {
                      state.confirmDeleteRequestId = null;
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
                    state.confirmDeleteRequestId = r.id;
                    render();
                  },
                })
          )
        );
      })
    )
  );
}

function renderAdminChapters() {
  if (state.editingChapter !== null || state.addingChapter) {
    const nextNum = state.adminChapters.reduce((m, c) => Math.max(m, c.number), 15) + 1;
    const ch = state.addingChapter
      ? { number: nextNum, title: "", summary: "", content: "", isPublished: true }
      : state.adminChapters.find((c) => c.number === state.editingChapter);

    if (!ch) {
      state.editingChapter = null;
      state.addingChapter = false;
      return renderAdminChapters();
    }

    const confirmingDel = state.confirmDeleteChapterNum === ch.number;

    return el(
      "form",
      { class: "reader-form editor-form", onSubmit: saveChapter },
      el(
        "div",
        { class: "editor-head" },
        el("h3", {
          text: state.addingChapter
            ? "Tambah bab baru"
            : ch.number === 0
              ? "Sunting Prolog"
              : `Sunting Bab ${ch.number}`,
        }),
        el("button", {
          type: "button",
          class: "btn-mini",
          text: "← Kembali",
          onClick: () => {
            state.editingChapter = null;
            state.addingChapter = false;
            state.confirmDeleteChapterNum = null;
            render();
          },
        })
      ),
      el("input", { type: "hidden", name: "number", value: String(ch.number) }),
      el(
        "label",
        { class: "reader-field" },
        el("span", { text: "Judul bab" }),
        el("input", {
          type: "text",
          name: "title",
          required: true,
          maxlength: "140",
          value: ch.title,
          placeholder: "Masukkan judul bab",
        })
      ),
      el(
        "label",
        { class: "reader-field" },
        el("span", { text: "Ringkasan singkat (opsional)" }),
        el("input", {
          type: "text",
          name: "summary",
          maxlength: "280",
          value: ch.summary || "",
          placeholder: "Gambaran singkat bab ini",
        })
      ),
      el(
        "label",
        { class: "reader-field" },
        el("span", { text: "Isi bab (pisahkan paragraf dengan satu baris kosong)" }),
        el("textarea", {
          name: "content",
          rows: "14",
          maxlength: "200000",
          class: "editor-textarea",
          placeholder: "Tulis atau tempel naskah bab di sini...",
          text: ch.content || "",
        })
      ),
      el(
        "label",
        { class: "reader-check" },
        el("input", {
          type: "checkbox",
          name: "isPublished",
          checked: Boolean(ch.isPublished),
        }),
        el("span", { text: "Terbitkan untuk pembaca yang telah disetujui" })
      ),
      el(
        "div",
        { class: "reader-actions" },
        el("button", {
          type: "submit",
          class: "btn-solid",
          disabled: state.busy,
          text: state.busy ? "Menyimpan..." : "Simpan Bab",
        }),
        !state.addingChapter
          ? el("button", {
              type: "button",
              class: "btn-ghost",
              text: "Pratayang",
              onClick: () => openChapter(ch.number),
            })
          : null,
        !state.addingChapter && ch.number > 15
          ? confirmingDel
            ? el(
                "span",
                { class: "confirm-inline" },
                el("button", {
                  type: "button",
                  class: "btn-danger",
                  disabled: state.busy,
                  text: "Yakin Hapus Bab",
                  onClick: () => deleteChapter(ch.number),
                }),
                el("button", {
                  type: "button",
                  class: "btn-mini",
                  text: "Batal",
                  onClick: () => {
                    state.confirmDeleteChapterNum = null;
                    render();
                  },
                })
              )
            : el("button", {
                type: "button",
                class: "btn-mini btn-delete-link",
                text: "Hapus Bab",
                onClick: () => {
                  state.confirmDeleteChapterNum = ch.number;
                  render();
                },
              })
          : null
      )
    );
  }

  return el(
    "div",
    null,
    el(
      "div",
      { class: "reader-welcome" },
      el("p", {
        class: "reader-sub",
        text: "Pilih bab untuk mengisi atau menerbitkan naskah di Firestore.",
      }),
      el(
        "div",
        { class: "reader-actions" },
        state.adminChapters.length === 0
          ? el("button", {
              type: "button",
              class: "btn-ghost",
              disabled: state.busy,
              text: "Isi Daftar Bab Awal",
              onClick: initializeChapterList,
            })
          : null,
        el("button", {
          type: "button",
          class: "btn-solid",
          text: "+ Tambah Bab",
          onClick: () => {
            state.addingChapter = true;
            state.editingChapter = null;
            render();
          },
        })
      )
    ),
    state.adminChapters.length === 0
      ? el("p", {
          class: "reader-empty",
          text: "Belum ada bab di Firestore. Tekan “Isi Daftar Bab Awal” untuk menyiapkan Prolog dan Bab 1–15.",
        })
      : el(
          "div",
          { class: "admin-chapter-list" },
          state.adminChapters.map((ch) =>
            el(
              "div",
              { class: "admin-chapter-row" },
              el(
                "div",
                { class: "admin-chapter-info" },
                el("span", { class: "chapter-num", text: ch.number === 0 ? "Prolog" : `Bab ${ch.number}` }),
                el("strong", { text: ch.title }),
                el("span", {
                  class: `status-badge ${ch.isPublished ? "is-approved" : "is-pending"}`,
                  text: ch.isPublished ? "Terbit" : "Draf",
                }),
                el("span", {
                  class: "chapter-meta",
                  text: ch.content ? `${ch.wordCount} kata` : "Belum ada teks",
                })
              ),
              el(
                "div",
                { class: "admin-chapter-actions" },
                el("button", {
                  type: "button",
                  class: "btn-mini",
                  text: "Baca",
                  onClick: () => openChapter(ch.number),
                }),
                el("button", {
                  type: "button",
                  class: "btn-mini is-primary-mini",
                  text: "Sunting",
                  onClick: () => {
                    state.editingChapter = ch.number;
                    state.addingChapter = false;
                    render();
                  },
                })
              )
            )
          )
        )
  );
}

function renderAdminView() {
  const pendingCount = state.adminRequests.filter((r) => r.status === "pending").length;
  return el(
    "div",
    { class: "reader-shell is-wide" },
    renderUserHeader("Penulis / Admin", "is-approved"),
    el(
      "div",
      { class: "reader-tabs", role: "tablist" },
      el("button", {
        type: "button",
        role: "tab",
        "aria-selected": String(state.adminSection === "requests"),
        class: `reader-tab${state.adminSection === "requests" ? " is-active" : ""}`,
        text: `Permintaan Akses (${pendingCount})`,
        onClick: () => {
          state.adminSection = "requests";
          render();
        },
      }),
      el("button", {
        type: "button",
        role: "tab",
        "aria-selected": String(state.adminSection === "chapters"),
        class: `reader-tab${state.adminSection === "chapters" ? " is-active" : ""}`,
        text: "Kelola Bab Online",
        onClick: () => {
          state.adminSection = "chapters";
          render();
        },
      })
    ),
    renderNotice(),
    state.adminSection === "requests" ? renderAdminRequests() : renderAdminChapters()
  );
}

function renderModal() {
  const existing = document.getElementById("readerModal");
  if (existing) existing.remove();
  if (!state.openChapter) return;

  const ch = state.openChapter;
  const listSource = state.isAdmin ? state.adminChapters : state.chapters;
  const readableList = listSource
    .filter((c) => state.isAdmin || c.number === 0 || c.isPublished)
    .sort((a, b) => a.number - b.number);
  const idx = readableList.findIndex((c) => c.number === ch.number);
  const prevCh = idx > 0 ? readableList[idx - 1] : null;
  const nextCh = idx >= 0 && idx < readableList.length - 1 ? readableList[idx + 1] : null;

  const paragraphs = (ch.content || "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const contentNode = state.openChapterBusy
    ? el("p", { class: "reader-empty", text: "Memuat naskah..." })
    : state.openChapterError
      ? el("p", { class: "reader-notice is-err", text: state.openChapterError })
      : paragraphs.length
        ? el(
            "div",
            {
              class: `reader-prose${ch.number === 0 ? " is-prolog" : ""}`,
              style: `font-size:${state.readerFontPx}px`,
            },
            paragraphs.map((p) => el("p", { text: p }))
          )
        : el("p", { class: "reader-empty", text: "Naskah bab ini belum diisi oleh penulis." });

  const modal = el(
    "div",
    {
      id: "readerModal",
      class: "reader-modal",
      role: "dialog",
      "aria-modal": "true",
      "aria-label": ch.title,
    },
    el(
      "div",
      { class: "reader-modal-bar" },
      el("button", {
        type: "button",
        class: "btn-mini",
        text: "← Tutup",
        onClick: closeChapter,
      }),
      el(
        "div",
        { class: "reader-modal-title" },
        el("span", { text: ch.number === 0 ? "Prolog" : `Bab ${ch.number}` }),
        el("strong", { text: ch.title })
      ),
      el(
        "div",
        { class: "reader-modal-tools" },
        el("button", {
          type: "button",
          class: "btn-mini",
          "aria-label": "Perkecil huruf",
          text: "A−",
          onClick: () => {
            state.readerFontPx = Math.max(16, state.readerFontPx - 2);
            if (storage) storage.setItem(FONT_KEY, String(state.readerFontPx));
            renderModal();
          },
        }),
        el("button", {
          type: "button",
          class: "btn-mini",
          "aria-label": "Perbesar huruf",
          text: "A+",
          onClick: () => {
            state.readerFontPx = Math.min(28, state.readerFontPx + 2);
            if (storage) storage.setItem(FONT_KEY, String(state.readerFontPx));
            renderModal();
          },
        })
      )
    ),
    el(
      "div",
      { class: "reader-modal-body" },
      el(
        "article",
        { class: "reader-page" },
        el("div", { class: "tag", text: ch.number === 0 ? "Prolog" : `Bab ${ch.number}` }),
        el("h2", { text: ch.title }),
        ch.summary ? el("p", { class: "reader-page-summary", text: ch.summary }) : null,
        contentNode,
        el(
          "div",
          { class: "reader-modal-nav" },
          prevCh
            ? el("button", {
                type: "button",
                class: "btn-ghost",
                text: `← ${prevCh.number === 0 ? "Prolog" : `Bab ${prevCh.number}`}`,
                onClick: () => openChapter(prevCh.number),
              })
            : el("span"),
          nextCh
            ? el("button", {
                type: "button",
                class: "btn-solid",
                text: `${nextCh.number === 0 ? "Prolog" : `Bab ${nextCh.number}`} →`,
                onClick: () => openChapter(nextCh.number),
              })
            : el("span")
        )
      )
    )
  );

  document.body.appendChild(modal);
}

function render() {
  const mount = document.getElementById("readerApp");
  if (!mount) return;
  mount.textContent = "";

  if (!state.authReady) {
    mount.appendChild(
      el("div", { class: "reader-shell" }, el("p", { class: "reader-empty", text: "Memeriksa sesi Google..." }))
    );
    return;
  }

  let view;
  if (!state.user) view = renderSignedOut();
  else if (state.isAdmin) view = renderAdminView();
  else view = renderReaderView();
  mount.appendChild(view);
}

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && state.openChapter) {
    closeChapter();
  }
});

onAuthStateChanged(auth, async (user) => {
  state.user = user;
  state.authReady = true;
  if (user) {
    try {
      await loadReaderState();
    } catch (err) {
      setNotice("err", friendlyFirestoreMessage(err));
    }
  } else {
    state.isAdmin = false;
    state.reader = null;
    state.chapters = [];
    state.adminRequests = [];
    state.adminChapters = [];
  }
  render();
  decorateRoadmapLinks();
});

render();
