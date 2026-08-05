# 第十三章 · 特性矩阵

> 一张表看清十家：语言、UI、模型支持、MCP、权限、checkpoint、并行与特色。● 支持 / ◐ 部分或有限支持 / ○ 不支持。

## 13.1 主矩阵

| 项目 | 语言 | 交互形态 | 模型支持 | MCP | 权限审批 | Checkpoint | 并行/多 Agent | 特色 |
|---|---|---|---|---|---|---|---|---|
| **codex** | Rust + TS | 终端 CLI | GPT 系列 + 兼容 API | ● | ● 三级审批+沙箱 | ● 线程历史 | ● subagents v2 | 严格沙箱 + 全自动断网 |
| **grok-build** | Rust | 全屏 TUI | Grok + 自定义（OpenAI/Anthropic 协议） | ● | ● Plan Mode+审批 | ● 有状态会话 | ● subagents+worktree | Claude Code 生态零配置兼容 |
| **opencode** | Go → TS | TUI + 桌面 App | 75+ 提供商 | ● | ● allow/deny | ● SQLite resume/revert | ◐ build/plan 双 agent | client/server 多客户端 |
| **kimi-code** | TypeScript | TUI | Kimi + OpenAI 兼容 | ● | ◐ hooks 门控 | ◐ 会话持久化迁移 | ◐ coder/explore/plan 子代理 | 视频输入 + AI 原生 MCP 配置 |
| **MiMo-Code** | TypeScript | TUI | MiMo + 75+ 兼容 | ● | ● opencode 系 | ● 四层记忆+KV-cache checkpoint | ● on-demand 子代理 | 200+ 步长程任务稳定 |
| **pi** | TypeScript | TUI | 40+ 提供商（pi-ai） | ○ | ○ 无（可选容器隔离） | ● 会话树 fork/compact | ○ 无（刻意） | 4 工具极简 + <1000 token |
| **CodePilot** | TypeScript | 桌面 GUI | 17+ 提供商 | ● | ◐ 按需（Claude Code 引擎） | ● checkpoint 回滚 | ○ | IM 远程遥控 + 双引擎 |
| **deepchat** | TypeScript | 桌面 GUI | 数十家提供商 | ● | ○ | ● tape 会话恢复 | ○ | ACP 编码 agent 集成 |
| **Kun** | TypeScript | GUI + TUI | 多厂商 + 自托管 | ● | ● 沙箱+审批 | ● 压缩/fork/恢复 | ◐ Agent Graph 委派 | 六步工作流 + 依赖图 |
| **multica** | Go + TS | Web 平台 | 无（驱动 13+ agent CLI） | ○ | ○ 委托给底层 agent | ◐ issue 状态机 | ● Squads 多 agent | agent 编排层（类 Jira） |

## 13.2 按维度观察

### 语言分布

终端原生派呈现清晰的「系统语言偏好」：codex（Rust）、grok-build（Rust）押注性能与单二进制；opencode（Go→TS）与 kimi-code、MiMo-Code、pi（TypeScript）押注生态与迭代速度。桌面派统一 TypeScript（Electron）。唯一的异类是 multica，Go 后端 + Next.js 前端，因为它的工作重心是 Web 平台而非终端。

### 交互形态

- **纯终端**：codex、pi
- **TUI（全屏/增强）**：grok-build、kimi-code、MiMo-Code、opencode（TUI+桌面）
- **桌面 GUI**：CodePilot、deepchat
- **GUI+TUI 双端**：Kun（共享运行时）
- **Web 平台**：multica

### MCP 支持

八个项目原生支持 MCP；两个例外各有理由：pi 刻意不带（极简哲学，用自研 extensions），multica 不做（它管理的是「带 MCP 的 agent」）。

### 权限哲学光谱

```
默认信任 ────────────────────────────────→ 默认怀疑
pi        deepchat  CodePilot  Kun    kimi-code  opencode  grok-build  codex
(无审批)   (委托)    (按需)    (审批)  (hooks)    (allow/deny)(Plan+审批) (沙箱+三级)
```

### Checkpoint 与记忆

- **最体系化**：MiMo-Code（四层记忆 + checkpoint 子代理 + KV-cache 继承）
- **最轻量**：pi（JSONL 会话树，fork 即 checkpoint）
- **最结构化**：opencode（SQLite，resume/retry/revert）
- **最可回放**：deepchat（tape 式会话记录）

### 并行模型

- **进程内并行子代理**：codex、grok-build（+worktree）、MiMo-Code
- **任务内委派**：Kun（Agent Graph 依赖图）
- **跨进程编排**：multica（Squads，多个独立 agent CLI）
- **刻意不做**：pi

## 13.3 一句话速记

| 需求 | 项目 |
|---|---|
| 安全优先、无人值守 | codex |
| 终端里最好的界面 | grok-build |
| 供应商中立、多端 | opencode |
| 国产 + 视频输入 | kimi-code |
| 超长任务不丢状态 | MiMo-Code |
| 极简可解释 | pi |
| 桌面 + 手机遥控 | CodePilot |
| 桌面 + 协议整合 | deepchat |
| 任务级工作流 | Kun |
| 管理一队 agent | multica |

<div class="chap-meta">
<b>下一章</b>第十四章 · 选型指南 —— 按场景走一遍决策路径
</div>
