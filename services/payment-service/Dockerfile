FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

ENV SERVICE_NAME=payment-service
ENV PORT=3001
ENV KAFKA_BROKER=kafka:9092
ENV KAFKA_TOPIC=service-logs
ENV CHAOS_MODE=NONE

EXPOSE 3001

CMD ["npm", "start"]
