# Runtime image for the artifact registry. The Vite bundle is built locally and
# shipped in the tarball as dist/ (so the mint-authority build value and the
# /{app}/ base path are baked at build time, not in this image). This image just
# serves dist/ and proxies the channel calls — see server.mjs.
FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production
COPY dist ./dist
COPY server.mjs ./
EXPOSE 8080
CMD ["node", "server.mjs"]
