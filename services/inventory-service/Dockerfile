FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

ENV CHAOS_MODE=NONE
ENV PORT=3003
ENV SERVICE_NAME=inventory-service
ENV KAFKA_BROKER=kafka:9092
ENV KAFKA_TOPIC=service-logs

EXPOSE 3003

CMD ["npm", "start"]
