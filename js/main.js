/* ==========================================================
   Denise Ventura — interactions & generative motion
   No dependencies.
   ========================================================== */
(() => {
  "use strict";

  document.documentElement.classList.add("js");
  requestAnimationFrame(() => document.body.classList.add("loaded"));
  { const tk = document.getElementById("tk"); if (tk) tk.innerHTML += tk.innerHTML; }


  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Seeded RNG ---------- */
  const rng = (seed) => () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ---------- 3D Perlin noise ---------- */
  const perm = new Uint8Array(512);
  {
    const r = rng(1979), p = [...Array(256).keys()];
    for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  }
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const grad = (h, x, y, z) => {
    h &= 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
    return ((h & 1) ? -u : u) + ((h & 2) ? -v : v);
  };
  function noise(x, y, z) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = fade(x), v = fade(y), w = fade(z);
    const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z;
    const B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
    return lerp(
      lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u),
           lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
      lerp(lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u),
           lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v),
      w);
  }

  /* ---------- Render loop: only draws visible canvases ---------- */
  const renderers = new Set();
  function makeCanvas(canvas, draw, { dpr = DPR } = {}) {
    const ctx = canvas.getContext("2d");
    const s = { canvas, ctx, w: 0, h: 0, dpr, visible: false, draw };
    const ro = new ResizeObserver(() => {
      const r = canvas.getBoundingClientRect();
      s.w = r.width; s.h = r.height;
      canvas.width = Math.max(1, Math.round(s.w * dpr));
      canvas.height = Math.max(1, Math.round(s.h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (s.onResize) s.onResize(s);
      if (reduce && s.w) draw(s, 12, 16);
    });
    ro.observe(canvas);
    new IntersectionObserver(([e]) => { s.visible = e.isIntersecting; }, { rootMargin: "80px" }).observe(canvas);
    renderers.add(s);
    return s;
  }
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(64, now - last); last = now;
    const t = now / 1000;
    for (const s of renderers) if (s.visible && s.w) s.draw(s, t, dt);
    requestAnimationFrame(frame);
  }
  if (!reduce) requestAnimationFrame(frame);

  /* ==========================================================
     HERO — live topographic contour field (marching squares),
     as in the "Denise Sharp Design" version
     ========================================================== */
  const hero = $(".hero");
  const heroCanvas = $(".hero-canvas");
  const mouse = { x: 0.68, y: 0.42, tx: 0.68, ty: 0.42, a: 0, ta: 0 };
  const latEl = $("[data-lat]"), lonEl = $("[data-lon]");

  hero.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    const r = hero.getBoundingClientRect();
    mouse.tx = (e.clientX - r.left) / r.width;
    mouse.ty = (e.clientY - r.top) / r.height;
    mouse.ta = 1;
    hero.classList.add("is-hover");
    hero.style.setProperty("--mx", `${e.clientX - r.left}px`);
    hero.style.setProperty("--my", `${e.clientY - r.top}px`);
    const lat = 38.7223 + (0.5 - mouse.ty) * 0.18;
    const lon = 9.1393 - (mouse.tx - 0.5) * 0.32;
    latEl.textContent = `${lat.toFixed(4)}°N`;
    lonEl.textContent = `${String(lon.toFixed(4)).padStart(7, "0")}°W`;
  });
  hero.addEventListener("pointerleave", () => { mouse.ta = 0; hero.classList.remove("is-hover"); });

  // marching-squares segment table: edges 0=top 1=right 2=bottom 3=left
  const MS = [[], [[3, 2]], [[2, 1]], [[3, 1]], [[0, 1]], [[0, 1], [3, 2]], [[0, 2]], [[0, 3]],
              [[0, 3]], [[0, 2]], [[0, 3], [2, 1]], [[0, 1]], [[3, 1]], [[2, 1]], [[3, 2]], []];
  let field = null, cols = 0, rows = 0, acc = 1e9;
  makeCanvas(heroCanvas, (s, t, dt) => {
    acc += dt;
    if (acc < 33) return; // ~30fps is plenty for a slow field
    acc = 0;
    const { ctx, w, h } = s;
    const small = w < 700;
    const cs = small ? 12 : 11;
    const nc = Math.ceil(w / cs) + 1, nr = Math.ceil(h / cs) + 1;
    if (nc !== cols || nr !== rows) { cols = nc; rows = nr; field = new Float32Array(cols * rows); }

    mouse.x += (mouse.tx - mouse.x) * 0.14;
    mouse.y += (mouse.ty - mouse.y) * 0.14;
    mouse.a += (mouse.ta - mouse.a) * 0.08;

    const sc = small ? 0.0042 : 0.0024;
    const tt = t * 0.045;
    const mx = mouse.x * w, my = mouse.y * h;
    const mr = Math.pow(Math.min(w, h) * 0.2, 2);
    for (let j = 0; j < rows; j++) {
      const y = j * cs;
      for (let i = 0; i < cols; i++) {
        const x = i * cs;
        let v = noise(x * sc + tt * 0.7, y * sc - tt * 0.2, tt) * 0.78
              + noise(x * sc * 2.4 + 31, y * sc * 2.4, tt * 1.6 + 7) * 0.22;
        if (mouse.a > 0.01) {
          const dx = x - mx, dy = y - my;
          v += mouse.a * 0.5 * Math.exp(-(dx * dx + dy * dy) / mr);
        }
        field[j * cols + i] = v;
      }
    }

    ctx.clearRect(0, 0, w, h);
    const L0 = -0.52, step = 0.058, NL = 21;
    for (let l = 0; l < NL; l++) {
      const L = L0 + l * step;
      const hot = L > 0.44;
      const major = l % 4 === 0;
      ctx.beginPath();
      for (let j = 0; j < rows - 1; j++) {
        const y0 = j * cs;
        for (let i = 0; i < cols - 1; i++) {
          const k = j * cols + i;
          const a = field[k], b = field[k + 1], c = field[k + cols + 1], d = field[k + cols];
          const idx = (a > L ? 8 : 0) | (b > L ? 4 : 0) | (c > L ? 2 : 0) | (d > L ? 1 : 0);
          if (idx === 0 || idx === 15) continue;
          const x0 = i * cs;
          const segs = MS[idx];
          for (let q = 0; q < segs.length; q++) {
            const sg = segs[q];
            for (let e = 0; e < 2; e++) {
              let px, py;
              switch (sg[e]) {
                case 0: px = x0 + ((L - a) / (b - a)) * cs; py = y0; break;
                case 1: px = x0 + cs; py = y0 + ((L - b) / (c - b)) * cs; break;
                case 2: px = x0 + ((L - d) / (c - d)) * cs; py = y0 + cs; break;
                default: px = x0; py = y0 + ((L - a) / (d - a)) * cs;
              }
              if (e === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
            }
          }
        }
      }
      if (hot) {
        ctx.strokeStyle = `rgba(255,59,46,${0.5 + (L - 0.44) * 1.6})`;
        ctx.lineWidth = 1.1;
      } else {
        ctx.strokeStyle = major ? "rgba(236,235,230,0.34)" : "rgba(236,235,230,0.13)";
        ctx.lineWidth = major ? 1 : 0.8;
      }
      ctx.stroke();
    }

    // survey grid ticks
    ctx.fillStyle = "rgba(236,235,230,0.22)";
    const g = small ? 64 : 96;
    for (let y = g; y < h; y += g) for (let x = g; x < w; x += g) ctx.fillRect(x - 0.5, y - 3, 1, 6), ctx.fillRect(x - 3, y - 0.5, 6, 1);
  }, { dpr: Math.min(DPR, 1.5) });

  /* ==========================================================
     TEXT: word-split reveals + scramble labels
     ========================================================== */
  function split(el) {
    let i = 0;
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 3) {
          const frag = document.createDocumentFragment();
          n.textContent.split(/(\s+)/).forEach((part) => {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(" ")); return; }
            const o = document.createElement("span"); o.className = "w";
            const inner = document.createElement("span"); inner.textContent = part;
            inner.style.setProperty("--i", i++);
            o.appendChild(inner); frag.appendChild(o);
          });
          n.replaceWith(frag);
        } else if (n.nodeType === 1 && n.tagName !== "BR") walk(n);
      });
    };
    walk(el);
  }
  $$("[data-split]").forEach(split);
  $$(".statement, .panel .h2, .mega").forEach((el) => { split(el); el.setAttribute("data-split", ""); });

  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>_#+";
  function scramble(el) {
    if (reduce) return;
    const final = el.dataset.final || (el.dataset.final = el.textContent);
    const total = 22;
    let f = 0;
    const tick = () => {
      const p = f / total;
      let out = "";
      for (let k = 0; k < final.length; k++) {
        const ch = final[k];
        out += ch === " " || k / final.length < p ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (f++ < total) requestAnimationFrame(tick); else el.textContent = final;
    };
    tick();
  }

  // stagger indices for grouped children
  $$(".cells, .tl-list").forEach((list) => [...list.children].forEach((li, k) => li.style.setProperty("--k", k)));
  $$(".skills li").forEach((li, k) => li.style.setProperty("--d", `${k * 0.08}s`));
  $$(".hero-foot [data-reveal]").forEach((el, k) => el.style.setProperty("--d", `${0.55 + k * 0.12}s`));
  $(".hero-title").style.setProperty("--d", "0.15s");

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      e.target.classList.add("in");
      if (e.target.hasAttribute("data-scramble")) scramble(e.target);
      io.unobserve(e.target);
    });
  }, { threshold: 0.15, rootMargin: "0px 0px -6% 0px" });
  $$("[data-reveal], [data-split], [data-scramble], .timeline").forEach((el) => io.observe(el));

  /* ==========================================================
     HOW — pinned horizontal scroll (desktop) / swipe (mobile)
     ========================================================== */
  const how = $(".how");
  const track = $(".how-track");
  const panels = $$("[data-panel]", track);
  const bars = $$(".how-bars i");
  const countEl = $("[data-count]");
  const [prevBtn, nextBtn] = $$(".arrow-btn");
  const N = panels.length;
  const mqDesk = matchMedia("(min-width: 901px)");
  let howP = 0, current = -1;

  const setVW = () => document.documentElement.style.setProperty("--vw", `${document.documentElement.clientWidth}px`);
  setVW();

  function setActive(idx, pos = idx) {
    bars.forEach((b, i) => b.style.setProperty("--f", clamp(pos - i + 1, 0, 1).toFixed(3)));
    if (idx !== current) {
      current = idx;
      countEl.textContent = String(idx + 1).padStart(2, "0");
      prevBtn.disabled = idx === 0;
      nextBtn.disabled = idx === N - 1;
      panels[idx].classList.add("in");
      $$("[data-split]", panels[idx]).forEach((el) => el.classList.add("in"));
    }
  }

  /* Scroll map for the pinned panels. Scrolling the page first reveals any part of a panel that is
     taller than the screen (short phones, enlarged text), then slides sideways to the next panel. */
  let overs = [], howTotal = 0;
  function layoutHow() {
    panels.forEach((p) => { p.scrollTop = 0; });
    overs = panels.map((p) => Math.max(0, p.scrollHeight - p.clientHeight));
    const vh = innerHeight;
    howTotal = overs.reduce((a, b) => a + b, 0) + (N - 1) * vh;
    how.style.height = `${vh + howTotal}px`;
  }
  const panelStart = (i) => { let d = 0; for (let j = 0; j < i; j++) d += overs[j] + innerHeight; return d; };

  function updateHow() {
    const r = how.getBoundingClientRect();
    let d = clamp(-r.top, 0, howTotal);
    const vh = innerHeight;
    let pos = N - 1;
    for (let i = 0; i < N; i++) {
      if (d <= overs[i]) { panels[i].scrollTop = d; pos = i; for (let j = i + 1; j < N; j++) panels[j].scrollTop = 0; break; }
      panels[i].scrollTop = overs[i];
      d -= overs[i];
      if (i === N - 1) break;
      if (d <= vh) { pos = i + d / vh; for (let j = i + 1; j < N; j++) panels[j].scrollTop = 0; break; }
      d -= vh;
    }
    panels.forEach((p, i) => { p.classList.toggle("is-scrolled", p.scrollTop > 2); p.classList.toggle("has-more", p.scrollTop < overs[i] - 2); });
    howP = pos / (N - 1);
    const vw = document.documentElement.clientWidth;
    track.style.transform = `translate3d(${-pos * vw}px,0,0)`;
    const idx = clamp(Math.round(pos), 0, N - 1);
    setActive(idx, pos);
    panels.forEach((p, i) => {
      if (pos > i - 0.6) p.classList.add("in");
      if (!reduce) p.style.setProperty("--par", `${(i - pos) * 18}vw`);
    });
  }

  /* Phones and tablets use the same pinned scroll as desktop (no swipe carousel) */

  function go(dir) {
    const target = clamp(current + dir, 0, N - 1);
    const top = how.getBoundingClientRect().top + scrollY;
    scrollTo({ top: top + panelStart(target) + 1, behavior: reduce ? "auto" : "smooth" });
  }
  prevBtn.addEventListener("click", () => go(-1));
  nextBtn.addEventListener("click", () => go(1));
  how.addEventListener("keydown", (e) => {
    if (e.key === "ArrowRight") { go(1); e.preventDefault(); }
    if (e.key === "ArrowLeft") { go(-1); e.preventDefault(); }
  });
  mqDesk.addEventListener("change", () => onScroll());

  /* ==========================================================
     Timeline progress, nav state, scroll progress
     ========================================================== */
  const nav = $(".nav");
  const altEl = $(".alt"), altVal = $("[data-alt]");
  const timeline = $(".timeline");
  const tlItems = $$(".tl-list li");
  const isVertical = () => !mqDesk.matches;

  function updateTimeline() {
    const r = timeline.getBoundingClientRect();
    let p;
    if (isVertical()) p = clamp((innerHeight * 0.7 - r.top) / r.height, 0, 1);
    else p = clamp((innerHeight * 0.88 - r.top) / (innerHeight * 0.5), 0, 1);
    timeline.style.setProperty("--p", p.toFixed(4));
    const n = tlItems.length;
    tlItems.forEach((li, i) => li.classList.toggle("on", p >= (i / (n - 1)) * 0.98 + 0.01));
  }

  let ticking = false;
  function onScroll() {
    ticking = false;
    const y = scrollY;
    nav.classList.toggle("is-scrolled", y > 24);
    const max = document.documentElement.scrollHeight - innerHeight;
    const sp = max > 0 ? y / max : 0;
    nav.style.setProperty("--sp", sp.toFixed(4));
    altEl.style.setProperty("--ap", sp.toFixed(4));
    const km = 408 * Math.pow(1 - sp, 3);
    altVal.textContent = km >= 10 ? `${Math.round(km)} km` : km >= 1 ? `${km.toFixed(1)} km` : `${Math.round(km * 1000)} m`;
    altEl.classList.toggle("on", y > innerHeight * 0.5);
    updateHow();
    updateTimeline();
  }
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });
  addEventListener("resize", () => { setVW(); layoutHow(); onScroll(); fitWordmark(); });
  layoutHow();
  if (document.fonts) document.fonts.ready.then(() => { layoutHow(); onScroll(); });
  onScroll();
  if (current < 0) setActive(0);

  /* ==========================================================
     Clock (Lisbon)
     ========================================================== */
  const clockEl = $("[data-clock]");
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
  const tickClock = () => { const t = fmt.format(new Date()); clockEl.innerHTML = `${t.slice(0, 5)}<span class="sec">${t.slice(5)}</span>`; };
  tickClock(); setInterval(tickClock, 1000);

  /* ==========================================================
     Testimonials
     ========================================================== */
  const words = $(".words");
  const tabs = $$(".q-tab");
  const quotes = $$(".q");
  let qi = 0;
  function showQuote(i) {
    qi = (i + quotes.length) % quotes.length;
    tabs.forEach((t, k) => {
      const on = k === qi;
      t.classList.toggle("is-active", on);
      t.setAttribute("aria-selected", on);
      const b = t.querySelector(".q-bar b");
      b.style.animation = "none"; void b.offsetWidth; b.style.animation = "";
    });
    quotes.forEach((q, k) => q.classList.toggle("is-active", k === qi));
    fitStage();
  }
  // phones and tablets: the quote area is as tall as the quote on show (no empty gap under short quotes)
  const qStage = $(".q-stage"), mqStack = matchMedia("(max-width: 900px)");
  function fitStage() {
    if (!qStage) return;
    if (!mqStack.matches) { qStage.style.height = ""; return; }
    qStage.style.height = `${parseFloat(getComputedStyle(qStage).paddingTop) + quotes[qi].offsetHeight}px`;
  }
  addEventListener("resize", fitStage);
  mqStack.addEventListener("change", fitStage);
  if (document.fonts) document.fonts.ready.then(fitStage);
  fitStage();
  tabs.forEach((t, k) => {
    t.addEventListener("click", () => showQuote(k));
    t.querySelector(".q-bar b").addEventListener("animationend", () => { if (!reduce && k === qi) showQuote(qi + 1); });
  });
  // set duration per quote by length; pause when out of view
  quotes.forEach((q, k) => tabs[k].style.setProperty("--qdur", `${clamp(q.textContent.length * 0.03, 7, 14)}s`));
  new IntersectionObserver(([e]) => words.classList.toggle("is-paused", !e.isIntersecting), { threshold: 0.2 }).observe(words);

  /* ==========================================================
     Case study instruments
     ========================================================== */
  const RED = "255,59,46", FG = "238,240,246";

  function dotGrid(ctx, w, h, gap, a) {
    ctx.fillStyle = `rgba(${FG},${a})`;
    for (let y = gap / 2; y < h; y += gap) for (let x = gap / 2; x < w; x += gap) ctx.fillRect(x, y, 1, 1);
  }

  // 01 — Garmin: biometric sweep + activity arcs
  function pulse(s, t) {
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    dotGrid(ctx, w, h, 18, 0.12);
    const base = h * 0.6, amp = h * 0.26, period = w / 2.6;
    const beat = (u) => {
      u = ((u % 1) + 1) % 1;
      const g = (c, wd, a) => a * Math.exp(-Math.pow((u - c) / wd, 2));
      return g(0.12, 0.035, 0.12) - g(0.27, 0.012, 0.18) + g(0.3, 0.014, 1) - g(0.335, 0.014, 0.32) + g(0.55, 0.06, 0.26);
    };
    const head = ((t * 0.22) % 1) * w;
    const fadeLen = w * 0.85;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    for (let x = 0; x < w; x += 2) {
      let d = head - x; if (d < 0) d += w;
      const a = clamp(1 - d / fadeLen, 0, 1);
      if (a <= 0.02) continue;
      const y1 = base - beat(x / period) * amp, y2 = base - beat((x + 2) / period) * amp;
      ctx.strokeStyle = `rgba(${FG},${a * 0.9})`;
      ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x + 2, y2); ctx.stroke();
    }
    const hy = base - beat(head / period) * amp;
    ctx.fillStyle = `rgb(${RED})`;
    ctx.beginPath(); ctx.arc(head, hy, 3.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = `rgba(${RED},0.35)`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(head, 0); ctx.lineTo(head, h); ctx.stroke();

    // arcs
    const cx = w * 0.8, cy = h * 0.26, R = Math.min(w, h) * 0.15;
    [[1, 0.72, 0.9], [0.74, 0.55, 1.3], [0.48, 0.86, 0.7]].forEach(([rr, base, sp], i) => {
      const r = R * rr;
      const v = base + Math.sin(t * sp + i) * 0.12;
      ctx.lineWidth = 4; ctx.lineCap = "butt";
      ctx.strokeStyle = `rgba(${FG},0.1)`;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = i === 0 ? `rgb(${RED})` : `rgba(${FG},${0.75 - i * 0.18})`;
      ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + v * Math.PI * 2); ctx.stroke();
    });
  }

  // 02 — KnoWaterleak: pipe network with risk on the map layer
  function buildNetwork(seed) {
    const r = rng(seed), cols = 9, rows = 6, nodes = [], edges = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++)
      nodes.push({ x: (i + 0.5 + (r() - 0.5) * 0.5) / cols, y: (j + 0.5 + (r() - 0.5) * 0.5) / rows });
    const add = (a, b) => edges.push({ a, b, d: 0.6 + r() * 2.6, age: r(), risk: r() < 0.13, ph: r() * 6 });
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const k = j * cols + i;
      if (i < cols - 1 && r() < 0.78) add(k, k + 1);
      if (j < rows - 1 && r() < 0.62) add(k, k + cols);
    }
    return { nodes, edges };
  }
  const NET = buildNetwork(42);
  function network(s, t) {
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    // faint terrain contours
    ctx.strokeStyle = `rgba(${FG},0.05)`; ctx.lineWidth = 1;
    for (let k = 1; k < 7; k++) {
      ctx.beginPath();
      ctx.ellipse(w * 0.32, h * 0.62, w * 0.09 * k, h * 0.08 * k, -0.3, 0, Math.PI * 2);
      ctx.stroke();
    }
    const P = (n) => [n.x * w, n.y * h];
    NET.edges.forEach((e) => {
      const [x1, y1] = P(NET.nodes[e.a]), [x2, y2] = P(NET.nodes[e.b]);
      ctx.lineWidth = e.d;
      if (e.risk) {
        const a = 0.55 + 0.45 * Math.sin(t * 3 + e.ph);
        ctx.strokeStyle = `rgba(${RED},${a})`;
        ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = `rgba(${FG},${0.18 + e.age * 0.45})`;
        ctx.setLineDash(e.d > 2 ? [6, 5] : []);
        ctx.lineDashOffset = -t * 18 * (e.d / 2);
      }
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      if (e.risk) {
        const mx = (x1 + x2) / 2, my = (y1 + y2) / 2, rr = 6 + ((t * 14 + e.ph * 10) % 18);
        ctx.strokeStyle = `rgba(${RED},${clamp(1 - rr / 24, 0, 1)})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(mx, my, rr, 0, Math.PI * 2); ctx.stroke();
      }
    });
    ctx.setLineDash([]);
    ctx.fillStyle = `rgba(${FG},0.75)`;
    NET.nodes.forEach((n) => { const [x, y] = P(n); ctx.fillRect(x - 1.5, y - 1.5, 3, 3); });
    // scanning layer line
    const sy = ((t * 0.12) % 1) * h;
    const g = ctx.createLinearGradient(0, sy - 40, 0, sy);
    g.addColorStop(0, `rgba(${RED},0)`); g.addColorStop(1, `rgba(${RED},0.12)`);
    ctx.fillStyle = g; ctx.fillRect(0, sy - 40, w, 40);
    ctx.fillStyle = `rgba(${RED},0.6)`; ctx.fillRect(0, sy, w, 1);
  }

  // 03 — Tasukete: people connected to local services
  const COMM = (() => {
    const r = rng(7);
    const hubs = [[0.24, 0.34], [0.7, 0.26], [0.52, 0.72], [0.86, 0.68]].map(([x, y]) => ({ x, y }));
    const people = Array.from({ length: 54 }, () => ({ x: r(), y: r(), sx: 0.3 + r() * 0.7, sy: 0.3 + r() * 0.7, p: r() * 10 }));
    return { hubs, people, r };
  })();
  let pings = [];
  function community(s, t, dt) {
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    dotGrid(ctx, w, h, 22, 0.07);
    const hubs = COMM.hubs.map((hb, i) => ({ x: (hb.x + Math.sin(t * 0.3 + i) * 0.015) * w, y: (hb.y + Math.cos(t * 0.27 + i) * 0.02) * h }));
    const R = Math.min(w, h) * 0.34;
    const pts = COMM.people.map((p) => ({
      x: (p.x + Math.sin(t * 0.25 * p.sx + p.p) * 0.05) * w,
      y: (p.y + Math.cos(t * 0.22 * p.sy + p.p) * 0.05) * h,
    }));
    pts.forEach((p) => {
      let best = null, bd = Infinity;
      hubs.forEach((hb) => { const d = Math.hypot(p.x - hb.x, p.y - hb.y); if (d < bd) { bd = d; best = hb; } });
      if (bd < R) {
        ctx.strokeStyle = `rgba(${FG},${(1 - bd / R) * 0.5})`; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(best.x, best.y); ctx.stroke();
      }
      ctx.fillStyle = `rgba(${FG},0.8)`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 1.8, 0, Math.PI * 2); ctx.fill();
    });
    // requests for help
    if (Math.random() < dt / 700) pings.push({ i: (Math.random() * pts.length) | 0, t0: t });
    pings = pings.filter((pg) => t - pg.t0 < 2.4);
    pings.forEach((pg) => {
      const p = pts[pg.i], k = (t - pg.t0) / 2.4;
      let best = hubs[0], bd = Infinity;
      hubs.forEach((hb) => { const d = Math.hypot(p.x - hb.x, p.y - hb.y); if (d < bd) { bd = d; best = hb; } });
      ctx.strokeStyle = `rgba(${RED},${1 - k})`; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(p.x, p.y, 4 + k * 26, 0, Math.PI * 2); ctx.stroke();
      const e = clamp(k * 2.2, 0, 1);
      ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(lerp(p.x, best.x, e), lerp(p.y, best.y, e)); ctx.stroke();
      ctx.fillStyle = `rgb(${RED})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, 3, 0, Math.PI * 2); ctx.fill();
    });
    hubs.forEach((hb, i) => {
      ctx.fillStyle = `rgb(${FG})`;
      ctx.fillRect(hb.x - 5, hb.y - 5, 10, 10);
      ctx.strokeStyle = `rgba(${FG},0.3)`; ctx.lineWidth = 1;
      ctx.strokeRect(hb.x - 11, hb.y - 11, 22, 22);
      const rr = 14 + ((t * 10 + i * 9) % 26);
      ctx.strokeStyle = `rgba(${FG},${0.4 * (1 - (rr - 14) / 26)})`;
      ctx.beginPath(); ctx.arc(hb.x, hb.y, rr, 0, Math.PI * 2); ctx.stroke();
    });
  }

  // 04 — Crably: a visual system assembling on a grid
  const BLOCKS = [[0, 0, 12, 1], [0, 1, 7, 3], [7, 1, 5, 3], [0, 4, 4, 3], [4, 4, 4, 3], [8, 4, 4, 3]];
  function grid(s, t) {
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    const pad = Math.min(w, h) * 0.1, C = 12, Rr = 7, g = 6;
    const cw = (w - pad * 2 - g * (C - 1)) / C, rh = (h - pad * 2 - g * (Rr - 1)) / Rr;
    // columns
    ctx.fillStyle = `rgba(${FG},0.035)`;
    for (let i = 0; i < C; i++) ctx.fillRect(pad + i * (cw + g), pad, cw, h - pad * 2);
    const cyc = (t * 0.16) % 1;
    BLOCKS.forEach(([x, y, bw, bh], i) => {
      const X = pad + x * (cw + g), Y = pad + y * (rh + g);
      const W = bw * cw + (bw - 1) * g, H = bh * rh + (bh - 1) * g;
      const start = i * 0.075, k = clamp((cyc - start) / 0.12, 0, 1), out = clamp((cyc - 0.86) / 0.1, 0, 1);
      const p = k * (1 - out);
      if (p <= 0) { ctx.strokeStyle = `rgba(${FG},0.12)`; ctx.setLineDash([3, 4]); ctx.strokeRect(X + 0.5, Y + 0.5, W - 1, H - 1); ctx.setLineDash([]); return; }
      ctx.strokeStyle = `rgba(${FG},${0.5 * p})`; ctx.lineWidth = 1;
      ctx.strokeRect(X + 0.5, Y + 0.5, (W - 1) * p, H - 1);
      ctx.fillStyle = `rgba(${FG},${0.06 * p})`;
      ctx.fillRect(X, Y, W * p, H);
      // content skeleton
      ctx.fillStyle = `rgba(${FG},${0.5 * p})`;
      if (i === 0) { ctx.fillRect(X + 10, Y + H / 2 - 2, 30 * p, 4); for (let q = 0; q < 3; q++) ctx.fillRect(X + W - 40 - q * 34, Y + H / 2 - 1, 22 * p, 2); }
      else if (i === 1) {
        ctx.fillRect(X + 14, Y + 18, W * 0.62 * p, 9); ctx.fillRect(X + 14, Y + 34, W * 0.45 * p, 9);
        ctx.fillStyle = `rgba(${FG},${0.25 * p})`; ctx.fillRect(X + 14, Y + 56, W * 0.5 * p, 3); ctx.fillRect(X + 14, Y + 64, W * 0.4 * p, 3);
        ctx.fillStyle = `rgba(${RED},${p})`; ctx.fillRect(X + 14, Y + H - 30, 64 * p, 16);
      } else if (i === 2) {
        ctx.strokeStyle = `rgba(${FG},${0.35 * p})`;
        ctx.beginPath(); ctx.moveTo(X, Y); ctx.lineTo(X + W, Y + H); ctx.moveTo(X + W, Y); ctx.lineTo(X, Y + H); ctx.stroke();
      } else {
        ctx.fillRect(X + 10, Y + 12, 14, 14);
        ctx.fillRect(X + 10, Y + 36, W * 0.6 * p, 5);
        ctx.fillStyle = `rgba(${FG},${0.25 * p})`; ctx.fillRect(X + 10, Y + 48, W * 0.75 * p, 3); ctx.fillRect(X + 10, Y + 56, W * 0.5 * p, 3);
      }
    });
    // cursor-like marker moving between blocks
    const k = (t * 0.5) % BLOCKS.length, a = Math.floor(k), b = (a + 1) % BLOCKS.length, f = fade(k - a);
    const cxy = ([x, y, bw, bh]) => [pad + (x + bw / 2) * (cw + g), pad + (y + bh / 2) * (rh + g)];
    const [ax, ay] = cxy(BLOCKS[a]), [bx, by] = cxy(BLOCKS[b]);
    const mx = lerp(ax, bx, f), my = lerp(ay, by, f);
    ctx.strokeStyle = `rgb(${RED})`; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(mx - 8, my); ctx.lineTo(mx + 8, my); ctx.moveTo(mx, my - 8); ctx.lineTo(mx, my + 8); ctx.stroke();
    ctx.strokeRect(mx - 4, my - 4, 8, 8);
  }

  // 01 — AI Money Coach: monthly transfers filling a jar towards the goal
  function savings(s, t) {
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    dotGrid(ctx, w, h, 20, 0.1);
    const N = 8, months = "DJFMAMJJ";
    const L = w * 0.08, R = w * 0.62, top = h * 0.2, bot = h * 0.8;
    const cyc = 9, u = (t % cyc) / cyc;              // one plan cycle
    const filled = clamp(u / 0.8, 0, 1) * N;          // transfers made so far
    const colW = (R - L) / N, bw = colW * 0.46;
    // goal line
    ctx.strokeStyle = `rgba(${RED},0.55)`; ctx.lineWidth = 1; ctx.setLineDash([4, 5]);
    ctx.beginPath(); ctx.moveTo(L, top); ctx.lineTo(R, top); ctx.stroke(); ctx.setLineDash([]);
    ctx.font = "12px 'JetBrains Mono', ui-monospace, monospace"; ctx.textAlign = "center";
    for (let i = 0; i < N; i++) {
      const x = L + colW * (i + 0.5), full = (i + 1) / N, yT = bot - (bot - top) * full;
      ctx.strokeStyle = `rgba(${FG},0.14)`;
      ctx.strokeRect(x - bw / 2 + 0.5, yT + 0.5, bw - 1, bot - yT - 1);
      const p = clamp(filled - i, 0, 1);
      if (p > 0) {
        const e = fade(p), yy = bot - (bot - yT) * e;
        ctx.fillStyle = p < 1 ? `rgb(${RED})` : `rgba(${FG},${0.55 + 0.04 * i})`;
        ctx.fillRect(x - bw / 2, yy, bw, bot - yy);
      }
      ctx.fillStyle = `rgba(${FG},0.4)`; ctx.fillText(months[i], x, bot + 16);
    }
    // marker travelling along the tops of the transfers
    const k = clamp(filled, 0, N - 0.0001), i0 = Math.floor(k), f = k - i0;
    const mx = L + colW * (i0 + 0.5);
    const my = bot - (bot - top) * ((i0 + 1) / N) * fade(f);
    ctx.strokeStyle = `rgba(${RED},0.3)`; ctx.beginPath(); ctx.moveTo(mx, top - 10); ctx.lineTo(mx, bot); ctx.stroke();
    ctx.fillStyle = `rgb(${RED})`; ctx.beginPath(); ctx.arc(mx, my, 3.5, 0, Math.PI * 2); ctx.fill();
    // jar: progress ring towards the goal
    const cx = w * 0.81, cy = h * 0.5, r = Math.min(w, h) * 0.2, v = filled / N;
    ctx.lineCap = "butt";
    ctx.lineWidth = 5; ctx.strokeStyle = `rgba(${FG},0.1)`;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = `rgb(${RED})`;
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + v * Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = `rgba(${FG},0.18)`;
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.72, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = `rgba(${FG},0.9)`; ctx.font = `${Math.round(r * 0.42)}px 'JetBrains Mono', ui-monospace, monospace`;
    ctx.textBaseline = "middle"; ctx.fillText(`${Math.round(v * 100)}%`, cx, cy); ctx.textBaseline = "alphabetic";
  }

  const VIS = { pulse, network, community, grid, savings };
  $$("canvas[data-vis]").forEach((c) => makeCanvas(c, VIS[c.dataset.vis]));

  /* ==========================================================
     CTA — dotted planet with orbits
     ========================================================== */
  const SPH = (() => {
    const n = 16000, pts = [], ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), phi = i * ga;
      const x = Math.cos(phi) * r, z = Math.sin(phi) * r;
      const land = noise(x * 1.7 + 4, y * 1.7, z * 1.7) > 0.06;
      pts.push([x, y, z, land]);
    }
    return pts;
  })();
  makeCanvas($(".cta-canvas"), (s, t) => {
    const { ctx, w, h } = s;
    ctx.clearRect(0, 0, w, h);
    const rot = t * 0.06, tilt = 0.42;
    // keep the outermost orbit's full circle inside the section (closed at the top)
    const ORB = [[1.22, 0.32], [1.42, -0.5], [1.68, 0.9]];
    const reach = Math.max(1, ...ORB.map(([rr, inc]) => rr * Math.abs(Math.sin(inc + tilt))));
    const topGap = Math.max(110, h * 0.12);
    const R = Math.min(w * 0.52, h * 0.78, 760, (h - topGap) / (reach - 0.2));
    const cx = w / 2, cy = h + R * 0.2;
    const cr = Math.cos(rot), sr = Math.sin(rot), ct = Math.cos(tilt), st = Math.sin(tilt);
    // batch dots into depth buckets: 2 kinds × 3 depths = 6 fills per frame
    const paths = [new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D(), new Path2D()];
    for (let i = 0; i < SPH.length; i++) {
      const [x, y, z, land] = SPH[i];
      const x1 = x * cr - z * sr, z1 = x * sr + z * cr;
      const y2 = y * ct - z1 * st, z2 = y * st + z1 * ct;
      if (z2 < 0) continue;
      const sy = cy - y2 * R;
      if (sy > h + 2) continue;
      const sz = land ? 1.7 : 1.1;
      paths[(land ? 3 : 0) + (z2 > 0.66 ? 2 : z2 > 0.33 ? 1 : 0)].rect(cx + x1 * R - sz / 2, sy - sz / 2, sz, sz);
    }
    const alphas = [0.08, 0.13, 0.18, 0.35, 0.6, 0.85];
    ctx.fillStyle = `rgb(${FG})`;
    paths.forEach((p, i) => { ctx.globalAlpha = alphas[i]; ctx.fill(p); });
    ctx.globalAlpha = 1;
    // limb glow
    const lg = ctx.createRadialGradient(cx, cy, R * 0.9, cx, cy, R * 1.12);
    lg.addColorStop(0, "rgba(255,59,46,0)"); lg.addColorStop(0.45, "rgba(255,59,46,0.10)"); lg.addColorStop(1, "rgba(255,59,46,0)");
    ctx.fillStyle = lg; ctx.beginPath(); ctx.arc(cx, cy, R * 1.12, 0, Math.PI * 2); ctx.fill();

    // orbits
    const orbits = [[1.22, 0.32, 0.18, 1], [1.42, -0.5, 0.11, 0], [1.68, 0.9, 0.07, 0]];
    orbits.forEach(([rr, inc, sp, red], oi) => {
      const ci = Math.cos(inc), si = Math.sin(inc);
      const proj = (a) => {
        let x = Math.cos(a) * rr, y = 0, z = Math.sin(a) * rr;
        const y1 = y * ci - z * si, z1 = y * si + z * ci;
        const y2 = y1 * ct - z1 * st, z2 = y1 * st + z1 * ct;
        return [cx + x * R, cy - y2 * R, z2, Math.hypot(x, y2) < 1 && z2 < 0];
      };
      ctx.lineWidth = 1;
      ctx.beginPath();
      let prevHidden = null;
      for (let k = 0; k <= 160; k++) {
        const [px, py, , hidden] = proj((k / 160) * Math.PI * 2);
        if (hidden || k === 0 || prevHidden) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        prevHidden = hidden;
      }
      ctx.strokeStyle = `rgba(${FG},${red ? 0.28 : 0.14})`;
      ctx.stroke();
      const a0 = t * sp * (oi % 2 ? -1 : 1) + oi * 2;
      for (let tr = 14; tr >= 0; tr--) {
        const [px, py, , hidden] = proj(a0 - tr * 0.012 * (oi % 2 ? -1 : 1));
        if (hidden) continue;
        ctx.fillStyle = red ? `rgba(${RED},${1 - tr / 15})` : `rgba(${FG},${(1 - tr / 15) * 0.8})`;
        const sz = tr === 0 ? 5 : 2;
        ctx.fillRect(px - sz / 2, py - sz / 2, sz, sz);
      }
    });
  });

  /* ==========================================================
     Footer wordmark — fit to width
     ========================================================== */
  const wm = $(".wordmark"), wmSpan = $(".wordmark span");
  function fitWordmark() {
    wm.style.fontSize = "100px";
    const avail = wm.clientWidth;
    const ratio = avail / wmSpan.offsetWidth;
    wm.style.fontSize = `${Math.floor(100 * ratio * 0.995)}px`;
  }
  fitWordmark();
  if (document.fonts) document.fonts.ready.then(() => { fitWordmark(); onScroll(); });

  /* Kick hero reveal on load */
  requestAnimationFrame(() => {
    $(".hero-title").classList.add("in");
    $$(".hero [data-reveal]").forEach((el) => el.classList.add("in"));
  });
})();

/* ==========================================================
   NAV — mobile menu (hamburger)
   ========================================================== */
(() => {
  const nav = document.querySelector(".nav");
  const btn = nav && nav.querySelector(".nav-toggle");
  const menu = nav && nav.querySelector("#nav-menu");
  if (!btn || !menu) return;
  const label = btn.querySelector(".nav-toggle-label");
  const mq = matchMedia("(max-width: 760px)");
  const set = (open, focusBack) => {
    nav.classList.toggle("menu-open", open);
    btn.setAttribute("aria-expanded", String(open));
    if (label) label.textContent = open ? "Close" : "Menu";
    if (!open && focusBack) btn.focus();
  };
  btn.addEventListener("click", () => {
    const open = !nav.classList.contains("menu-open");
    set(open);
    if (open) { const first = menu.querySelector("a"); if (first) first.focus(); }
  });
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("menu-open")) set(false, true);
  });
  document.addEventListener("click", (e) => {
    if (nav.classList.contains("menu-open") && !nav.contains(e.target)) set(false);
  });
  mq.addEventListener("change", () => { if (!mq.matches) set(false); });
})();
