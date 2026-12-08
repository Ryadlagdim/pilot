FROM node:22-alpine
WORKDIR /app
COPY package.json ./
COPY src ./src
COPY web ./web
COPY server ./server
ENV PORT=3000 PRESET=shop PILOT_DATA=/data
VOLUME /data
EXPOSE 3000
CMD ["node", "server/server.js"]
