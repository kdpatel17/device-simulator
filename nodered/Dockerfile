FROM nodered/node-red:5.0.1-24
USER root
RUN mkdir /app && chown node-red:node-red /app
USER node-red
WORKDIR /app
COPY --chown=node-red:node-red package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY --chown=node-red:node-red . ./
ENTRYPOINT ["node", "/usr/src/node-red/node_modules/node-red/red.js", "--userDir", "/app"]
CMD []
