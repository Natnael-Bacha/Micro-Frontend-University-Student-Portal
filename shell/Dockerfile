FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_AUTH_URL=http://localhost:8004
ARG VITE_COURSES_URL=http://localhost:8001
ARG VITE_NOTIFICATION_URL=http://localhost:8005

ENV VITE_AUTH_SERVICE_URL=$VITE_AUTH_URL \
    VITE_COURSES_API_URL=$VITE_COURSES_URL \
    VITE_NOTIFICATION_URL=$VITE_NOTIFICATION_URL \
    VITE_COURSES_REMOTE_URL=http://localhost:5001

RUN npm run build

FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
