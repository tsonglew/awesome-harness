# 第五章 · opencode（SST）

> 开源的终端 AI 编码 agent——Claude Code 的**供应商中立平替**。它的杀手锏是 client/server 架构：一个本地 server 管 AI、文件与状态，TUI、桌面 App、浏览器、IDE 都能连上它。

<div class="chap-meta">
<b>仓库</b> github.com/sst/opencode（现归属 anomalyco/opencode） · <b>作者</b> SST / Anomaly 团队（最早为 opencode-ai） · <b>语言</b> Go → TypeScript（迁移中） · <b>许可证</b> MIT · <b>stars</b> ≈ 190k（2026-08）
</div>

## 5.1 项目概况

opencode 是开源社区「不想被单一厂商绑定的 Claude Code 替代品」浪潮里跑得最快的一个，也是本书收录项目中 star 最多的。它的起点很朴素——一个 Go 写的终端 agent——如今长成了**一个运行时 + 多端界面**的家族：TUI、桌面 App（beta）、Web 界面，以及经 ACP 协议接入的 IDE 客户端。支撑这种多端形态的，就是它从一开始就坚持的 client/server 架构。

## 5.2 核心功能

- **client/server 架构**：本地 server 负责模型调用、文件操作与状态管理；多个客户端（TUI、桌面、Web、IDE）可同时连到同一个 server——这是它与「单进程 CLI」类 harness 的根本分野。
- **终端 TUI + 桌面 App（beta）**：macOS / Windows / Linux；TUI 为 vim 风格键位，桌面 App 面向图形界面用户。
- **内置 build / plan 双 agent**：Tab 键切换；plan 模式只读，执行 bash 需单独授权；另有 `@general` 子 agent 处理通用任务。
- **MCP 一等公民**：stdio / SSE / Streamable HTTP 三种传输、OAuth 认证、allow / deny 权限控制；配置 schema 兼容 Claude Code 的 `mcpServers`——迁过来零改动。
- **SQLite 会话持久化**：支持 resume / retry / revert（回滚到历史会话点）与 export / import——会话是可搬迁的资产。
- **LSP 集成**：40+ 语言的智能感知，跳转定义、符号搜索类操作走语言服务而不是纯文本。
- **headless 模式**：`opencode run` 无头执行，供 CI / 脚本调用。
- **75+ 模型提供商**：Anthropic、OpenAI、Google、Bedrock……以及 Ollama / LM Studio / vLLM 等本地模型——通过 openai-compatible 协议全兼容。

## 5.3 实现方式解剖

- **单二进制 CLI**：一条命令装完，无运行时依赖。
- **TUI 与语言**：TUI 原用 Go（Bubble Tea 框架，vim 风格键位），正在整体迁移至 TypeScript monorepo（bun + turbo）——一次罕见的主力语言切换，动因是复用前端生态与加快迭代。
- **模型层**：Vercel AI SDK + models.dev 目录。AI SDK 把各家的 API 方言统一成一个接口，models.dev 提供模型元数据目录——「加一个新模型」变成改一行配置。
- **扩展体系**：插件（plugins）、agent 定义、skills（markdown frontmatter 声明式技能）——用 Markdown 定义能力的思路与 Claude Code 系一致。
- **状态**：SQLite 存会话，支持多会话并行（可在多个分支/任务间切换）。

## 5.4 端到端工作流

```
$ opencode                                        ← 启动 TUI
你：看看这个 repo 的架构，然后给 auth 模块加个 JWT 刷新
opencode（build agent）：
  → 读 AGENTS.md 项目规则 → LSP 定位 auth 模块 → 搜索相关调用
  → 展示计划 → 你批准 → 修改文件 → 运行测试 → 汇报
你：Tab 切到 plan 模式问「如果改用 session 方案呢？」
  → plan agent 只读对比 → 出方案 → 不落盘，等你决定
$ opencode run "跑一下所有 lint 并修掉"           ← headless 模式
$ opencode --continue                             ← 恢复上次会话（SQLite 里）
```

## 5.5 它不适合什么

- **需要「一套架构吃十年」的企业**：正在从 Go 迁到 TypeScript，主力语言切换期意味着 API/生态可能变——喜欢稳定的团队可以等迁移尘埃落定。
- **重度依赖 GUI 的用户**：桌面 App 仍是 beta，主力界面是终端 TUI。
- **追求「开箱即出活」的用户**：模型需要自己配（它不自带任何模型订阅），本地模型则要求你有 Ollama / vLLM 等环境。
- **与 codex 相比**：没有 codex 那样严格的沙箱与全自动断网模式——它的权限模型是 allow/deny 审批式，而非环境隔离式。

## 5.6 快速上手

```bash
# 官方安装脚本（或 Homebrew / npm）
curl -fsSL https://opencode.ai/install | bash
opencode                          # 启动 TUI
opencode run "任务"               # headless 单发
opencode --continue               # 恢复会话
# 模型配置：~/.config/opencode/ 或项目内 opencode.json
```

## 5.7 本章小结

opencode 给行业的关键词是**解耦**：把「模型、工具、状态」与「界面」分开，一个 server 喂四个客户端；把「模型供应商」从架构里抽掉，让本地模型和云端模型同权。它的 star 数说明「Claude Code 的平替」是真实需求，而 client/server 架构则是它面对多端需求时给出的答案。值得一提的是 MiMo-Code（第七章）fork 自它——opencode 是开源 harness 里被「再创作」最多的一块土壤。

<div class="chap-meta">
<b>下一章</b>第六章 · kimi-code —— 单二进制国产 CLI：视频输入与 AI 原生 MCP 配置
</div>
