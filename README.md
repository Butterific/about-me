# My about page
This is an about page that I use for displaying my projects/contributuions and other information about myself. It is built using HTML, CSS, and JavaScript. The page is hosted on Vercel/Cloudflare Pages and is automatically deployed whenever I push changes to the repository.
## notes
card size = 720x258
## build commands
cf pages ``SHORT=$(printf "%.7s" "${CF_PAGES_COMMIT_SHA:-$VERCEL_GIT_COMMIT_SHA}"); find . -name "*.html" -exec sed -i "s/__COMMIT_HASH__/${SHORT:-local}/g" {} +

```