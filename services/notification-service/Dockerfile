FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

ENV CHAOS_MODE=NONE
ENV PORT=3004
ENV SERVICE_NAME=notification-service

EXPOSE 3004

CMD ["node", "index.js"]
