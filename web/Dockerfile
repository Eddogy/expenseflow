# Svetainė: Node surenka React, nginx ją rodo ir /api persiunčia į api. Kontekstas – projekto šaknis.
# Versijos tikslios – atnaujinama sąmoningai.
FROM node:24.21.0-alpine AS build
WORKDIR /app
# Pirma tik paketų failai – npm ci sluoksnis lieka talpykloje, kol jie nesikeičia.
COPY web/package.json web/package-lock.json web/.npmrc ./
RUN npm ci
COPY web/ .
RUN npm run build

# nginx-unprivileged: nginx veikia ne kaip root ir klausosi 8080.
FROM nginxinc/nginx-unprivileged:1.30.6-alpine
COPY web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
