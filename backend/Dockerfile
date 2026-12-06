# Milk Chain backend for Cloud Run. Built by backend/scripts/deploy-cloudrun.ps1 from a staging folder
# that contains ONLY: backend/{package.json,package-lock.json,tsconfig.json,src} and docs/deployments.json.
# No .env, no private keys: the server needs none (secrets come from Secret Manager at runtime).
FROM node:24-slim

WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --no-audit --no-fund && npm cache clean --force

COPY backend/tsconfig.json ./
COPY backend/src ./src
# Public, committed record of every Sepolia transaction (read by src/integrations/chain-records.ts).
COPY docs/deployments.json /app/docs/deployments.json

ENV NODE_ENV=production
USER node
EXPOSE 8080
CMD ["node", "--import", "tsx", "src/server.ts"]
