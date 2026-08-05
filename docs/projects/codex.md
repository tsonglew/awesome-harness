# 第三章 · codex（OpenAI）

> OpenAI 的官方终端编码 agent——「跑在终端里的轻量编码代理」。它把「安全」做成了一门工程：沙箱、三级审批、全自动断网模式，从设计上就不允许 agent 在无人监督时乱来。

<div class="chap-meta">
<b>仓库</b> github.com/openai/codex · <b>作者</b> OpenAI · <b>语言</b> Rust 核心 + TypeScript 层 · <b>许可证</b> Apache-2.0 · <b>stars</b> ≈ 104k（2026-08）
</div>

## 3.1 项目概况

codex 于 2025 年 4 月随 GPT-5 一同发布，是 OpenAI 对「终端编码 agent」的官方回答。它不追求花哨的界面——一个朴素的终端会话——而是把全部功力用在**控制力**上：你能精确控制 agent 每一步能碰到什么、能改什么、在什么环境下跑。它也是目前唯一把「全自动 + 沙箱断网」作为一等模式的头部 harness。约 104k stars 让它稳居终端 agent 的第一梯队。

## 3.2 核心功能

- **四种运行方式**：交互式会话、单次 prompt（`-p`）、静默模式（`-q`）、全自动模式（`--approval-mode full-auto`）。前三种服务「人机协作」，第四种服务「放权跑批」。
- **默认沙箱**：full-auto 模式下自动启用——**断网**并限制文件系统访问范围，agent 只能在自己的一亩三分地里干活，无法外联、无法越界。
- **三级审批模式**：`suggest`（只读，先出提案不改文件）→ `auto-edit`（允许修改文件）→ `full-auto`（全自动）。任务风险决定模式，而不是让每一步都打断用户。
- **subagents 并行子任务**（multi-agent v2）：主代理可派生子代理并行处理子任务，子模型与并发度均可配置——代码审查、跨文件调研这类可并行任务收益最大。
- **MCP 客户端**：接入任意 MCP 工具服务器。
- **AGENTS.md 项目指令** + `~/.codex/config.toml` 全局配置：项目级规则（怎么跑测试、什么不能碰）与用户级偏好分离。
- **多模态输入**：可以直接贴截图，让 agent「看」着界面/报错去修。
- **线程历史**：会话分页、`--resume` 恢复、历史搜索。
- **`/import` 迁移**：从 Cursor、Claude Code 把设置与会话一键搬过来。

## 3.3 实现方式解剖

- **双语言架构**：核心推理与工具执行在 Rust（`codex-rs`），CLI 与 SDK 在 TypeScript 层。Rust 的选择给了它内存安全、单二进制分发与低启动开销——终端工具的体感关键。
- **构建体系**：Bazel + pnpm workspace，Nix flake 可用；对上游无依赖，自托管完整。
- **Agent 循环**：标准的 turn-based 循环——模型响应 → 工具调用 → 执行 → 反馈迭代；流式输出到终端，`-p` 模式支持 JSON 输出供脚本消费。
- **认证与模型**：ChatGPT 账户（Plus/Pro/Team）或 API key；模型为 GPT 系列，且兼容**任意** OpenAI Chat Completions 协议的提供商——OpenRouter、Azure、Gemini、Ollama、DeepSeek、xAI、Groq 等都能配进去。
- **工具集**：读写文件、执行命令、搜索（grep/LSP 类）、MCP 扩展；全自动模式下命令在沙箱内执行。

## 3.4 端到端工作流

以「修一个 CI 挂掉的测试」为例：

```
$ codex                                          ← 进入交互会话
你：tests 挂了，帮我看看
codex：我先跑一遍确认失败原因（suggest 模式：只读诊断）
  → 运行 pnpm test → 复现失败 → 定位到 timezone 相关的断言
你：批准 auto-edit
codex：修改 src/utils/date.ts → 重跑测试 → 全绿
  → 展示 diff → 等待你确认提交
$ codex --approval-mode full-auto -q "顺带把 CI 里的 cache 也修了"
  → 进入沙箱：断网、限工作目录 → 自主诊断 → 修改 → 跑测试 → 汇报
$ codex --resume                                   ← 下次接着干
```

## 3.5 它不适合什么

- **没有 ChatGPT 订阅、也不想配第三方 key 的用户**：认证是硬门槛（虽然支持 API key 与兼容提供商，但主力路径是订阅）。
- **重度 GUI 偏好者**：codex 是纯粹的终端工具，没有桌面版、没有可视化面板；看 diff 靠终端。
- **需要「模型自己决定什么时候问人」的场景**：codex 的哲学是**人定模式**——是你在开始时决定它有多自由，而不是它中途判断该不该请示。
- **复杂沙箱盲区**：断网沙箱对需要网络依赖构建的项目（拉包、调 API）需要额外配置放行，初上手有学习曲线。

## 3.6 快速上手

```bash
npm install -g @openai/codex   # 全局安装
codex login                    # ChatGPT 账号登录（或配置 API key）
codex                          # 交互式会话
codex -q "把 README 的表格转成 markdown"   # 单发模式
codex --approval-mode full-auto "修好所有失败的测试"  # 全自动 + 沙箱
codex --resume                 # 恢复上一次会话
```

## 3.7 本章小结

codex 把「终端 agent」这门手艺做成了教科书：**约束即能力**。当别的 harness 比拼谁的工具多、谁的界面炫时，codex 在比拼谁能把「不被信任」的状态也做得可用——sandbox 里断网干活，反而让 full-auto 模式敢被用上生产。它是理解「安全哲学如何塑造产品形态」的最佳样本。

<div class="chap-meta">
<b>下一章</b>第四章 · grok-build —— xAI 的全屏 TUI harness，Rust 全栈 + Claude Code 生态零配置兼容
</div>
