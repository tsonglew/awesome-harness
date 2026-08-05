# 第四章 · grok-build（xAI）

> xAI 开源的终端编码 agent harness：全屏、鼠标交互的 TUI，可以交互运行、headless 运行，或经 ACP 嵌入 IDE。它是第一家把「完整 harness 全量开源」做到位的头部厂商——TUI、运行时、工具、沙箱、扩展系统全部公开。

<div class="chap-meta">
<b>仓库</b> github.com/xai-org/grok-build · <b>作者</b> xAI · <b>语言</b> Rust · <b>许可证</b> Apache-2.0（公开树为只读快照，外部不接受 PR） · <b>stars</b> ≈ 24.2k（2026-08）
</div>

## 4.1 项目概况

grok-build 于 2026 年 7 月开源，是 xAI 对终端编码 agent 的完整答卷。与 codex 的「朴素终端」路线不同，它把 TUI 做到了全屏、鼠标可点、内联 diff 预览——「终端里最好的界面」是它的名片。它也是**与 Claude Code 生态兼容最深**的 harness：零配置读取 `CLAUDE.md`、`.claude/` 下的 skills/agents/MCPs/hooks/rules，意味着 Claude Code 的存量资产可以直接搬进 grok 用。

## 4.2 核心功能

- **全屏 TUI**：鼠标交互、分栏布局、内联 diff 查看器——在终端里获得了接近 IDE 的观感。
- **Plan Mode**：计划批准之前整体禁用写工具——先看方案，再放行动手。
- **subagents 并行子任务**：支持配置子模型与并发，且带 **worktree 集成**——每个子代理一个 git worktree，文件级隔离、完成即合并。
- **skills / plugins / hooks / MCP / 市场**：`.grok/skills` 目录承载扩展，机制与 Claude Code 的 skills 同构。
- **零配置兼容 Claude Code 生态**：`AGENTS.md` 之外，还能直接读 `CLAUDE.md` 与 `.claude/` 目录——skills、agents、MCP 配置、hooks、rules 全部照单全收。
- **headless 模式**：`grok -p` 支持 plain / json / streaming-json 三种输出，专供 CI 与脚本消费。
- **ACP 实现**：`grok agent stdio` 走 Agent Client Protocol，可嵌入 Zed / JetBrains 等 IDE。
- **有状态会话**：`-s`（保存）、`-r`（恢复）、`-c`（继续）；另有沙箱机制。

## 4.3 实现方式解剖

- **Rust crate workspace**，职责拆得很干净：

| crate | 职责 |
|---|---|
| `xai-grok-pager-bin` | 组合根（可执行入口） |
| `xai-grok-pager` | TUI 层（全屏界面、diff 渲染） |
| `xai-grok-shell` | agent 运行时（leader / stdio / headless 三个入口） |
| `xai-grok-tools` | 工具实现 |
| `xai-grok-workspace` | 文件系统 / VCS / checkpoint |
| 另有 config / MCP / sandbox 等 crate | 配置、MCP 客户端、沙箱 |

- **借鉴与移植**：部分工具直接移植自 openai/codex 与 sst/opencode 的实现——开源沙盒效应的直接证据（第一章 1.4 节提到的现象）。
- **构建链**：固定 Rust toolchain + DotSlash + protoc；官方支持 macOS/Linux，Windows 为 best-effort。
- **认证与模型**：浏览器登录（SuperGrok / X Premium+ 订阅）或 `XAI_API_KEY`；`~/.grok/config.toml` 可配置自定义模型——支持 OpenAI Chat Completions / Responses 与 Anthropic Messages 协议，可指向本地 Ollama。
- **Mermaid 内嵌**：workspace 中 vendor 了 Mermaid，用于在对话里渲染架构图等可视化内容。

## 4.4 端到端工作流

以「并行处理两个独立功能 + 计划先行」为例：

```
$ grok                                             ← 进入全屏 TUI
你：给支付模块加退款，给通知模块加邮件模板；先给我看计划
grok：Plan Mode 下生成两份计划（只读，未改任何文件）
你：批准计划
grok：为两个任务各开一个 subagent（各自独立 worktree）
  → subagent A：支付模块 + 退款（读 CLAUDE.md 的项目规范）
  → subagent B：通知模块 + 邮件模板（读 .claude/skills 里的模板 skill）
  → 完成后各自跑测试 → 汇报 diff → 合并 worktree
$ grok -p -s task.json "只做第一步"                ← headless 供 CI/脚本调用
$ grok agent stdio                                  ← 作为 ACP 服务嵌入 IDE
```

## 4.5 它不适合什么

- **不接受外部贡献**：公开树是只读快照，想改代码的开发者只能 fork——它更像「展示品」而非「社区项目」。
- **Windows 用户**：best-effort 支持，主战场是 macOS/Linux。
- **不想用 xAI 生态、也不愿配第三方模型的用户**：虽然支持自定义模型（含 Ollama），但开箱体验绑定 SuperGrok 订阅。
- **纯 CLI 极简主义者**：全屏 TUI 是它的卖点，也是它的重量——在 SSH 会话、弱终端里体验打折。

## 4.6 快速上手

```bash
# 安装：仓库 README 提供安装方式（macOS/Linux；构建需要 Rust 工具链 + protoc）
grok                                  # 交互式全屏 TUI
grok -p "找出所有 TODO"               # headless 单发
grok -p --json "列出当前分支结构"     # JSON 输出供脚本消费
grok agent stdio                      # ACP 模式，供 IDE 接入
grok -r                               # 恢复上次会话
```

## 4.7 本章小结

grok-build 证明了终端 agent 的「界面」可以更激进——全屏 TUI 让它几乎是「终端里的 IDE」。但对本书而言它更重要的贡献是**兼容策略**：不另起炉灶，而是把 Claude Code 的生态文件格式全部吃掉。当「先发者的文件格式」变成「事实标准」，后来者的最优解就是兼容，而不是发明第八种目录结构。

<div class="chap-meta">
<b>下一章</b>第五章 · opencode —— 终端 TUI + 桌面 App，client/server 架构的 Claude Code 开源平替
</div>
