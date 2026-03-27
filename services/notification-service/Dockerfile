FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

ENV CHAOS_MODE=NONE
ENV PORT=3004
ENV SERVICE_NAME=notification-service
ENV KAFKA_BROKER=kafka:9092
ENV KAFKA_TOPIC=service-logs

EXPOSE 3004

CMD ["npm", "start"]
