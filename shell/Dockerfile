FROM node:22-alpine AS build

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_AUTH_URL=http://localhost:8004
ARG VITE_COURSES_URL=http://localhost:8001
ARG VITE_GRADES_URL=http://localhost:8002
ARG VITE_PAYMENTS_URL=http://localhost:8003
ARG VITE_NOTIFICATION_URL=http://localhost:8005
ARG VITE_COURSES_REMOTE_URL=http://localhost:5001
ARG VITE_GRADES_REMOTE_URL=http://localhost:5002
ARG VITE_PAYMENTS_REMOTE_URL=http://localhost:5003

ENV VITE_AUTH_SERVICE_URL=$VITE_AUTH_URL \
    VITE_COURSES_API_URL=$VITE_COURSES_URL \
    VITE_GRADES_API_URL=$VITE_GRADES_URL \
    VITE_PAYMENTS_API_URL=$VITE_PAYMENTS_URL \
    VITE_NOTIFICATION_URL=$VITE_NOTIFICATION_URL \
    VITE_COURSES_REMOTE_URL=$VITE_COURSES_REMOTE_URL \
    VITE_GRADES_REMOTE_URL=$VITE_GRADES_REMOTE_URL \
    VITE_PAYMENTS_REMOTE_URL=$VITE_PAYMENTS_REMOTE_URL

RUN npm run build

FROM nginx:alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
