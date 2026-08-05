# 附录 · 术语表

> 全书概念的速查字典。按主题分组，排序从「协议与接口」到「机制与设计」。

## 协议与接口

| 术语 | 全称 / 含义 | 说明 |
|---|---|---|
| **LLM** | Large Language Model | 大语言模型。harness 只调用、不训练。 |
| **Agent** | — | 能自主规划并调用工具完成任务的模型程序体；「模型 + 循环 + 工具」的合称。 |
| **Harness** | 代理框架 / 脚手架 | 驱动 agent 的工程外壳：模型调用、工具执行、上下文、权限、会话。本书主题。 |
| **Tool** | 工具 | agent 可调用的外部能力（读文件、执行命令…），通常以 JSON Schema 描述。 |
| **Tool Call** | 工具调用 | 模型在一次 turn 中产出的「我要调用某工具」的结构化请求。 |
| **Agent Loop** | Agent 循环 | 规划 → 工具调用 → 观察 → 再规划 的迭代过程，agent 的心脏（见第二章）。 |
| **Turn** | 轮次 | 模型一次完整的「输入→输出」。多轮 = 多 turn。 |
| **MCP** | Model Context Protocol | 模型上下文协议——harness 接入外部工具服务器的标准协议（HTTP/stdio/SSE/OAuth）。 |
| **ACP** | Agent Client Protocol | Agent 客户端协议——IDE/客户端接入外部 agent 引擎的标准协议。 |
| **LLMs.txt** | — | 站点向 AI 提供文档索引的约定格式（本书站点的 `/llms.txt` 即此格式）。 |
| **AGENTS.md / CLAUDE.md** | 项目指令文件 | 放在仓库根目录、agent 每次启动必读的项目级规则文件；已近事实标准。 |
| **Streamable HTTP** | — | MCP 的一种传输方式（另两种：SSE、stdio）。 |
| **openai-compatible** | OpenAI 兼容 API | 遵循 OpenAI Chat Completions 协议方言的 API——本地模型（Ollama/vLLM）与大量第三方服务由此「一配即用」。 |

## 机制与设计

| 术语 | 含义 | 书中出现处 |
|---|---|---|
| **Checkpoint** | 检查点：把任务中间状态落盘，崩溃/回滚可恢复。 | codex 线程、opencode SQLite、CodePilot 回滚、MiMo-Code 子系统 |
| **KV Cache** | 提示词缓存：模型推理时对相同前缀的缓存；共享它可让子代理「白嫖」父上下文。 | MiMo-Code checkpoint 子代理（第七章 7.3） |
| **Compaction / 压缩** | 上下文过大时压缩历史：摘要旧轮次，保住关键信息。 | Kun、opencode 等长会话 harness |
| **Subagent** | 子代理：主代理派生的受限 agent，处理子任务后结果回传。 | codex、grok-build、MiMo-Code、Kun（委派） |
| **Worktree** | git worktree：同一仓库多个工作目录，文件级隔离。 | grok-build 子代理隔离 |
| **Sandbox** | 沙箱：限制 agent 运行环境的隔离机制（断网、限定目录）。 | codex（full-auto 默认）、pi（可选容器） |
| **Approval Mode** | 审批模式：suggest / auto-edit / full-auto 等，按风险放权。 | codex 第三章 |
| **Plan Mode** | 计划模式：批准计划前禁用写操作。 | grok-build、opencode、MiMo-Code |
| **Hooks** | 生命周期钩子：在特定事件（命令前/会话开始时）挂自定义逻辑。 | kimi-code 门控、grok-build、Kun |
| **Skills** | 技能：markdown 声明式定义的可复用能力（提示词即能力）。 | 各家扩展体系 |
| **Session** | 会话：一次任务的消息与状态集合；可持久化、恢复。 | 各家会话层 |
| **Tape** | 磁带式会话记录：结构化、可回放、可恢复的会话模型。 | deepchat 第十章 |
| **FTS5** | SQLite 全文检索扩展。 | MiMo-Code tasks/ 日志检索 |
| **pgvector** | PostgreSQL 向量检索扩展。 | multica 的 skill 语义检索 |
| **Agent Graph** | agent 依赖图：把任务拆成带依赖的节点图，委派子代理逐节点执行。 | Kun 第十一章 |
| **Squad** | 小队：lead agent 将 issue 路由给多个 agent 的分工模式。 | multica |
| **Autopilot** | 自动驾驶仪：cron/webhook 触发的定时派单。 | multica |
| **Workspace** | 工作区：平台内的项目/团队隔离单元。 | multica |
| **TUI** | Text User Interface：全屏终端界面（区别于纯命令行）。 | grok-build、opencode 等 |
| **LSP** | Language Server Protocol：语言服务器协议，提供跳转/符号等 IDE 级能力。 | opencode 40+ 语言 |
| **OAuth** | 开放授权：MCP/模型平台的登录认证方式。 | kimi-code、grok-build |
| **Judge 模型** | 独立于执行模型的验收模型，复核「任务是否真完成」。 | MiMo-Code `/goal` |
| **PolyForm Noncommercial** | 许可证：个人/学习免费，商业使用受限。 | Kun |
| **BSL-1.1** | Business Source License：源码可用但商用受条款限制，到日期自动转开源。 | CodePilot（2029 转 Apache-2.0） |
