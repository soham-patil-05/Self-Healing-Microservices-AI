FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

ENV SERVICE_NAME=auth-service
ENV PORT=3002
ENV KAFKA_BROKER=kafka:9092
ENV KAFKA_TOPIC=service-logs
ENV CHAOS_MODE=NONE

EXPOSE 3002

CMD ["npm", "start"]
