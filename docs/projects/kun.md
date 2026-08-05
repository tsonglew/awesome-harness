# 第十一章 · Kun（KunAgent）

> 本地优先的 AI agent 工作台——编码、写作、设计、研究、自动化，放进同一个产品。它的口号是「不是另一个只会给出答案的聊天框」，武器是**工作流**：Clarify → 设计 → 计划 → 编码 → 评审 → 交付，以及实验性的 **Agent Graph**——Lead Agent 建依赖图、委派受限子代理、验收后接力。

<div class="chap-meta">
<b>仓库</b> github.com/KunAgent/Kun · <b>作者</b> KunAgent 组织（主页 kun-agent.com） · <b>语言</b> TypeScript（Node 22.19+） · <b>许可证</b> PolyForm Noncommercial · <b>stars</b> ≈ 5.7k（2026-08）
</div>

## 11.1 项目概况

Kun 是「工作台式」的极致形态：**GUI 与 TUI 双端**，共享同一个本地运行时（`kun serve`）。它关心的不是「单次对话能改多少文件」，而是「一个复杂任务如何被组织成可观察、可干预、可交接的流程」。它常被误传为 opencode 旗下的组件（本书前言已勘误）——实际上它是独立组织 KunAgent 的产品，与 opencode 无隶属关系。PolyForm Noncommercial 许可证意味着个人使用自由、商业使用受限。

## 11.2 核心功能

- **Direct 模式 + 实验性 Agent Graph**：Direct 是常规直聊；Agent Graph 则让 Lead Agent 把任务拆成**依赖图**——节点间有依赖关系，委派受限子代理执行，验收一个再接力下一个；子代理权限**只减不增**（委派不扩大权限）。
- **规范化工作流**：Clarify（澄清）→ 设计 → 计划 → 编码 → 评审 → 交付的六步流；`/plan`、`/review` 命令让流程可显式触发。
- **长期目标**：任务级「目标」跨会话保持，配合上下文压缩，长项目不丢方向。
- **fork、后台 shell、任务控制**：会话可 fork；shell 任务后台运行；图任务可暂停 / 恢复 / 重试 / 停止——流程是可控的。
- **扩展体系**：MCP、Skills、Hooks、`.kunx` 扩展包；**定时任务（Schedules）** 与可视化 Loops——让 agent 按计划自动跑。
- **安全**：沙箱、工具审批、敏感操作确认。

## 11.3 实现方式解剖

- **架构**：Electron 桌面 GUI 与独立 TUI 共用 `kun serve` 本地运行时（HTTP API）。GUI/TUI 只是前端——线程、审批、模型连接、历史都在 server 侧共享；**服务端可无桌面运行**（headless 跑 TUI）。
- **前端双形态**：同一运行时，两个界面——桌面 GUI（Electron）照顾图形用户，TUI 照顾终端用户。这是它与纯桌面派（CodePilot、deepchat）的差异：Kun 保留完整的终端形态。
- **模型支持**：不绑定单一厂商——订阅登录（各家平台 OAuth）、OpenAI / Anthropic 兼容 API、自托管模型；预设 DeepSeek / Claude / Gemini / Ollama / Kimi / MiMo 等常用配置。
- **任务模型**：Agent Graph 是它的核心创新点——用「依赖图 + 委派 + 验收接力」把多步骤任务的调度显式化，而不是让单循环闷头一路走到底。
- **许可证**：PolyForm Noncommercial——个人与学习免费，商用需获得许可。

## 11.4 端到端工作流

```
打开 Kun（GUI 或 TUI 均可，同一会话）
  → 描述任务：「给我们的 CLI 工具加一个插件系统」
  → Agent Graph：Lead Agent 拆解 → 依赖图：
       [插件加载器] → [插件 API 设计] → [示例插件] → [文档]
  → 委派子代理 A 做加载器 → 验收 → 接力子代理 B 做 API 设计…
  → 每个节点可暂停/重试/停止；权限随委派逐级收窄
  → 中途需要后台任务：fork 一个会话专门跑长测试，主线继续
  → /review 评审 → 交付 → 沉淀为可复用 skill
```

## 11.5 它不适合什么

- **商业团队**：PolyForm Noncommercial 许可限制商业使用，需要评估授权。
- **追求「一句话出活」的用户**：六步工作流 + 图委派的组织成本对琐碎小任务偏重。
- **单文件快速编辑场景**：它更适合「任务」级别的颗粒度，而不是「帮我改个变量名」。
- **与 multica（下一章）的区别**：Kun 的图委派发生在**一个 harness 内部**（同一个运行时、同一套权限体系）；multica 的编排发生在**多个独立 agent CLI 之间**——一个是大楼里的团队分工，一个是跨公司外包。

## 11.6 快速上手

```bash
# 桌面版：官网/仓库下载；TUI：kun serve + kun 命令行（Node 22.19+）
# 配置模型 → 新建任务 → 选 Direct 或 Agent Graph 模式
```

## 11.7 本章小结

Kun 是全书中「任务组织」设计得最认真的一个：Agent Graph 把「多步任务的调度」从模型的黑盒决策变成了**可见的依赖图**——人可以看、可以干预、可以逐节点验收。GUI + TUI 共享运行时（`kun serve`）的架构也提示了桌面派的下一个形态：**界面只是客户端，agent 是服务**。它与 multica 一起，把「单 agent 循环」这个基本单元往「组织化」的方向推了一步。

<div class="chap-meta">
<b>下一章</b>第四篇 · 编排平台派 —— 第十二章 multica：把 agent 变成队友
</div>
