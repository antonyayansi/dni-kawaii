FROM oven/bun:1

WORKDIR /app

COPY --chown=bun:bun package.json bun.lock tsconfig.json index.ts ./
COPY --chown=bun:bun src ./src

USER bun

ENV HOST=0.0.0.0
ENV PORT=3200

EXPOSE 3200

CMD ["bun", "run", "index.ts", "serve"]
