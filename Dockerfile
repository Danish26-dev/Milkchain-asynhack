# Milk Chain frontend (React/Vite PWA) for Google Cloud Run.
#
# Stage 1 builds the static app; stage 2 serves it with nginx on Cloud Run's $PORT.
#
# VITE_* values are compiled into the JavaScript at build time, so they are build arguments, not
# runtime variables. Every value below is PUBLIC (it ships to every browser). Never pass a secret
# here: private keys, API keys and the QR token secret belong to the backend (Secret Manager).

# Node 24 ships npm 11, the version package-lock.json was written with (npm 10 rejects its peer entries).
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .

ARG VITE_APP_MODE=live
ARG VITE_API_BASE_URL=https://milkchain-api-742778314054.asia-south1.run.app/api
ARG VITE_PUBLIC_APP_URL=https://milkchain-frontend-742778314054.asia-south1.run.app
ARG VITE_CHAIN_ID=11155111
ARG VITE_ENS_PARENT_NAME=milkchain.eth
ARG VITE_ENS_UNIVERSAL_RESOLVER=0x24e1d8e068620b647ca097f961a61055f4f42d72
ARG VITE_BATCH_REGISTRY_ADDRESS=0x9bfba648cda3f51d48070b81e34b8976a7d7ef31
ARG VITE_GOVERNED_ACCOUNT_ADDRESS=0x281F96AF02a2dA86B2505D53441694bf3DEDe306
ARG VITE_WALLETCONNECT_PROJECT_ID=
# public Sepolia RPC that served every ENS, receipt and bytecode call in testing; the app also
# falls back to Tenderly and viem's default (src/config/chain.ts)
ARG VITE_RPC_URL=https://ethereum-sepolia-rpc.publicnode.com

ENV VITE_APP_MODE=$VITE_APP_MODE \
    VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_PUBLIC_APP_URL=$VITE_PUBLIC_APP_URL \
    VITE_CHAIN_ID=$VITE_CHAIN_ID \
    VITE_ENS_PARENT_NAME=$VITE_ENS_PARENT_NAME \
    VITE_ENS_UNIVERSAL_RESOLVER=$VITE_ENS_UNIVERSAL_RESOLVER \
    VITE_BATCH_REGISTRY_ADDRESS=$VITE_BATCH_REGISTRY_ADDRESS \
    VITE_GOVERNED_ACCOUNT_ADDRESS=$VITE_GOVERNED_ACCOUNT_ADDRESS \
    VITE_WALLETCONNECT_PROJECT_ID=$VITE_WALLETCONNECT_PROJECT_ID \
    VITE_RPC_URL=$VITE_RPC_URL

RUN npm run build

FROM nginx:1.27-alpine
# The official image renders /etc/nginx/templates/*.template with envsubst at start-up, so the
# server listens on whatever $PORT Cloud Run injects (8080 by default).
ENV PORT=8080
COPY deploy/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY deploy/nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
