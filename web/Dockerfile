# The website: Node builds React, nginx serves it and passes /api on to api. The context is the root of the project.
# The versions are exact and updated deliberately.
FROM node:24.21.0-alpine AS build
WORKDIR /app
# First only the package files: the npm ci layer stays in the cache until they change.
COPY web/package.json web/package-lock.json web/.npmrc ./
RUN npm ci
COPY web/ .
RUN npm run build

# nginx-unprivileged: nginx does not run as root and listens on 8080.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
