FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

# CHAOS_MODE controls the failure type injected into this service
# Values: NONE | CRASH | HIGH_LATENCY | HIGH_ERROR_RATE | CPU_SPIKE | MEMORY_LEAK
ENV CHAOS_MODE=NONE
ENV PORT=3001
ENV SERVICE_NAME=payment-service

EXPOSE 3001

CMD ["node", "index.js"]
