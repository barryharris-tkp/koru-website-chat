FROM node:26-bookworm-slim
WORKDIR /app
COPY --chown=node:node index.mjs speech.mjs summary.mjs knowledge.json server.mjs ./
COPY --chown=node:node migrations ./migrations
USER node
EXPOSE 8080
CMD ["node", "server.mjs"]
