# Build the Angular frontend from the source on the server, with a pinned Node version.
FROM node:24.21.0-bookworm-slim AS build

WORKDIR /src

COPY package.json package-lock.json .npmrc ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci

COPY . .

# The home-page stickers in public/images/stickers were previously excluded
# from git. Until those files are committed, deploy.sh supplies the stickers
# already served in production, or the local copies, in .deploy-stickers.
# Stickers present in the source win.
RUN set -eu; \
    if [ ! -d public/images/stickers ] || [ -z "$(find public/images/stickers -type f ! -name .DS_Store -print -quit)" ]; then \
      if [ -d .deploy-stickers ] && [ -n "$(find .deploy-stickers -type f ! -name .DS_Store -print -quit)" ]; then \
        mkdir -p public/images/stickers; \
        cp -R .deploy-stickers/. public/images/stickers/; \
      fi; \
    fi; \
    if [ -d src/assets ]; then chmod -R a+rX src/assets; fi; \
    if [ -d public ]; then chmod -R a+rX public; fi; \
    npm run build; \
    test -f www/index.html; \
    chmod -R a+rX www

FROM nginx:alpine

RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /src/www/ /usr/share/nginx/html/
RUN chmod -R a+rX /usr/share/nginx/html
