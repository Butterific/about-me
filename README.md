## notes
card size = 720x258
## build commands
cf pages ```HASH=${CF_PAGES_COMMIT_SHA:-$VERCEL_GIT_COMMIT_SHA}; SHORT=${HASH:0:7}; find . -name "*.html" -exec sed -i "s/__COMMIT_HASH__/${SHORT:-local}/g" {} +
```