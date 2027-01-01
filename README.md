<div align="center">

  <img src="icon.png" alt="butterlabs logo" width="120" />

  <h1>butterlabs's portfolio</h1>

  <p>My personal portfolio which I use to display my projects and work :p</p>


<div align="center">
  <a href="https://vercel.com/new/clone?repository-url=https://github.com/butterific/about-me">
    <img src="https://vercel.com/button" height="36" alt="Deploy with Vercel" />
  </a>
  <a href="https://deploy.workers.cloudflare.com/?url=https://github.com/butterific/about-me">
    <img src="https://deploy.workers.cloudflare.com/button" height="36" alt="Deploy to Cloudflare" />
  </a>
</div>

</div>

---

### Deployments
Currently deployed on: 
 - vercel @ https://butterlabs.app
 - cloudflare pages @ https://blrc.me
## About the Project
I mainly made this project because, before this, I didn't really have anything significant or "professional" looking in my portfolio. Not only did this project help me refresh my web dev skills, but it helps me showcase all the projects and work I have done!


## Structure

```text
about-me/
├── assets/
│   ├── fonts/
│   │   ├── Knewave-Regular.ttf
│   │   └── SpaceGrotesk-Light.ttf
│   └── projects/
│       └── project-banners/
│           ├── butteros.png
│           ├── fish.gif
│           ├── pomodorostudy.png
│           ├── streamables.png
│           └── terminal-crawler.png
├── zines/
│   ├── zine-digital-flattened.pdf
│   ├── zine-digital.pdf
│   ├── zine-print-flattened.pdf
│   └── zine-print.pdf
├── experience/
│   ├── assets/
│   │   ├── deadshot.webp
│   │   ├── ftb.png
│   │   ├── ftc.png
│   │   ├── placeholder.png
│   │   ├── tht.png
│   │   └── ut2.png
│   ├── index.html
│   ├── index.js
│   ├── shader.js
│   ├── styles.css
│   └── work.json
├── timeline/
│   ├── index.html
│   ├── index.js
│   ├── styles.css
│   └── timeline.json
├── .gitignore
├── README.md
├── embed.png
├── icon.png
├── index.html
├── index.js
├── projects.json
├── shader.js
├── styles.css
└── vercel.json
```

- `index.html`, `index.js`, `styles.css`, `shader.js`, `projects.json` — The files that make up the main page
- `experience/` — the files that make up the contributions page (`index.html`, `index.js`, `styles.css`, `shader.js`, `work.json`, `assets/`)
- `timeline/` — The timeline page and its event data (`index.html`, `index.js`, `styles.css`, `timeline.json`)
- `assets/` — Local fonts (`Space Grotesk`, `Knewave`) and project banner images
- `zines/` — Digital and print zine PDFs, including flattened versions
- `vercel.json` — Route redirects, dev command, and commit hash insertion command for Vercel/Cloudflare Pages deployments

## Adding a project

Add a new entry to [`projects.json`](projects.json) with a title, description, status (for example, `Active` or `Complete`), tags (technologies or other relevant categories), and banner image path. Save the banner in `assets/projects/project-banners/`; project banners should be `720x258`. Include `url` and/or `githuburl` when available.

```json
{
  "title": "Project name",
  "description": "A short description of the project",
  "status": "Active",
  "tags": ["JavaScript", "HTML", "CSS"],
  "image": "assets/projects/project-banners/project-name.png",
  "url": "https://example.com",
  "githuburl": "https://github.com/username/project-name"
}
```

## Adding a timeline event

Add entries to [`timeline/timeline.json`](timeline/timeline.json). A single-date event uses `date`; a duration uses `startDate` and `endDate`. Dates use `YYYY-MM` or `YYYY-MM-DD`, and an ongoing duration uses `"endDate": "present"`. Every event requires a title and description; `categories` is an optional array, and `url` is optional. Events are displayed newest first.

```json
{
  "startDate": "2025-04",
  "endDate": "2026-05",
  "title": "Milestone title",
  "description": "What happened or what you worked on.",
  "categories": ["Project", "Development"],
  "url": "https://example.com"
}
```

For an ongoing event, set `"endDate": "present"` instead. Use `"date"` for a milestone that happened on a single date.

## Hosting it locally for development 
via npx
```sh
npx serve
```

via python
```sh
python3 -m http.server 6769
```

## Build Command (Vercel / CF Pages)

Replaces `__COMMIT_HASH__` in HTML files with the short commit id from the latest gh commit:

```sh
SHORT=$(printf "%.7s" "${CF_PAGES_COMMIT_SHA:-$VERCEL_GIT_COMMIT_SHA}"); find . -name "*.html" -exec sed -i "s/__COMMIT_HASH__/${SHORT:-local}/g" {} +
```

## Zines (hackclub)

- [Digital zine](zines/zine-digital.pdf)
- [Digital zine (flattened)](zines/zine-digital-flattened.pdf)
- [Print zine](zines/zine-print.pdf)
- [Print zine (flattened)](zines/zine-print-flattened.pdf)

## Notes

- All the project backgrounds and project banners are: `720x258`
- All the experience project banner size is: `720x320
- shader.js was vibe coded because its to complex for me`
