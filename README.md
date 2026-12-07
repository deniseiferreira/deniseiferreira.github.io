# Denise Ventura — Portfolio

Portfolio website of **Denise Ventura, Senior Product Designer**: complex data products, research and product strategy.

**Live site:** [deniseventura.design](https://deniseventura.design/)

A static site (HTML, CSS and plain JavaScript, no build step), hosted on GitHub Pages.

---

## Pages

| File | Page |
|---|---|
| `index.html` | Homepage: hero, What I bring, case studies, Kind Words, About, contact |
| `aimoneycoach.html` | Case study: AI Money Coach (Fintech, Conversational AI) |
| `garmin.html` | Case study: Garmin Connect Redesign (Health & Fitness) |
| `knowaterleak.html` | Case study: KnoWaterleak (Space Tech, Data Visualisation) |
| `tasukete.html` | Case study: Tasukete (Community, AI Assistant) |
| `crably.html` | Case study: Crably (CMS, Branding, Web Design) |
| `404.html` | Page not found: hero background, redirects to the homepage after 10 seconds (can be cancelled) |

## Folder structure

```
├── index.html, aimoneycoach.html, garmin.html, knowaterleak.html, tasukete.html, crably.html
├── 404.html
├── css/
│   ├── styles.css        shared styles (all pages)
│   └── case.css          case study pages
├── js/
│   ├── main.js           homepage
│   ├── case.js           case study pages
│   └── notfound.js       404 page (hero background + redirect)
├── images/
│   ├── og-image.png      share image for the homepage (1200 × 630)
│   ├── denise_ventura.webp
│   ├── aimoneycoach/  crably/  garmin/  knowaterleak/  tasukete26/
├── favicon.ico, favicon.svg, apple-touch-icon.png
├── icon-192.png, icon-512.png, icon-maskable-512.png, site.webmanifest
├── sitemap.xml
├── CNAME                 (in the repository only: custom domain)
└── robots.txt            (in the repository only)
```

## Run it locally

Open `index.html` in a browser, or serve the folder so links behave as on the live site:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Links back to the homepage use `./`, so opening a file directly from the folder shows the folder list instead of the homepage. With a local server (or on the live site) they work normally.

## Deploy

The site is published from the `master` branch of `deniseiferreira/deniseiferreira.github.io`.

1. Replace the repository files with the contents of this folder.
2. **Keep `CNAME` and `robots.txt`.** Without `CNAME`, deniseventura.design stops pointing to the site.
3. Don't upload `.DS_Store` files.
4. After publishing, update the `<lastmod>` dates in `sitemap.xml` if pages changed, and submit `https://deniseventura.design/sitemap.xml` in Google Search Console.

## Design system

**Typography** (Google Fonts)
- **Archivo** (width 62–125%): display headings
- **Inter Tight**: body text
- **JetBrains Mono**: labels, tags, buttons

All font sizes are whole pixels, at least 12px; large sizes use multiples of 8.

**Colours** (CSS variables in `css/styles.css`)

| Variable | Value | Use |
|---|---|---|
| `--bg` | `#04050d` | page background |
| `--fg` | `#eef0f6` | main text |
| `--muted` | `#7e86a0` | secondary text, labels |
| `--red` | `#ff3b2e` | accent, highlights, hovers |
| `--ink` | `#0a0d1c` | text on white buttons |
| `--red-ink` | `#cc2617` | small red text on light backgrounds |

**Spacing:** side margins come from `--gut`. On very wide screens, the content, nav and hero line up to a 1680px column.

## Accessibility (WCAG 2.2 AA)

- Text contrast is at least 4.5:1 (3:1 for large text), including text over hero images.
- Content stays readable with enlarged text spacing (1.4.12) and reflows at 320px without sideways scrolling.
- Keyboard focus is always visible; links and buttons are at least 24px tall.
- Rotating testimonials pause on hover and keyboard focus; the 404 redirect can be cancelled.
- Animations respect the visitor's reduced-motion setting.
- Meaningful images have alt text; decorative images use `alt=""`.

## Images

- Use WebP for page images and JPEG for share images (some apps don't show WebP previews).
- Keep images under about 450 KB. Export screenshots at 2× the size they appear on screen.
- Every `<img>` declares its real `width` and `height` to prevent layout shift while loading; CSS still sizes the image.

## SEO

- Every page has its own title, description, canonical address and share tags (Open Graph and X).
- The homepage includes structured data (Person and WebSite) in JSON-LD.
- `sitemap.xml` lists all six pages; `robots.txt` (in the repository) points to it.
- Mistyped addresses get `404.html`, which tells Google the page doesn't exist and is not indexed.

## Notes for editing

- `js/notfound.js` contains a copy of the homepage hero background code from `js/main.js`. If the hero background changes, update both.
- `404.html` picks its file paths automatically, so it works on the live site at any address depth as well as when opened from the folder.
