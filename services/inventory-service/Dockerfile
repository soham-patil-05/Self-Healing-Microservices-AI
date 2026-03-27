FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

ENV CHAOS_MODE=NONE
ENV PORT=3003
ENV SERVICE_NAME=inventory-service

EXPOSE 3003

CMD ["node", "index.js"]
