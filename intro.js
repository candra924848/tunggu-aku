(() => {
  "use strict";

  const SLIDES = [
    {
      src: "/assets/aistudio/Main_1x_8a1778f9.png",
      alt: "Dia tak punya cita-cita. Tanpa ia sadari, hidup menuntunnya dengan keras, dan banyak rintangan harus ia lewati.",
      edgeFade: true,
      fallbackLines: [
        ["Dia tak punya ", "cita-cita", "."],
        ["Tanpa ia sadari, hidup"],
        ["menuntunnya dengan ", "keras", ","],
        ["dan banyak ", "rintangan"],
        ["harus ia lewati."],
      ],
    },
    {
      src: "/assets/aistudio/Slide2_1x_15c77fd5.png",
      alt: "Di tengah kerasnya hidup, datanglah Lena. Ia memanggilnya sayang, tapi tak bisa menyebutnya pacar. Lalu, bagaimana dengan janjinya?",
      edgeFade: true,
      fallbackLines: [
        ["Di tengah kerasnya hidup,"],
        ["datanglah ", "Lena", "."],
        ["Ia memanggilnya ", "sayang", ","],
        ["tapi tak bisa menyebutnya ", "pacar", "."],
        ["Lalu, bagaimana dengan janjinya?"],
      ],
    },
    {
      src: "/assets/aistudio/Slide3_1x_c9aafcab.png",
      alt: "Sampul novel Tunggu Aku di Periode Selanjutnya karya Akimitsu — Nantikan ceritanya.",
      edgeFade: false,
      fallbackLines: [
        ["Tunggu Aku di Periode Selanjutnya"],
        ["", "Nantikan ceritanya", ""],
      ],
    },
  ];

  const DURATION_MS = 5200;
  const SESSION_KEY = "tunggu_aku_intro_seen";
  const STYLE_ID = "tunggu-aku-intro-style";
  const OVERLAY_ID = "tunggu-aku-intro-overlay";

  const prefersReducedMotion = () =>
    Boolean(
      window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );

  const safeSession = (() => {
    try {
      return window.sessionStorage;
    } catch {
      return null;
    }
  })();

  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null || v === false) continue;
        if (k === "text") node.textContent = String(v);
        else if (k === "class") node.className = String(v);
        else if (k === "style" && typeof v === "string") node.setAttribute("style", v);
        else node.setAttribute(k, v === true ? "" : String(v));
      }
    }
    for (const child of children) {
      if (child === undefined || child === null || child === false) continue;
      node.appendChild(
        typeof child === "string" ? document.createTextNode(child) : child
      );
    }
    return node;
  }

  function svgIcon(pathD, size = 20) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.9");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    path.setAttribute("d", pathD);
    svg.appendChild(path);
    return svg;
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
.ta-intro{
  --ta-bg:#171442;
  --ta-ink:#fff3d6;
  --ta-gold:#f2b270;
  --ta-muted:rgba(255,243,214,.68);
  --ta-line:rgba(255,243,214,.22);
  --ta-line-soft:rgba(255,243,214,.14);
  --ta-panel:rgba(23,20,66,.78);
  --ta-dur:${DURATION_MS}ms;
  position:fixed;
  inset:0;
  z-index:999;
  display:grid;
  grid-template-rows:auto minmax(0,1fr) auto;
  background:var(--ta-bg);
  color:var(--ta-ink);
  font-family:Poppins,system-ui,-apple-system,sans-serif;
  height:100vh;
  height:100dvh;
  width:100%;
  overflow:hidden;
  user-select:none;
  -webkit-tap-highlight-color:transparent;
  opacity:1;
  transition:opacity .38s cubic-bezier(.16,1,.3,1),transform .38s cubic-bezier(.16,1,.3,1);
}
.ta-intro.is-leaving{
  opacity:0;
  transform:scale(1.015);
  pointer-events:none;
}
.ta-intro.is-standalone{
  position:relative;
  min-height:100vh;
  min-height:100dvh;
  z-index:1;
}
.ta-intro *, .ta-intro *::before, .ta-intro *::after{box-sizing:border-box}
.ta-intro :focus-visible{
  outline:2px solid var(--ta-gold);
  outline-offset:3px;
}

/* Top bar */
.ta-top{
  position:relative;
  z-index:10;
  width:100%;
  max-width:960px;
  margin:0 auto;
  padding:calc(env(safe-area-inset-top,0px) + .9rem) clamp(1rem,3vw,1.75rem) .5rem;
  display:flex;
  flex-direction:column;
  gap:.65rem;
}
.ta-progress{
  display:grid;
  grid-template-columns:repeat(3,1fr);
  gap:8px;
  width:100%;
}
.ta-seg{
  appearance:none;
  background:transparent;
  border:0;
  padding:10px 0;
  margin:-8px 0;
  cursor:pointer;
  display:flex;
  align-items:center;
}
.ta-seg-track{
  position:relative;
  width:100%;
  height:2px;
  background:rgba(255,243,214,.24);
  overflow:hidden;
  border-radius:2px;
}
.ta-seg-fill{
  position:absolute;
  inset:0;
  background:var(--ta-gold);
  transform-origin:left center;
  transform:scaleX(0);
}
.ta-seg.is-done .ta-seg-fill{transform:scaleX(1)}
.ta-seg.is-active .ta-seg-fill{
  transform:scaleX(1);
  transition:transform var(--ta-dur) linear;
}
.ta-seg.is-active.is-static .ta-seg-fill{
  transform:scaleX(1);
  transition:none;
}
.ta-seg.is-active.is-reset .ta-seg-fill{
  transform:scaleX(0);
  transition:none;
}
.ta-seg.is-active.is-paused .ta-seg-fill{
  transition-property:none;
}
.ta-meta-row{
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:1rem;
  min-height:44px;
}
.ta-brand-meta{
  display:flex;
  align-items:center;
  gap:.55rem;
  min-width:0;
  font-size:.78rem;
  letter-spacing:.02em;
  color:var(--ta-muted);
  white-space:nowrap;
}
.ta-brand-meta strong{
  font-weight:500;
  color:var(--ta-ink);
  overflow:hidden;
  text-overflow:ellipsis;
}
.ta-top-actions{
  display:flex;
  align-items:center;
  gap:.4rem;
  flex:0 0 auto;
}
.ta-icon-btn{
  appearance:none;
  min-width:44px;
  min-height:44px;
  padding:0 .85rem;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:.4rem;
  background:transparent;
  border:1px solid transparent;
  border-radius:999px;
  color:var(--ta-ink);
  font:inherit;
  font-size:.82rem;
  font-weight:500;
  white-space:nowrap;
  cursor:pointer;
  text-decoration:none;
  transition:background-color .18s ease,border-color .18s ease,color .18s ease;
}
.ta-icon-btn:hover{
  background:rgba(255,243,214,.09);
  border-color:var(--ta-line-soft);
}
.ta-icon-btn.is-square{
  width:44px;
  padding:0;
}

/* Main stage */
.ta-stage{
  position:relative;
  display:flex;
  align-items:center;
  justify-content:center;
  width:100%;
  min-height:0;
  padding:.25rem clamp(0rem,3vw,4.5rem);
  touch-action:pan-y;
}
.ta-viewport{
  position:relative;
  width:100%;
  height:100%;
  max-width:720px;
  display:flex;
  align-items:center;
  justify-content:center;
}
.ta-slide{
  position:absolute;
  inset:0;
  margin:0;
  display:flex;
  align-items:center;
  justify-content:center;
  opacity:0;
  transform:translate3d(28px,0,0) scale(.985);
  pointer-events:none;
  transition:opacity .48s cubic-bezier(.16,1,.3,1),transform .48s cubic-bezier(.16,1,.3,1);
  will-change:transform,opacity;
}
.ta-slide.is-before{
  transform:translate3d(-28px,0,0) scale(.985);
}
.ta-slide.is-active{
  opacity:1;
  transform:translate3d(0,0,0) scale(1);
  pointer-events:auto;
  z-index:2;
}
.ta-slide img{
  display:block;
  max-width:100%;
  max-height:100%;
  width:auto;
  height:auto;
  object-fit:contain;
  object-position:center center;
  border-radius:0;
  pointer-events:none;
}
@media (min-width:640px){
  .ta-slide.has-edge-fade img{
    -webkit-mask-image:linear-gradient(to right,transparent 0%,black 7%,black 93%,transparent 100%);
    mask-image:linear-gradient(to right,transparent 0%,black 7%,black 93%,transparent 100%);
  }
}
.ta-fallback{
  display:none;
  max-width:26rem;
  padding:2rem 1.5rem;
  text-align:center;
  font-family:"Crimson Text",Georgia,serif;
  font-size:clamp(1.5rem,4.5vw,2.15rem);
  font-weight:600;
  line-height:1.35;
  color:var(--ta-ink);
}
.ta-fallback .ta-hl{color:var(--ta-gold)}
.ta-slide.is-error img{display:none}
.ta-slide.is-error .ta-fallback{display:block}

/* Side arrows (desktop & tablet) */
.ta-arrow{
  position:absolute;
  top:50%;
  transform:translateY(-50%);
  z-index:8;
  appearance:none;
  width:48px;
  height:48px;
  border-radius:50%;
  border:1px solid var(--ta-line);
  background:var(--ta-panel);
  color:var(--ta-ink);
  display:grid;
  place-items:center;
  cursor:pointer;
  transition:background-color .18s ease,border-color .18s ease,transform .18s ease,opacity .18s ease;
}
.ta-arrow:hover:not(:disabled){
  background:rgba(255,243,214,.14);
  border-color:rgba(255,243,214,.42);
  transform:translateY(-50%) scale(1.04);
}
.ta-arrow:disabled{
  opacity:.25;
  cursor:default;
}
.ta-arrow-prev{left:clamp(.75rem,3vw,2rem)}
.ta-arrow-next{right:clamp(.75rem,3vw,2rem)}
@media (max-width:719px){
  .ta-arrow{display:none}
}

/* Bottom bar */
.ta-bottom{
  position:relative;
  z-index:10;
  width:100%;
  max-width:960px;
  margin:0 auto;
  padding:.65rem clamp(1rem,3vw,1.75rem) calc(env(safe-area-inset-bottom,0px) + 1rem);
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:.75rem;
  min-height:70px;
}
.ta-hint{
  font-size:.82rem;
  color:var(--ta-muted);
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
}
.ta-cta-row{
  display:flex;
  align-items:center;
  justify-content:flex-end;
  gap:.65rem;
  flex-wrap:wrap;
  margin-left:auto;
}
.ta-cta-row.is-final{
  width:100%;
  justify-content:center;
  margin-left:0;
}
.ta-btn{
  appearance:none;
  min-height:44px;
  padding:.65rem 1.35rem;
  border-radius:999px;
  border:1px solid var(--ta-line);
  background:transparent;
  color:var(--ta-ink);
  font:inherit;
  font-size:.86rem;
  font-weight:500;
  text-decoration:none;
  white-space:nowrap;
  flex-shrink:0;
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:.45rem;
  cursor:pointer;
  transition:background-color .18s ease,border-color .18s ease,color .18s ease,transform .18s ease;
}
.ta-btn:hover{
  background:rgba(255,243,214,.1);
  border-color:rgba(255,243,214,.42);
}
.ta-btn.is-primary{
  background:var(--ta-ink);
  border-color:var(--ta-ink);
  color:#171442;
}
.ta-btn.is-primary:hover{
  background:#ffe9bb;
  border-color:#ffe9bb;
}
.ta-btn.is-accent{
  background:var(--ta-gold);
  border-color:var(--ta-gold);
  color:#171442;
}
.ta-btn.is-accent:hover{
  background:#f7c58f;
  border-color:#f7c58f;
}
.ta-legal{
  width:100%;
  margin:.25rem 0 0;
  text-align:center;
  font-size:.72rem;
  line-height:1.45;
  color:rgba(255,243,214,.6);
}

@media (max-width:520px){
  .ta-hint{display:none}
  .ta-cta-row{
    width:100%;
    justify-content:space-between;
  }
  .ta-cta-row.is-final{
    justify-content:center;
  }
  .ta-btn{padding:.65rem 1.1rem;font-size:.84rem}
  .ta-brand-meta strong{max-width:11rem}
}

@media (prefers-reduced-motion:reduce){
  .ta-intro,.ta-slide,.ta-seg-fill,.ta-btn,.ta-arrow{transition:none!important}
}

/* Pre-hide body scroll while intro overlay is open */
html.ta-intro-lock, html.ta-intro-lock body{overflow:hidden}
`;
    document.head.appendChild(style);
  }

  function buildFallback(lines) {
    const wrap = el("div", { class: "ta-fallback" });
    lines.forEach((parts) => {
      const p = el("div");
      parts.forEach((part, idx) => {
        if (idx === 1) p.appendChild(el("span", { class: "ta-hl", text: part }));
        else if (part) p.appendChild(document.createTextNode(part));
      });
      wrap.appendChild(p);
    });
    return wrap;
  }

  function createIntro({ standalone = false, container = null, onDismiss = null } = {}) {
    injectStyles();

    const reduced = prefersReducedMotion();
    let index = 0;
    let paused = reduced;
    let timer = null;
    let startedAt = 0;
    let remainingMs = DURATION_MS;
    let destroyed = false;

    const root = el("section", {
      class: `ta-intro${standalone ? " is-standalone" : ""}`,
      id: standalone ? "ta-ad-page" : OVERLAY_ID,
      role: standalone ? "region" : "dialog",
      "aria-modal": standalone ? undefined : "true",
      "aria-roledescription": "carousel",
      "aria-label": "Iklan novel Tunggu Aku di Periode Selanjutnya",
    });

    // Progress segments
    const segButtons = [];
    const progressEl = el("div", { class: "ta-progress", role: "tablist", "aria-label": "Pilih slide" });
    SLIDES.forEach((_, i) => {
      const btn = el(
        "button",
        {
          type: "button",
          class: "ta-seg",
          role: "tab",
          "aria-label": `Slide ${i + 1} dari ${SLIDES.length}`,
          "aria-selected": String(i === 0),
        },
        el("span", { class: "ta-seg-track" }, el("span", { class: "ta-seg-fill" }))
      );
      btn.addEventListener("click", () => goTo(i, true));
      segButtons.push(btn);
      progressEl.appendChild(btn);
    });

    const counterEl = el("span", { text: `1 / ${SLIDES.length}` });
    const pauseBtn = el("button", {
      type: "button",
      class: "ta-icon-btn is-square",
      "aria-label": paused ? "Putar otomatis" : "Jeda slide",
      "aria-pressed": String(paused),
      title: paused ? "Putar otomatis" : "Jeda slide",
    });

    const skipControl = standalone
      ? el("a", { class: "ta-icon-btn", href: "/", text: "Lewati" })
      : el("button", { type: "button", class: "ta-icon-btn", text: "Lewati" });

    if (!standalone) {
      skipControl.addEventListener("click", dismiss);
    }

    const topBar = el(
      "header",
      { class: "ta-top" },
      progressEl,
      el(
        "div",
        { class: "ta-meta-row" },
        el(
          "div",
          { class: "ta-brand-meta" },
          el("strong", { text: "Tunggu Aku di Periode Selanjutnya" }),
          el("span", { "aria-hidden": "true", text: "·" }),
          counterEl
        ),
        el("div", { class: "ta-top-actions" }, pauseBtn, skipControl)
      )
    );

    // Stage & slides
    const slideNodes = SLIDES.map((s, i) => {
      const img = el("img", {
        src: s.src,
        alt: s.alt,
        decoding: i === 0 ? "sync" : "async",
        loading: "eager",
        referrerpolicy: "no-referrer",
        draggable: "false",
      });
      const fig = el(
        "figure",
        {
          class: `ta-slide${s.edgeFade ? " has-edge-fade" : ""}`,
          "aria-hidden": String(i !== 0),
        },
        img,
        buildFallback(s.fallbackLines)
      );
      img.addEventListener("error", () => fig.classList.add("is-error"));
      return fig;
    });

    const viewport = el("div", { class: "ta-viewport" }, ...slideNodes);

    const prevArrow = el(
      "button",
      {
        type: "button",
        class: "ta-arrow ta-arrow-prev",
        "aria-label": "Slide sebelumnya",
      },
      svgIcon("M15 18l-6-6 6-6", 22)
    );
    const nextArrow = el(
      "button",
      {
        type: "button",
        class: "ta-arrow ta-arrow-next",
        "aria-label": "Slide berikutnya",
      },
      svgIcon("M9 18l6-6-6-6", 22)
    );

    prevArrow.addEventListener("click", () => goTo(index - 1, true));
    nextArrow.addEventListener("click", () => goTo(index + 1, true));

    const stage = el("div", { class: "ta-stage" }, prevArrow, viewport, nextArrow);

    // Bottom bar
    const hintEl = el("div", { class: "ta-hint" });
    const ctaRow = el("div", { class: "ta-cta-row" });
    const legalEl = el("p", {
      class: "ta-legal",
      text: "© 2026 Akimitsu (Chandra Purna Irawan) · Dilindungi UU No. 28/2014 · Dilarang mencuri, menyalin, atau menjiplak.",
    });
    legalEl.hidden = true;
    const bottomBar = el("footer", { class: "ta-bottom", style: "flex-wrap:wrap" }, hintEl, ctaRow, legalEl);

    root.appendChild(topBar);
    root.appendChild(stage);
    root.appendChild(bottomBar);

    function clearTimer() {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    }

    function syncPauseIcon() {
      while (pauseBtn.firstChild) pauseBtn.removeChild(pauseBtn.firstChild);
      pauseBtn.appendChild(
        paused
          ? svgIcon("M8 5l11 7-11 7V5z", 18)
          : svgIcon("M9 5v14M15 5v14", 18)
      );
      const label = paused ? "Putar otomatis" : "Jeda slide";
      pauseBtn.setAttribute("aria-label", label);
      pauseBtn.setAttribute("title", label);
      pauseBtn.setAttribute("aria-pressed", String(paused));
    }

    function scheduleAuto(duration) {
      clearTimer();
      if (destroyed || paused || index >= SLIDES.length - 1 || reduced) return;
      startedAt = Date.now();
      remainingMs = duration;
      timer = setTimeout(() => {
        if (!destroyed && !paused && index < SLIDES.length - 1) {
          goTo(index + 1, false);
        }
      }, duration);
    }

    function updateProgress(resetAnim = false) {
      segButtons.forEach((btn, i) => {
        btn.classList.remove("is-done", "is-active", "is-static", "is-reset", "is-paused");
        btn.setAttribute("aria-selected", String(i === index));
        const fill = btn.querySelector(".ta-seg-fill");
        if (fill) fill.style.transitionDuration = "";
        if (i < index) {
          btn.classList.add("is-done");
        } else if (i === index) {
          if (index === SLIDES.length - 1 || paused || reduced) {
            btn.classList.add("is-active", "is-static");
          } else if (resetAnim) {
            btn.classList.add("is-active", "is-reset");
            void btn.offsetWidth;
            btn.classList.remove("is-reset");
            if (fill) fill.style.transitionDuration = `${DURATION_MS}ms`;
          } else {
            btn.classList.add("is-active");
          }
        }
      });
    }

    function renderBottom() {
      while (ctaRow.firstChild) ctaRow.removeChild(ctaRow.firstChild);
      const isLast = index === SLIDES.length - 1;
      ctaRow.classList.toggle("is-final", isLast);

      if (isLast) {
        hintEl.textContent = "";
        const replayBtn = el("button", {
          type: "button",
          class: "ta-btn",
          text: "Putar Ulang",
        });
        replayBtn.addEventListener("click", () => {
          paused = reduced;
          syncPauseIcon();
          goTo(0, false);
        });

        const enterBtn = standalone
          ? el("a", {
              class: "ta-btn is-accent",
              href: "/",
              text: "Masuk ke Beranda",
            })
          : el("button", {
              type: "button",
              class: "ta-btn is-accent",
              text: "Jelajahi Beranda",
            });
        if (!standalone) {
          enterBtn.addEventListener("click", dismiss);
        }

        const buyBtn = el("a", {
          class: "ta-btn",
          href: "/beli",
          text: "Beli Novel",
        });

        ctaRow.appendChild(enterBtn);
        ctaRow.appendChild(buyBtn);
        ctaRow.appendChild(replayBtn);
        legalEl.hidden = false;
      } else {
        legalEl.hidden = true;
        hintEl.textContent =
          index === 0
            ? "Geser layar atau tekan Selanjutnya"
            : "Satu slide lagi menuju sampul novel";

        const backBtn = el("button", {
          type: "button",
          class: "ta-btn",
          text: "Sebelumnya",
        });
        backBtn.style.visibility = index === 0 ? "hidden" : "visible";
        backBtn.disabled = index === 0;
        backBtn.addEventListener("click", () => goTo(index - 1, true));

        const nextBtn = el("button", {
          type: "button",
          class: "ta-btn is-primary",
          text: index === SLIDES.length - 2 ? "Lihat Sampul →" : "Selanjutnya →",
        });
        nextBtn.addEventListener("click", () => goTo(index + 1, true));

        ctaRow.appendChild(backBtn);
        ctaRow.appendChild(nextBtn);
      }
    }

    function goTo(target, fromUser) {
      const clamped = Math.max(0, Math.min(SLIDES.length - 1, target));
      index = clamped;
      counterEl.textContent = `${index + 1} / ${SLIDES.length}`;

      slideNodes.forEach((node, i) => {
        node.classList.remove("is-active", "is-before");
        if (i === index) {
          node.classList.add("is-active");
          node.setAttribute("aria-hidden", "false");
        } else {
          if (i < index) node.classList.add("is-before");
          node.setAttribute("aria-hidden", "true");
        }
      });

      prevArrow.disabled = index === 0;
      nextArrow.disabled = index === SLIDES.length - 1;

      if (fromUser && index === SLIDES.length - 1) {
        clearTimer();
      }

      remainingMs = DURATION_MS;
      renderBottom();
      updateProgress(true);
      scheduleAuto(DURATION_MS);
    }

    function togglePause() {
      if (index === SLIDES.length - 1) {
        paused = false;
        syncPauseIcon();
        goTo(0, false);
        return;
      }
      paused = !paused;
      syncPauseIcon();
      if (paused) {
        const elapsed = Date.now() - startedAt;
        remainingMs = Math.max(400, remainingMs - elapsed);
        clearTimer();
        updateProgress(false);
      } else {
        updateProgress(true);
        scheduleAuto(DURATION_MS);
      }
    }

    pauseBtn.addEventListener("click", togglePause);

    // Swipe & tap navigation on the stage
    let touchStartX = null;
    let touchStartY = null;
    let touchStartTime = 0;

    stage.addEventListener(
      "touchstart",
      (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartTime = Date.now();
      },
      { passive: true }
    );

    stage.addEventListener(
      "touchend",
      (e) => {
        if (touchStartX === null || !e.changedTouches || !e.changedTouches.length) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        const dt = Date.now() - touchStartTime;
        touchStartX = null;
        touchStartY = null;

        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.2) {
          if (dx < 0 && index < SLIDES.length - 1) goTo(index + 1, true);
          else if (dx > 0 && index > 0) goTo(index - 1, true);
        } else if (Math.abs(dx) < 12 && Math.abs(dy) < 12 && dt < 280) {
          if (e.target.closest("button, a")) return;
          const rect = stage.getBoundingClientRect();
          const relX = (e.changedTouches[0].clientX - rect.left) / rect.width;
          if (relX < 0.28 && index > 0) goTo(index - 1, true);
          else if (relX >= 0.28 && index < SLIDES.length - 1) goTo(index + 1, true);
        }
      },
      { passive: true }
    );

    // Desktop click navigation on the stage image area
    viewport.addEventListener("click", (e) => {
      if (e.target.closest("button, a")) return;
      const rect = viewport.getBoundingClientRect();
      const relX = (e.clientX - rect.left) / rect.width;
      if (relX < 0.28 && index > 0) goTo(index - 1, true);
      else if (relX >= 0.28 && index < SLIDES.length - 1) goTo(index + 1, true);
    });

    function onKeyDown(e) {
      if (destroyed) return;
      if (e.key === "ArrowRight") {
        if (index < SLIDES.length - 1) {
          e.preventDefault();
          goTo(index + 1, true);
        }
      } else if (e.key === "ArrowLeft") {
        if (index > 0) {
          e.preventDefault();
          goTo(index - 1, true);
        }
      } else if (e.key === " " && !e.target.closest("button, a")) {
        e.preventDefault();
        togglePause();
      } else if (e.key === "Escape" && !standalone) {
        e.preventDefault();
        dismiss();
      }
    }

    document.addEventListener("keydown", onKeyDown);

    function dismiss() {
      if (destroyed) return;
      destroyed = true;
      clearTimer();
      document.removeEventListener("keydown", onKeyDown);
      if (safeSession) {
        try {
          safeSession.setItem(SESSION_KEY, "1");
        } catch {}
      }
      document.documentElement.classList.remove("ta-intro-lock", "ta-intro-pending");
      root.classList.add("is-leaving");
      setTimeout(() => {
        if (root.parentNode) root.parentNode.removeChild(root);
        if (typeof onDismiss === "function") onDismiss();
      }, reduced ? 0 : 380);
    }

    if (standalone && container) {
      container.innerHTML = "";
      container.appendChild(root);
    } else {
      const existing = document.getElementById(OVERLAY_ID);
      if (existing && existing.parentNode) existing.parentNode.removeChild(existing);
      document.documentElement.classList.add("ta-intro-lock");
      document.body.appendChild(root);
      document.documentElement.classList.remove("ta-intro-pending");
    }

    syncPauseIcon();
    goTo(0, false);

    return { dismiss, goTo };
  }

  window.openNovelIntro = function openNovelIntro() {
    createIntro({ standalone: false });
  };

  function boot() {
    const adRoot = document.getElementById("ad-root");
    if (adRoot) {
      createIntro({ standalone: true, container: adRoot });
      return;
    }

    const params = new URLSearchParams(window.location.search);
    const forceAd = params.get("iklan") === "1";
    const alreadySeen = safeSession ? safeSession.getItem(SESSION_KEY) === "1" : false;

    if (forceAd || !alreadySeen) {
      createIntro({ standalone: false });
    } else {
      document.documentElement.classList.remove("ta-intro-pending");
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
