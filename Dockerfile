# Dockerfile del SPA meeting-room-booking-view (CON1/NFR2.1).
# Multi-stage: build con npm/Node, servir el dist estático con nginx.
# El origen local es http://localhost:5173 (mapear el puerto del contenedor
# a 5173 al ejecutarlo, p. ej. `docker run -p 5173:80`).
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit

COPY . .
RUN npm run build

FROM nginx:1.27-alpine
# Configuración del SPA: assets estáticos + proxy /api/ hacia la API
# (servicio `api` de la red compartida meeting-room-booking-net).
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
