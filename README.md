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
├── build.mjs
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
- `build.mjs` — Builds the deployable site in `dist/`, inlining each page's CSS while keeping source CSS separate
- `assets/` — Local fonts (`Space Grotesk`, `Knewave`) and project banner images
- `zines/` — Digital and print zine PDFs, including flattened versions
- `vercel.json` — Vercel build/development configuration and route handling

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

## Hosting it locally for development 
via npx
```sh
npx serve
```

via python
```sh
python3 -m http.server 6769
```

## Build

Run `node build.mjs` to build into `dist/`. The build inlines the main and experience stylesheets into their respective HTML pages and leaves the source HTML and CSS unchanged. The deployment command then replaces `__COMMIT_HASH__` in the generated HTML with the short commit hash:

```sh
node build.mjs && if [ -n "$VERCEL" ] || [ -n "$CF_PAGES" ]; then SHORT=$(printf "%.7s" "${CF_PAGES_COMMIT_SHA:-$VERCEL_GIT_COMMIT_SHA}"); find dist -name "*.html" -exec sed -i "s/__COMMIT_HASH__/${SHORT:-local}/g" {} +; fi
```

Vercel uses this command through `vercel.json`. For Cloudflare Pages, set the **Build command** to the command above and **Build output directory** to `dist` in the Pages project settings.

## Zines (hackclub)

- [Digital zine](zines/zine-digital.pdf)
- [Digital zine (flattened)](zines/zine-digital-flattened.pdf)
- [Print zine](zines/zine-print.pdf)
- [Print zine (flattened)](zines/zine-print-flattened.pdf)

## Notes

- All the project backgrounds and project banners are: `720x258`
- All the experience project banner size is: `720x320
- shader.js was vibe coded because its to complex for me`
