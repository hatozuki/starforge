# STARFORGE のゲームサーバーを Hugging Face Spaces（Docker）で動かす。
# この Dockerfile を Space に置くだけで、GitHub の hatozuki/starforge の最新の main を取ってきて組み立てる。
# Space の Settings → Variables and secrets の「Secrets」に DATABASE_URL（Neon）と CHAT_KEY を入れる（ここには書かない）
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates python3 make g++ && rm -rf /var/lib/apt/lists/*
WORKDIR /app
# main が更新されていたら、組み立て直す時に必ず最新を取ってくる（古い控えを使わない）
ADD https://api.github.com/repos/hatozuki/starforge/commits/main /tmp/latest.json
RUN git clone --depth 1 https://github.com/hatozuki/starforge.git . && npm ci && npm run build:server
ENV NODE_ENV=production PORT=7860 ALLOWED_ORIGINS=https://hatozuki.github.io
EXPOSE 7860
CMD ["node", "dist/server.mjs"]
