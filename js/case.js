/* ==========================================================
   Case study pages — interactions
   ========================================================== */
(() => {
  "use strict";
  document.documentElement.classList.add("js");


  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];

  /* ---------- Word split for headings ---------- */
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
  $$(".c-title, .c-h2, .c-h3, .c-next-top .h1").forEach((el) => { split(el); el.setAttribute("data-split", ""); });

  /* ---------- Scramble ---------- */
  const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789/<>_#+";
  function scramble(el, frames = 22) {
    if (reduce) return;
    const final = el.dataset.final || (el.dataset.final = el.textContent);
    let f = 0;
    const tick = () => {
      const p = f / frames;
      let out = "";
      for (let k = 0; k < final.length; k++) {
        const ch = final[k];
        out += ch === " " || k / final.length < p ? ch : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
      if (f++ < frames) requestAnimationFrame(tick); else el.textContent = final;
    };
    tick();
  }
  $$(".c-sec .label, .c-next .label").forEach((el) => el.setAttribute("data-scramble", ""));

  /* ---------- Auto-reveal targets ---------- */
  $$(".c-lead, .c-quote, .c-card, .c-checks li, .c-spec > div, .c-metric, .c-next-steps li, .c-ba-item, .c-subhead, .c-screen-text > p, .c-next-card, .c-sub, .c-meta, .c-tags, .c-crumb")
    .forEach((el) => el.setAttribute("data-reveal", ""));
  $$(".c-fig, .c-phone .ph").forEach((el) => el.classList.add("c-reveal-img"));
  // stagger siblings
  $$(".c-cards, .c-rows, .c-checks, .c-spec, .c-metrics, .c-next-steps, .c-ba, .c-gallery").forEach((list) =>
    [...list.children].forEach((c, k) => c.style.setProperty("--d", `${(k % 6) * 0.08}s`)));
  $$(".c-gallery").forEach((g) => [...g.querySelectorAll(".c-reveal-img img")].forEach((img, k) => (img.style.transitionDelay = `${(k % 6) * 0.1}s`)));

  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target;
      el.classList.add("in");
      if (el.hasAttribute("data-scramble")) scramble(el);
      if (el.classList.contains("c-metric")) { const v = el.querySelector(".val"); if (v) scramble(v, 30); }
      io.unobserve(el);
    });
  }, { threshold: 0.12, rootMargin: "0px 0px -6% 0px" });
  $$("[data-reveal], [data-split], [data-scramble], .c-reveal-img").forEach((el) => io.observe(el));

  // hero items reveal immediately
  requestAnimationFrame(() => {
    $$(".c-hero [data-reveal], .c-hero [data-split]").forEach((el, k) => {
      el.style.setProperty("--d", `${0.1 + k * 0.08}s`);
      el.classList.add("in");
    });
  });

  /* ---------- Nav, progress, hero parallax, process, HUD ---------- */
  const nav = $(".nav");
  const heroImg = $(".c-hero-media img");
  const process = $(".c-process");
  const steps = process ? $$("li", process) : [];
  const hud = $(".c-hud");
  const hudName = hud && $("[data-hud-name]", hud);
  const hudNum = hud && $("[data-hud-num]", hud);
  const hudPct = hud && $("[data-hud-pct]", hud);
  const sections = $$("[data-sec]");

  function onScroll() {
    const y = scrollY;
    const max = document.documentElement.scrollHeight - innerHeight;
    const prog = max > 0 ? y / max : 0;
    nav.classList.toggle("is-scrolled", y > 24);
    nav.style.setProperty("--sp", prog.toFixed(4));

    if (heroImg && !reduce && y < innerHeight * 1.2) heroImg.style.setProperty("--hy", `${y * 0.28}px`);

    if (process) {
      const r = process.getBoundingClientRect();
      const p = clamp((innerHeight * 0.85 - r.top) / (innerHeight * 0.55), 0, 1);
      process.style.setProperty("--p", p.toFixed(4));
      steps.forEach((li, i) => li.classList.toggle("on", p >= (i / Math.max(1, steps.length - 1)) * 0.96 + 0.02));
    }

    if (hud) {
      let cur = null;
      for (const s of sections) if (s.getBoundingClientRect().top < innerHeight * 0.45) cur = s;
      const show = !!cur && $(".c-next").getBoundingClientRect().top > innerHeight * 0.6;
      hud.classList.toggle("on", show);
      if (cur) {
        hudNum.textContent = cur.dataset.num;
        hudName.textContent = cur.dataset.sec;
      }
      hudPct.textContent = `${Math.round(prog * 100)}%`;
    }
  }
  let ticking = false;
  addEventListener("scroll", () => { if (!ticking) { ticking = true; requestAnimationFrame(() => { ticking = false; onScroll(); }); } }, { passive: true });
  onScroll();

  /* ---------- Clock ---------- */
  const clockEl = $("[data-clock]");
  if (clockEl) {
    const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Lisbon", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
    const tick = () => { const t = fmt.format(new Date()); clockEl.innerHTML = `${t.slice(0, 5)}<span class="sec">${t.slice(5)}</span>`; };
    tick(); setInterval(tick, 1000);
  }

  /* ---------- AI Money Coach: jar after the hero text on phones and tablets ---------- */
  {
    const jar = $(".amc-hero .amc-jar"), meta = $(".amc-hero .c-meta");
    // test: with "jar-bg" on the hero, the jar stays as a background instead of moving into the text
    if (jar && meta && !jar.closest(".jar-bg")) {
      const home = jar.parentElement, next = jar.nextSibling;
      const mqJar = matchMedia("(max-width: 1180px)");
      const placeJar = () => { if (mqJar.matches) meta.before(jar); else home.insertBefore(jar, next); };
      placeJar();
      mqJar.addEventListener("change", placeJar);
    }
  }

  /* ---------- Lightbox ---------- */
  const lb = document.createElement("div");
  lb.className = "lightbox";
  lb.setAttribute("role", "dialog");
  lb.setAttribute("aria-modal", "true");
  lb.setAttribute("aria-label", "Image preview");
  lb.innerHTML = '<button type="button" aria-label="Close">✕</button><figure class="lb-fig"><img alt=""><p></p></figure>';
  document.body.appendChild(lb);
  const lbImg = $("img", lb), lbCap = $("p", lb), lbBtn = $("button", lb);
  let lastFocus = null;
  const close = () => { lb.classList.remove("open"); document.body.style.overflow = ""; if (lastFocus) lastFocus.focus(); };
  lb.addEventListener("click", close);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && lb.classList.contains("open")) close(); });
  $$(".c-fig img, .c-phone img, .c-ba-imgs img").forEach((img) => {
    img.tabIndex = 0;
    const open = () => {
      lastFocus = img;
      lbImg.src = img.currentSrc || img.src;
      lbImg.alt = img.alt;
      lbCap.textContent = img.alt;
      lb.classList.add("open");
      document.body.style.overflow = "hidden";
      lbBtn.focus();
    };
    img.addEventListener("click", open);
    img.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); } });
    // visible "enlarge" badge, so people know the image opens full size
    img.setAttribute("aria-haspopup", "dialog");
    const host = img.parentElement;
    if (host && !host.querySelector(":scope > .zoom-hint")) {
      host.classList.add("zoom-host");
      if (getComputedStyle(host).position === "static") host.style.position = "relative";
      const hint = document.createElement("span");
      hint.className = "zoom-hint";
      hint.setAttribute("aria-hidden", "true");
      hint.innerHTML = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="7" cy="7" r="4.6"/><path d="M10.4 10.4 14 14M7 5v4M5 7h4"/></svg>';
      host.appendChild(hint);
      hint.addEventListener("click", (e) => { e.stopPropagation(); open(); });
    }
  });

  /* ---------- Footer wordmark fit ---------- */
  const wm = $(".wordmark"), wmSpan = $(".wordmark span");
  function fitWordmark() {
    if (!wm) return;
    wm.style.fontSize = "100px";
    wm.style.fontSize = `${Math.floor((100 * wm.clientWidth) / wmSpan.offsetWidth * 0.995)}px`;
  }
  fitWordmark();
  addEventListener("resize", () => { fitWordmark(); onScroll(); });
  if (document.fonts) document.fonts.ready.then(fitWordmark);
})();

/* Tasukete — switch the prototype between mobile and desktop */
(() => {
  const box = document.querySelector(".tk-proto");
  const tabs = box ? [...box.querySelectorAll(".tk-switch [role=tab]")] : [];
  if (!tabs.length) return;
  const open = box.querySelector(".tk-open");
  const select = (tab, focus) => {
    const mode = tab.dataset.mode;
    box.dataset.mode = mode;
    tabs.forEach((t) => {
      const on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      const pane = document.getElementById(t.getAttribute("aria-controls"));
      pane.hidden = !on;
      const f = pane.querySelector("iframe[data-src]");
      if (on && f && !f.src) f.src = f.dataset.src;
    });
    if (open && open.dataset[mode]) open.href = open.dataset[mode];
    if (focus) tab.focus();
  };
  tabs.forEach((t, i) => {
    t.addEventListener("click", () => select(t));
    t.addEventListener("keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      select(tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length], true);
    });
  });
})();


/* AI Money Coach — coin into the jar: 8 transfers of €375 towards €3,000.
   The coin sits in front of the lid, slips through the slot, then falls inside the glass and lands on the pile. */
(() => {
  const root = document.querySelector("[data-coin-jar]");
  if (!root) return;
  const top = root.querySelector(".coin"), inside = root.querySelector(".coin-in");
  const plus = root.querySelector(".plus"), amt = root.querySelector(".amt");
  const items = [...root.querySelectorAll(".lay")];
  const DROPS = 8, CX = 281, CY = 80;
  const bucket = (k) => Math.floor((k * DROPS) / items.length);
  const fmt = (n) => "€" + n.toLocaleString("en-GB");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const show = (el, dx, dy, sy = 1, op = 1) => { el.style.opacity = op; el.style.transform = `translate(${dx}px, ${dy}px) scale(1, ${sy})`; };
  if (still || !window.requestAnimationFrame) { items.forEach((l) => l.classList.add("on")); show(top, 0, 0); amt.textContent = fmt(3000); return; }
  let n = 0, visible = true;
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const tween = (ms, fn) => new Promise((res) => { const t0 = performance.now(); const step = (now) => { const p = Math.min(1, (now - t0) / ms); fn(p); p < 1 ? requestAnimationFrame(step) : res(); }; requestAnimationFrame(step); });
  const easeOut = (p) => 1 - Math.pow(1 - p, 3);
  // where the coin lands: the first piece this transfer adds to the pile
  function target(k) {
    const el = items[k];
    if (el.tagName === "rect") { const x = +el.getAttribute("x"), y = +el.getAttribute("y"), w = +el.getAttribute("width"), h = +el.getAttribute("height"); return { x: x + w / 2, y: y + h / 2, flat: h / 146 }; }
    const c = el.querySelector("circle"); return { x: +c.getAttribute("cx"), y: +c.getAttribute("cy"), flat: 1 };
  }
  async function drop() {
    const batch = items.map((_, k) => k).filter((k) => bucket(k) === n);
    const t = target(batch[0]);
    // 1. the coin appears above the slot, in front of the lid
    await tween(380, (p) => show(top, 0, -40 + 40 * easeOut(p), 1, p));
    await wait(260);
    // 2. it falls: through the slot (the front copy is cut at the slot line), then inside the glass with gravity
    const D = t.y - CY, T = 820;
    show(inside, 0, 0, 1, 1);
    await tween(T, (p) => {
      const y = D * p * p;                      // gravity: distance grows with the square of time
      const dx = (t.x - CX) * Math.pow(p, 1.6); // drifts towards its stack as it falls
      show(top, dx, y); show(inside, dx, y);
    });
    top.style.opacity = 0;
    // 3. lands: flattens into a coin layer of the pile
    await tween(140, (p) => show(inside, t.x - CX, D, 1 - (1 - t.flat) * p));
    batch.forEach((k) => items[k].classList.add("on"));
    inside.style.opacity = 0;
    n++;
    amt.textContent = fmt(n * 375);
    root.classList.add("pulse"); setTimeout(() => root.classList.remove("pulse"), 220);
    plus.animate([{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "translateY(-8px)", offset: 0.3 }, { opacity: 0, transform: "translateY(-34px)" }], { duration: 1100, easing: "ease-out" });
    await wait(520);
  }
  async function loop() {
    while (true) {
      if (!visible) { await wait(400); continue; }
      if (n >= DROPS) {
        await tween(450, (p) => show(top, 0, -40 + 40 * easeOut(p), 1, p));
        await wait(2600);
        top.style.opacity = 0;
        items.forEach((l) => l.classList.remove("on"));
        n = 0; amt.textContent = fmt(0);
        await wait(900);
        continue;
      }
      await drop();
    }
  }
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(root);
  setTimeout(loop, 1000);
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
