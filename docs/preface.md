# 前言

> 2024 到 2026 年，「终端里的编码代理」从小众玩具变成了日常工具。Claude Code 开了先河，各大厂商和开源社区随后跟进，沉淀出一批功能相近、实现各异的 **Agent Harness**（代理框架）。它们共用一套骨架，但在安全策略、扩展机制和产品形态上各走各的路。

## 为什么写这本书

到 2026 年，装一个编码 agent 只需要一分钟。真正稀缺的信息已经变了：不是「它能做什么」，而是「它是怎么做到的」。

十个项目表面都是「终端里帮你改代码的机器人」，内里是十种工程哲学：

- **codex** 相信约束：沙箱、审批、断网，把「搞破坏」的可能性逐级消灭；
- **pi** 相信极简：四个工具、一千 token 的提示词，把 agent 的每个动作都摊开给你看；
- **MiMo-Code** 相信记忆：用 checkpoint 子代理与分层记忆把长程任务做到 200 步以上；
- **multica** 根本不做一个 agent，它做 agent 的「上司」。

本书逐一解剖这十家项目的功能特性与实现方式，包括语言、架构、agent 循环、工具系统、状态存储和模型支持。贯穿全书的只有一个问题：*agent harness 的骨架已经收敛，差异到底在哪里？*

## 收录范围

十个项目按形态分成三派：

| 流派 | 项目 | 共同点 |
|---|---|---|
| 终端原生派 | codex、grok-build、opencode、kimi-code、MiMo-Code、pi | 以 TUI/CLI 为第一界面，在终端里完成全部工作 |
| 桌面与工作台派 | CodePilot、deepchat、Kun | 以桌面 GUI 为主，把 agent 当作可组合的能力 |
| 编排平台派 | multica | 不实现 agent 本身，编排多个 agent CLI |

## 方法论与数据来源

- 一手资料：各项目 GitHub 仓库、README、官方公告（x.ai、OpenAI Changelog 等）；
- 调研时间：2026 年 8 月。文中 star 数都是当时的近似值，只能说明量级；
- 没能核实的信息，书中一律不写，标注「未查证」而不是猜测。

## 勘误与澄清

调研中纠正了几处坊间流传的说法，先说清楚：

1. **pi-mono 的作者是 badlogic（Mario Zechner）**，不是 Harrison Chase；仓库已更名为 `earendil-works/pi`。把它归为 LangChain 系产物是误传。
2. **Kun 与 opencode 无关**：Kun 是独立组织 KunAgent 的产品。「opencode 背后的核心组件」这个说法没有出处。
3. **deepchat 的原仓库已不可考**：常见的 `GetMegaAI/deepchat` 已经 404，实际维护在 `ThinkInAIXYZ/deepchat`。
4. **MiMo-Code 是 opencode 的 fork**：小米在它的基础上深度改造（记忆系统、checkpoint 子代理等），保留了 opencode 的服务端/客户端结构。它既是改编者，也常被拿来当观察 opencode 架构的参照。
5. **multica 的主仓库是 `multica-ai/multica`**（Go 实现，约 44k stars）。GitHub 上还有几个同名但无关的小项目，别搜错了。

## 如何阅读

- 对 agent 机制不熟的读者，建议从第一篇（总论）读起，它建立了全书通用的概念框架；
- 有明确偏好的读者可以直接跳到第二、三、四篇对应的章节，每章自成一体；
- 想快速决策的读者，直接翻第五篇：第十三章的特性矩阵和第十四章的选型指南。

本书是静态文档，没有跟踪脚本，正文里的链接都指向各项目的官方仓库。

—— 编者，2026 年 8 月
