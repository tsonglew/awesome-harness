# awesome-harness

📖 **Agent Harness 全景** —— 十家开源 Agent Harness 的功能与实现方式研究，以「书」的形式组织：

像读一本书一样理解终端编码代理：从「什么是 Agent Harness」到逐家解剖 codex、grok-build、opencode、kimi-code、MiMo-Code、pi、CodePilot、deepchat、Kun、multica 的实现方式，再到横向对比与选型指南。

🌐 站点: <https://tsonglew.github.io/awesome-harness>

## 内容结构

| 篇 | 章 | 内容 |
|---|---|---|
| 前言 | — | 缘起、范围、勘误 |
| 第一篇 · 总论 | 第 1–2 章 | 什么是 Agent Harness / 解剖一个 Harness |
| 第二篇 · 终端原生派 | 第 3–8 章 | codex、grok-build、opencode、kimi-code、MiMo-Code、pi |
| 第三篇 · 桌面与工作台派 | 第 9–11 章 | CodePilot、deepchat、Kun |
| 第四篇 · 编排平台派 | 第 12 章 | multica |
| 第五篇 · 横向对比 | 第 13–14 章 | 特性矩阵 / 选型指南 |
| 附录 | — | 术语表 |

另有 [llms.txt](https://tsonglew.github.io/awesome-harness/llms.txt) 提供给 AI 的文档索引。

## 本地开发

```bash
pnpm install          # 安装依赖（Node ≥ 18）
pnpm docs:dev         # 本地预览 http://localhost:5173/awesome-harness/
pnpm docs:build       # 构建到 docs/.vitepress/dist
pnpm docs:preview     # 预览构建产物
```

内容在 `docs/` 下，每章一个 markdown 文件（详见 `docs/.vitepress/config.mjs` 的侧边栏结构）。

## 部署

推送 `main` 即触发 GitHub Actions（`.github/workflows/deploy.yml`）构建并发布到 GitHub Pages（Actions 构建方式）。首次部署需在仓库 Settings → Pages 确认 Source 为 **GitHub Actions**。
