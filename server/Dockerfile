# Cardsenal API on Cloud Run. Node runs the TypeScript sources directly (type stripping),
# so there is no build step.
FROM node:24-slim

ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY src ./src
# Images of the product page (/)
COPY site ./site

USER node
# Cloud Run sets PORT (8080)
CMD ["node", "src/index.ts"]
