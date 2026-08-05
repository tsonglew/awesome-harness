# 第七章 · MiMo-Code（Xiaomi MiMo）

> 小米开源的终端原生编码 agent harness，口号「Where Models and Agents Co-Evolve」。它本质是 opencode 的深度 fork——但改造的深度足以让它自成一家：**四层持久记忆 + 独立 checkpoint 子代理 + KV-cache 继承**，专治长程任务（200+ 步）的「失忆」与「崩溃」。

<div class="chap-meta">
<b>仓库</b> github.com/XiaomiMiMo/MiMo-Code · <b>作者</b> 小米 MiMo 团队 · <b>语言</b> TypeScript · <b>许可证</b> MIT · <b>stars</b> ≈ 12.6k（2026-08） · <b>血缘</b> opencode 的 fork
</div>

## 7.1 项目概况

MiMo-Code 以 opencode 为底座（包名改为 `@mimo-ai/*`），把重心押在了所有 agent 的终极软肋上：**长程任务的稳定性**。普通 agent 在 100 步、200 步之后会「忘记最初的意图」「把上下文撑爆」「中途崩溃丢进度」——MiMo-Code 用一套记忆 + checkpoint 体系正面回应了这个问题，VentureBeat 等媒体曾报道其在超长任务（200+ 步）上表现出色。它也是「模型厂商做 harness」的典型：小米的 MiMo 系列模型与这套 harness 一起迭代，模型与 agent 互相倒逼。

## 7.2 核心功能

- **四层持久记忆**：

| 层 | 文件 | 职责 |
|---|---|---|
| 长期意图 | `MEMORY.md` | 用户目标、项目约定——跨会话不变的「初心」 |
| 断点 | `checkpoint.md` | 任务进展到哪、下一步做什么 |
| 中间笔记 | `notes.md` | 调研中发现的可复用事实 |
| 进度日志 | `tasks/` | 按任务记录的工作日志（SQLite FTS5 全文检索） |

- **独立 checkpoint-writer 子代理**：关键设计——它**继承父代理的 KV cache**，把「写 checkpoint」的成本压到几乎为零（不需要重读上下文），因而可以高频、廉价地落盘。
- **自动触发机制**：上下文用到 20% / 45% / 70% 时自动触发 checkpoint；崩溃后可基于 checkpoint 重建任务状态——「任务做到一半崩了」不再是丢全部进度。
- **build / plan / compose 三种模式**：Tab 切换；首条消息后锁定模式，防止任务中途「模式漂移」。
- **on-demand 并行子代理**：按需派生子代理并行干活。
- **`/goal` + 独立 judge 模型**：设定完成条件后，由独立 judge 模型验证「真的做完了吗」——防止 agent 过早乐观收尾（long-horizon 任务的头号失败模式）。
- **JS 工作流脚本**：`deep-research` 等多步工作流写成 JS 脚本复用；20+ 内置 skills。
- **自我进化**：`/dream`、`/distill`——让 agent 总结自己的经验、沉淀成可复用的 skill/记忆；`/voice` 语音输入。

## 7.3 实现方式解剖

- **架构**：沿用 opencode 的服务端/客户端结构——一个 server 管状态，多个客户端可连；工具定义、MCP 与插件体系继承自 opencode（第五章的架构即其底座）。
- **记忆与检索**：SQLite + FTS5 全文索引，「进度日志」可按关键词检索——记忆不只是文件，还是可查询的库。
- **checkpoint 的经济学**：checkpoint 子代理共享父代理的 KV cache（prompt 缓存），所以「写一份完整 checkpoint」的增量成本只有「写动作」本身——这是它敢在 20% 上下文时就落盘的原因。对理解长程 agent 设计，这是全书最重要的一个机制。
- **模型支持**：MiMo 平台 OAuth、Codex OAuth、Claude Code 凭据导入，以及 75+ OpenAI 兼容提供商——几乎不挑模型。
- **任务验收**：judge 模型独立于执行模型，「完成判定」不来自执行者自己——多一道独立视角。

## 7.4 端到端工作流

以「重构一个大型 monorepo 的构建系统」这类 100+ 步任务为例：

```
$ mimo                                             ← 启动（build 模式）
你：/goal 目标：把 CI 构建时间压到 10 分钟内
mimo：MEMORY.md 记录目标 → tasks/ 建日志
  → 上下文 20%：checkpoint 子代理（继承 KV cache）落盘 checkpoint.md
  → on-demand 并行子代理：一个分析构建缓存，一个排查依赖图
  → 上下文 45%：再次 checkpoint → 继续实现
  → judge 模型验收：「构建时间达标了吗？」→ 未达标 → 继续
  → 上下文 70%：第三次 checkpoint
  → /distill：把「这个 repo 的构建优化要点」沉淀为 skill 供下次复用
```

## 7.5 它不适合什么

- **短平快任务用户**：记忆与 checkpoint 体系在 5 分钟任务上是「杀鸡用牛刀」——多了几层文件与机制。
- **对「fork 血缘」敏感的用户**：它继承 opencode 的架构，也继承 opencode 的迁移阵痛（Go→TS 切换会影响上游，fork 需自行跟随）。
- **偏好极简透明的用户**：四层记忆 + 子代理 + judge 模型，内部状态比 pi（第八章）复杂一个数量级——出问题时的排查面更大。
- **不使用 MiMo 模型也不自配 key 的用户**：虽然兼容 75+ 提供商，但「模型与 agent 共进化」的独特价值主要在 MiMo 模型上兑现。

## 7.6 快速上手

```bash
# 安装：README 提供脚本（继承 opencode 的单二进制分发方式）
mimo                                          # 交互式 TUI
mimo /goal 目标描述                           # 设定目标 + 独立验收
mimo /distill                                 # 沉淀经验为 skill
mimo /voice                                   # 语音输入
```

## 7.7 本章小结

MiMo-Code 是全书中「记忆系统」设计得最认真的一家。它的两个机制值得所有长程 agent 借鉴：一是**把 checkpoint 做成独立子代理并共享 KV cache**——用缓存经济学解决「落盘太贵」；二是**四层记忆分工**——长期意图、断点、笔记、日志各司其职，而不是一个 `CONTEXT.md` 大杂烩。fork 起家不可耻，改造出真问题解法才是本事。

<div class="chap-meta">
<b>下一章</b>第八章 · pi —— 四个内置工具的极简主义：<1000 token 的系统提示词
</div>
