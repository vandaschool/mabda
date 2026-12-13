FROM node:24-alpine
WORKDIR /app
COPY --chown=node:node holdings.mjs icon.png manifest.webmanifest server.mjs app.js index.html font.woff2 copper.jpg OFL.txt ./
RUN mkdir -p /data && chown node:node /data
ENV DATA_DIR=/data PORT=3000
USER node
EXPOSE 3000
CMD ["node","server.mjs"]
