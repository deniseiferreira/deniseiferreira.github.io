/* ==========================================================
   404 page: the homepage hero background (same live contour map as js/main.js)
   and a 10-second redirect to the homepage that the visitor can cancel.
   ========================================================== */
(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const $ = (s, r = document) => r.querySelector(s);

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


  /* ---------- Redirect to the homepage after 10 seconds ("Stay on this page" cancels it: WCAG 2.2.1) ---------- */
  let left = 10;
  const count = $("#nf-count"), msg = $("#nf-msg"), stay = $("#nf-stay");
  const timer = setInterval(() => {
    left -= 1;
    if (left <= 0) { clearInterval(timer); location.replace(document.querySelector("base")?.getAttribute("href") === "/" ? "/" : "index.html"); return; }
    count.textContent = left;
  }, 1000);
  stay.addEventListener("click", () => {
    clearInterval(timer);
    msg.textContent = "Automatic redirect cancelled.";
    stay.remove();
  });
})();
