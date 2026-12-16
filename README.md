# butterlabs

Welcome to my personal developer portfolio! Built with HTML, CSS, JavaScript. 
### Deployments
Currently deployed on: 
 - vercel @ https://butterlabs.app
 - cloudflare pages @ https://blrc.me
## About the Project
I mainly made this project because, before this, I didn't really have anything significant or "professional" looking in my portfolio. Not only did this project help me refresh my web dev skills, but it helps me showcase all the projects and work I have done!


## Structure

- `index.html`, `index.js`, `styles.css`, `shader.js`, `projects.json` — Main portfolio page
- `experience/` — Contributions page (`index.html`, `index.js`, `styles.css`, `shader.js`, `work.json`, `assets/`)
- `assets/` — Local fonts (`Space Grotesk`, `Knewave`) and project banner images
- `vercel.json` — Route rewrites (`/experience`, `/c`, `/contribution`, `/contributions`), dev command, and commit hash injection

## Hosting it locally for development 
via npx
```sh
npx serve
```

via python
```sh
python3 -m http.server 6769
```

## Build Command (Vercel / Cloudflare Pages)

Replaces `__COMMIT_HASH__` in HTML files with the short commit SHA:

```sh
SHORT=$(printf "%.7s" "${CF_PAGES_COMMIT_SHA:-$VERCEL_GIT_COMMIT_SHA}"); find . -name "*.html" -exec sed -i "s/__COMMIT_HASH__/${SHORT:-local}/g" {} +
```

## Notes

- Main project stage size: `720x258`
- Experience stage min-height: `720x320`
