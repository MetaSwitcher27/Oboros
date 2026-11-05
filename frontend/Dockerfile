FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
# Les rewrites sont figés au build : l'URL du backend doit être connue ici.
ARG BACKEND_URL=http://backend:8000
ENV BACKEND_URL=$BACKEND_URL
RUN npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production BACKEND_URL=http://backend:8000
COPY --from=build /app ./
USER node
EXPOSE 3000
CMD ["npm", "start"]
