# 第十四章 · 选型指南

> 没有最好的 harness，只有最合适的。本章按「你要解决什么问题」出发，走一遍决策路径。

## 14.1 决策树

```
你要用 agent 解决什么？
│
├─ 一个人干活（单 agent）
│   │
│   ├─ 在终端里干 → 你喜欢什么样的终端？
│   │   ├─ 朴素、可靠、安全第一 ……… codex（第三章）
│   │   ├─ 界面要漂亮、要看得清楚 …… grok-build（第四章）
│   │   ├─ 不想绑定厂商、要本地模型 … opencode（第五章）
│   │   ├─ 用 Kimi 模型 / 想要视频输入 … kimi-code（第六章）
│   │   ├─ 任务很长（100+ 步）不丢状态 … MiMo-Code（第七章）
│   │   └─ 要完全可解释、最小依赖 …… pi（第八章）
│   │
│   ├─ 在桌面 GUI 里干 → 你更看重什么？
│   │   ├─ 手机遥控 + 混用 Claude Code … CodePilot（第九章）
│   │   └─ 协议整合 + 会话可回放 ……… deepchat（第十章）
│   │
│   └─ 任务很复杂、要流程化组织 ……… Kun（第十一章）
│
└─ 管理一队 agent / 团队协作 ………… multica（第十二章）
```

## 14.2 按场景详解

### 场景一：安全敏感，需要无人值守跑批

**→ codex**。它是唯一把「全自动 + 沙箱断网」做成一等模式的 harness：full-auto 下 agent 断网、被限制在工作目录，无人监督也能放心跑。`suggest` → `auto-edit` → `full-auto` 的三级模式让你按任务风险放权。适合：CI 修复、批量重构、夜跑任务。

### 场景二：想要「终端里最好的界面」

**→ grok-build**。全屏 TUI + 鼠标 + 内联 diff，接近 IDE 的观感；subagents 带 worktree 隔离，适合并行开发多个独立功能。如果你已经有一堆 Claude Code 的 skills / hooks / MCP 配置，它零配置全兼容——迁移成本最低。

### 场景三：不想被任何厂商绑定

**→ opencode**。75+ 提供商 + 本地模型（Ollama / LM Studio / vLLM）同权，MCP 配置兼容 Claude Code schema；client/server 架构让 TUI、桌面、IDE 共用同一个 server。适合：团队统一工具、多模型切换频繁、本地离线场景。

### 场景四：国产模型用户 / 需要「把问题说清楚」的输入

**→ kimi-code**。Kimi 订阅开箱即用，视频输入（拖录屏转代码）与 AI 原生 MCP 配置（`/mcp-config` 对话式配工具）是独门功夫；单二进制免 Node 的分发对机器环境最友好。

### 场景五：长程大任务（重构 monorepo、跨 100+ 步）

**→ MiMo-Code**。四层记忆 + KV-cache checkpoint 子代理 + judge 验收，专治「中途失忆」「过早收尾」。同样基于 opencode 的生态，习惯近似，上手平滑。

### 场景六：极简主义 / 想搞懂 agent 到底在干什么 / 开发者想复用组件

**→ pi**。四个工具、<1000 token 提示词，每个动作都可解释；`pi-ai` / `pi-agent-core` 是可直接复用的 agent 开发积木。适合：学习 agent 原理、构建自己的 agent、对「黑盒」零容忍的用户。

### 场景七：桌面工作流 + 人在别处

**→ CodePilot**（重遥控与双引擎）或 **deepchat**（重协议整合与可回放会话）。要手机/IM 遥控就选 CodePilot；要让 Claude Code 等 ACP agent 在 GUI 里可视化干活、会话像磁带一样可回放，选 deepchat。

### 场景八：复杂任务要「流程化组织」

**→ Kun**。Clarify → 设计 → 计划 → 编码 → 评审 → 交付的六步流 + Agent Graph 依赖图委派，任务可暂停、可重试、可逐节点验收。注意许可证（PolyForm Noncommercial）对商业使用的限制。

### 场景九：你有一队 agent / 一个团队要协作

**→ multica**。把任务派给 Claude Code / Codex 等多个 agent CLI 执行，issue 全生命周期 + 实时进度 + SKILL.md 经验沉淀。适合：agent 已成为团队生产力的组织。

## 14.3 组合拳

选型不必唯一。本书收录项目相互兼容是常态：

- **codex + multica**：multica 驱动 codex 全自动跑批，平台管派单与验收；
- **deepchat + 任一 ACP agent**：终端 agent 获得 GUI 驾驶舱；
- **pi-ai + 自研**：用 pi 的组件搭自己的 agent，再接入 MiMo-Code 的记忆思路。

## 14.4 选择前的最后提醒

1. **许可证优先**：CodePilot（BSL-1.1，2029 转 Apache）、Kun（PolyForm Noncommercial）、multica（商用附加条款）——商用前先核对；
2. **生态兼容性**：如果你已有 Claude Code 资产（skills/hooks/MCP 配置），grok-build、opencode 的兼容成本最低；
3. **长任务 ≠ 短任务**：MiMo-Code 的记忆体系在短任务上是负担，pi 的极简在长任务上是短板——按任务形态选，而不是按名气选。

<div class="chap-meta">
<b>附录</b>术语表 —— 全书概念的速查字典
</div>
