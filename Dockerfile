FROM node:24-alpine AS verified
WORKDIR /app
COPY --chmod=0644 holdings.mjs icon.png manifest.webmanifest server.mjs app.js index.html font.woff2 copper.jpg OFL.txt ./
COPY --chmod=0644 test.mjs ./
USER node
# Run against an isolated database while building, never against the mounted data.
RUN node --check app.js && node --check server.mjs && node test.mjs

FROM node:24-alpine
WORKDIR /app
COPY --from=verified /app/holdings.mjs /app/icon.png /app/manifest.webmanifest /app/server.mjs /app/app.js /app/index.html /app/font.woff2 /app/copper.jpg /app/OFL.txt ./
RUN mkdir -p /data && chown node:node /data
ENV DATA_DIR=/data PORT=3000
USER node
EXPOSE 3000
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s --retries=3 CMD ["node","-e","fetch('http://127.0.0.1:'+process.env.PORT+'/health',{signal:AbortSignal.timeout(3500)}).then(async r=>{if(!r.ok||(await r.json()).ok!==1)process.exit(1)}).catch(()=>process.exit(1))"]
CMD ["node","server.mjs"]
