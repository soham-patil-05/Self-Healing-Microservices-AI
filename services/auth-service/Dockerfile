FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

ENV CHAOS_MODE=NONE
ENV PORT=3002
ENV SERVICE_NAME=auth-service

EXPOSE 3002

CMD ["node", "index.js"]
