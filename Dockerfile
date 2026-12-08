FROM gcr.io/distroless/nodejs24-debian13

WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    NOTES_FILE=/data/notes.json

COPY --from=deps --chown=65532:0 /app/node_modules ./node_modules

COPY --from=deps --chown=65532:0 /data /data

COPY --chown=65532:0 . .

USER 65532:0

EXPOSE 3000

CMD ["src/server.js"]
