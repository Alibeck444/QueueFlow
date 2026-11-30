# Этап 1: собираем React-приложение
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
# install, а не ci: lock-файл создан в Windows и мог не содержать зависимостей для Linux
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

# Этап 2: отдаём готовую статику через nginx
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80