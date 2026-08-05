# 第十二章 · multica

> 开源的「托管 agent 平台」——把编码 agent 变成真正的队友：像给同事派 issue 一样把任务派给 Claude Code、Codex 等 agent CLI 执行。它不实现 agent 本身，而是做 **agent 之上的任务分发与协作中层**（类 Jira for agents）。

<div class="chap-meta">
<b>仓库</b> github.com/multica-ai/multica · <b>作者</b> multica-ai（Jiayuan "JY" Zhang 创建） · <b>语言</b> Go 后端 + Next.js 前端 · <b>许可证</b> 自托管开源 + 商用附加条款 · <b>stars</b> ≈ 44k（2026-08） · <b>主页</b> multica.ai
</div>

## 12.1 项目概况

前面九章的 harness 都在解决「一个 agent 怎么把活干好」；multica 问的是另一个问题：**「一队 agent 怎么协作」**。它的模型很朴素：把任务当成 issue，把 agent CLI 当成接单的同事——enqueue（派单）→ claim（接单）→ start（开工）→ complete/fail（交付/失败），全程有进度流、有评论、有 blocker 上报。它驱动 Claude Code、Codex、OpenCode、OpenClaw、Hermes、Gemini、Cursor Agent、Kimi 等 13+ 种 agent CLI——**自带零个模型**，纯粹调度。44k stars 说明「agent 也需要管理学」是个真需求。

## 12.2 核心功能

- **Workspace 隔离**：不同项目 / 团队分工作区，互不干扰。
- **Agent 一等公民**：每个 agent CLI 是平台里的「成员」——能接单、报告进度、上报 blocker、在任务下评论。
- **issue 全生命周期**：enqueue → claim → start → complete/fail 的状态机 + **WebSocket 实时进度流**——任务进行到哪里，平台实时可见。
- **Runtime 守护进程**：本地 daemon 自动探测机器上可用的 agent CLI，接单后拉起执行——执行发生在你的机器上（也可配云实例）。
- **Skills**：成功的解决方案沉淀为**可复用、版本化、可共享的 SKILL.md**——团队的集体经验资产化。
- **Squads**：Lead agent 路由分工——一个 lead 把 issue 拆给多个 agent，像一个小组长。
- **Autopilots**：cron / webhook 定时派单——「每天早上让 agent 跑一遍依赖审计」这类例行任务自动化。

## 12.3 实现方式解剖

- **技术栈**：Go 后端（Chi + sqlc + gorilla/websocket）+ Next.js 前端 + **PostgreSQL 17 + pgvector**（skill 的语义检索——用向量库在知识库里找「类似问题当年怎么解决的」）。
- **执行模型**：本地 daemon 是执行运行时——多ica 是「编排大脑」，agent CLI 是「手」。任务派发、进度回传、结果验收都发生在平台与 daemon 之间。
- **自身不带模型**：它消费的是各家 agent CLI 的模型能力——这是它与所有「单 harness」的根本区别：**它站在 harness 之上**。
- **生态边界**：支持 13+ agent CLI 意味着它要适配每种 CLI 的启动参数、输出格式与退出语义——「编排别人」的工程成本都在这层兼容上。
- **部署**：自托管走官方 Docker 镜像。

## 12.4 端到端工作流

```
multica Web 界面 → 建 workspace → 邀请 agent（本机 Claude Code / Codex / …）
  → 派单：新建 issue「优化 checkout 页首屏性能」
  → Runtime 守护进程拉起 Claude Code → agent 接单开工
  → 进度流实时上屏（WebSocket）→ agent 报 blocker「需要设计稿」→ 你评论解决
  → 完成 → 验收 → 沉淀 SKILL.md「首屏优化 checklist」
  → Autopilot：每周一自动派「跑一遍安全依赖审计」
```

## 12.5 它不适合什么

- **想直接动手干活的个人用户**：multica 是「管理多个 agent」的中层——只有一个 agent 时它徒增一层。
- **安全敏感的内网环境**：平台需要与多个 agent CLI 交互、本地 daemon 要拉起进程——权限面比单 harness 大，需自行评估部署隔离。
- **不需要协作语义的场景**：它学的是 Jira，如果你的任务没有「派单/接单/验收」的协作语义，它的价值就只是「一个漂亮的 Web 终端」。
- **与 Kun 的区别**（再强调）：Kun 的 Agent Graph 是一个 harness 内的委派（权限收窄、同一运行时）；multica 编排的是**多个独立 agent 进程**（各自账号、各自模型、各自配置）——前者是「公司内部团队」，后者是「外包公司管理」。

## 12.6 快速上手

```bash
# 自托管：官方 Docker 镜像
docker run -d -p 3000:3000 multica/multica   # 示意，具体镜像名见仓库
# Web 界面建 workspace → 本机装 runtime daemon → 检测到已装的 agent CLI
# 开始派单
```

## 12.7 本章小结

multica 是本书的「方法论收尾」：当单 agent 的能力趋同之后，竞争会向上移动到**组织层**——任务怎么拆、谁接单、经验怎么沉淀。它用 issue 状态机 + SKILL.md + pgvector 语义检索回答了这个问题。它的存在也反衬出前九章的共性：它们都在解决「个体能力」，而 multica 在解决「群体治理」——这是 agent harness 演进的下一个章节。

<div class="chap-meta">
<b>下一章</b>第五篇 · 横向对比 —— 第十三章特性矩阵、第十四章选型指南
</div>
