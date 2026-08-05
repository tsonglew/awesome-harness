# 第六章 · kimi-code（Moonshot AI）

> 月之暗面（Moonshot AI）的终端编码代理——读改代码、执行 shell 命令、搜索文件、抓网页，自主规划下一步行动。它是国产 CLI 里把「开箱体验」做到极致的样本：单二进制、免 Node.js、视频输入、AI 原生 MCP 配置。

<div class="chap-meta">
<b>仓库</b> github.com/MoonshotAI/kimi-code · <b>作者</b> Moonshot AI（月之暗面） · <b>语言</b> TypeScript · <b>许可证</b> MIT · <b>stars</b> ≈ 6.0k（2026-08） · <b>前身</b> kimi-cli（Python 版，≈ 10.8k stars）
</div>

## 6.1 项目概况

kimi-code 是 kimi-cli（Python 版）的下一代 CLI：安装时自动迁移旧版配置与会话。它没有跟随「桌面化」潮流，坚持把体验打磨在终端里——但「终端」并不妨碍它塞进一些相当激进的功能：**把一段屏幕录屏拖进终端，让 agent 照着录像写出代码**，这是目前任何其他头部 harness 都没有的输入形态。6.0k stars 在国产同类里并不算多，但它与 Kimi 模型家族的绑定（以及 K2 系列的长上下文）让它在 Kimi 生态用户中口碑稳定。

## 6.2 核心功能

- **单二进制一键安装**：免 Node.js、免编译——下载即用，对非开发者环境最友好的一档。
- **专为长会话优化的 TUI + 快速启动**：冷启动快、会话恢复快，长对话不卡顿。
- **视频输入**：拖入录屏文件（如「把 bug 复现过程录下来」），agent 观看后直接产出代码——把「说不清的问题」变成「看得见的任务」。
- **AI 原生 MCP 配置**：`/mcp-config` 用自然语言对话式地增改 MCP 工具、完成 OAuth 认证——配工具像聊天一样，不用读文档。
- **插件市场 + 子代理**：内置 coder / explore / plan 三类子代理，分别负责实现、调研与规划。
- **生命周期 hooks**：在关键节点（如执行危险命令前）挂钩子做门控——安全策略走「拦截点」而不是「全盘审批」。
- **ACP 接入**：通过 Agent Client Protocol 嵌入 Zed / JetBrains 等 IDE——终端 agent 也能当 IDE 的引擎。
- **`kimi -p` 单发模式**、262K 上下文、JSON streaming 输出。

## 6.3 实现方式解剖

- **语言与形态**：TypeScript，单进程 CLI + TUI——没有 server/客户端分层，一个进程跑完所有事。
- **Agent 循环**：标准的「规划 → 工具调用 → 反馈 → 调整」自主循环；流式输出，`-p` 单发模式输出 JSON 供脚本消费。
- **工具系统**：核心工具（文件、shell、搜索、网页抓取）+ MCP 扩展（HTTP / stdio / OAuth 三种接入）。
- **状态与迁移**：会话 / 配置本地存储，安装新版本时自动跨版本迁移；前身 kimi-cli 的存量数据无缝升级。
- **模型支持**：Kimi 平台 OAuth（订阅）或 Moonshot Open Platform API key；兼容 OpenAI 系 API 的第三方提供商亦可配置。
- **分发**：单二进制打包（免 Node 运行时），是它「开箱」体验的技术底座。

## 6.4 端到端工作流

以「照着录屏修 bug」为例：

```
$ kimi                                             ← 启动 TUI
你：/mcp-config                                    ← 对话式配置工具
  → 「加一个能查我们 wiki 的工具」→ kimi 引导完成 MCP server 接入与认证
你：把复现 bug 的录屏拖进终端，「照着这个视频修」
kimi（coder 子代理）：
  → 逐帧理解录屏里的操作 → 复现问题 → 定位代码 → 修改 → 跑测试
  → hooks 在 git push 类命令前拦住：「确认推送？<y/n>」
$ kimi -p "总结这个 repo 的 TODO"                  ← 单发模式
```

## 6.5 它不适合什么

- **非 Kimi 生态的深度用户**：虽然兼容 OpenAI 系 API，但订阅登录、长上下文优化都围绕 Kimi 模型展开——如果你压根不用 Kimi，它的独特优势（视频输入）仍在，但整体契合度打折。
- **需要 GUI / Web 界面的用户**：它是纯终端工具。
- **希望「完全自主放权」的用户**：hooks 门控是「拦一下」，不是「沙箱隔离」——对需要无人值守全自动的场景，codex 的沙箱模式更对口。
- **企业安全审计场景**：权限模型是钩子式而非沙箱式，缺少 codex 那样的环境隔离背书。

## 6.6 快速上手

```bash
# 安装脚本见 README（单二进制，免 Node.js）
kimi                                          # 交互式 TUI
kimi -p "帮我看看这个项目怎么跑起来"          # 单发模式
kimi /mcp-config                              # 对话式配置 MCP 工具
# 登录：Kimi 账号 OAuth，或配置 Moonshot Open Platform API key
```

## 6.7 本章小结

kimi-code 的启示是：**终端的体验天花板还没到顶**。当别家在比沙箱、比并行时，它在比「输入的另一端」——把视频拖进终端、用自然语言配 MCP，都是在降低「把任务说清楚」的成本。单二进制分发（免 Node）则是它给「国产 CLI 分发体验」立的标杆。

<div class="chap-meta">
<b>下一章</b>第七章 · MiMo-Code —— opencode 的深度 fork：KV-cache checkpoint 与四层持久记忆
</div>
