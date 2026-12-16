# butterlabs

Personal developer portfolio and contributions showcase ([butterlabs.app](https://butterlabs.app)), built with HTML, CSS, JavaScript, and Three.js. Hosted on Vercel / Cloudflare Pages and deployed automatically on push.

## Features

- **Interactive WebGL Background:** Custom Three.js fluid simulation and instanced terrain grid shader (`shader.js`) with pointer and touch ripples.
- **Projects Carousel (`/`):** Driven by `projects.json`, featuring keyboard navigation (`←` / `→`), touch swipe, a draggable position track, searchable `"Choose"` picker with status filters, and clickable tag filtering.
- **Past Contributions (`/experience`):** Driven by `experience/work.json`, featuring URL hash deep-linking (`#work-name`), touch swipe, `"Browse"` search/filter picker, and clickable tag filtering.
- **Social & Discord Embeds:** Open Graph metadata and `discord:component-embed` JSON in both pages.

## Structure

- `index.html`, `index.js`, `styles.css`, `shader.js`, `projects.json` — Main portfolio page
- `experience/` — Contributions page (`index.html`, `index.js`, `styles.css`, `shader.js`, `work.json`, `assets/`)
- `assets/` — Local fonts (`Space Grotesk`, `Knewave`) and project banner images
- `vercel.json` — Route rewrites (`/experience`, `/c`, `/contribution`, `/contributions`), dev command, and commit hash injection

## Local Development

```sh
npx serve
```

## Build Command (Vercel / Cloudflare Pages)

Replaces `__COMMIT_HASH__` in HTML files with the short commit SHA:

```sh
SHORT=$(printf "%.7s" "${CF_PAGES_COMMIT_SHA:-$VERCEL_GIT_COMMIT_SHA}"); find . -name "*.html" -exec sed -i "s/__COMMIT_HASH__/${SHORT:-local}/g" {} +
```

## Notes

- Main project stage size: `720x258`
- Experience stage min-height: `720x320`
