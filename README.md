# OmniMedia Hub — 企业级自媒体全平台工作台

多租户、可白标换肤、支持企业私有化交付的自媒体全平台分发中控与数据监控工作台（以「羽泰」企业自媒体为样板）。

## 技术栈
- **前端工作台**：Next.js (App Router) + TypeScript + Tailwind CSS
- **后端 API & 调度中枢**：NestJS + Prisma + PostgreSQL + Redis
- **本地发布执行端**：Chrome Extension (Manifest V3) — 复用本地真实浏览器登录态，安全防风控
- **私有化编排**：Docker Compose (`deploy/docker-compose.yml`)

## 快速启动
```bash
cp .env.example .env
docker compose -f deploy/docker-compose.yml up -d
pnpm install
pnpm db:push && pnpm db:seed
pnpm dev
```

启动后访问 `http://localhost:3000`。
