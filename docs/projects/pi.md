# 第八章 · pi（badlogic）

> 「我讨厌所有编码 agent，所以自己写了一个。」——极简主义终端编码 agent + 可复用的 agent 工具包。**四个内置工具（read / write / edit / bash），系统提示词不足 1000 token，没有子代理、没有权限弹窗、没有计划模式**：把 agent 的每一寸黑盒都掀开给你看。

<div class="chap-meta">
<b>仓库</b> github.com/earendil-works/pi（原 badlogic/pi-mono） · <b>作者</b> Mario Zechner（badlogic，libGDX 作者） · <b>语言</b> TypeScript（monorepo，7 个 npm 包） · <b>许可证</b> MIT · <b>stars</b> ≈ 84k（2026-08）
</div>

## 8.1 项目概况

pi 的作者是 Mario Zechner——libGDX（Java 游戏框架）的创建者。他带着「市面上的 agent 都是不可解释的黑盒」的怨气写了自己的 agent，却在 GitHub 上意外获得了 84k stars：原来「极简 + 透明」本身就是一种产品。pi 不是单一 CLI，而是一个 **agent 工具包 monorepo**：`pi-ai`（统一 LLM 接入）、`pi-agent-core`（agent 运行时）、`pi-coding-agent`（编码 agent CLI）、`pi-tui`（自研终端 UI）、`pi-web-ui`、`pi-mom`（Slack bot）、`pi-pods`（vLLM 远程部署）。「编码 agent」只是它的第一个成品，整套包皆可复用于构建你自己的 agent。

## 8.2 核心功能

- **仅四个内置工具**：`read`、`write`、`edit`、`bash`——与主流 harness 动辄十几二十个工具形成鲜明对比。作者认为工具越多，「模型为何选了它」越不可解释。
- **<1000 token 的系统提示词**：整个 agent 的「人设与规则」压进不足一千 token——提示词短到可以完整读完，agent 的行为边界完全可审。
- **刻意排除的三样东西**：子代理（subagent）、权限弹窗、计划模式——作者认为这三者是「规避责任」的设计，让 agent 看起来更强、实际更难追责。
- **自研差分渲染 TUI（pi-tui）**：只为 pi 的渲染需求定制，避免通用 TUI 框架的闪烁与冗余重绘。
- **会话树**：会话可以 fork（分叉）、compact（压缩），JSONL 存储——会话是有分支的历史，不是单向线。
- **四种运行模式**：交互（TUI）、print（一次性输出）、JSON（结构化输出）、RPC / SDK（程序化调用）——同一个 agent 内核，四套面向。
- **extensions / skills / packages**：扩展机制存在但不喧宾夺主。
- **会话可发布到 Hugging Face**：供开源 agent 研究——把真实 agent 会话当成公开数据集，这在同行中独一份。

## 8.3 实现方式解剖

- **pi-ai：统一多提供商 LLM API**——20+ 提供商（Anthropic、OpenAI、DeepSeek、Gemini、Bedrock、Mistral、Groq、OpenRouter、Hugging Face 等），且支持 **Claude Pro / ChatGPT Plus / Copilot 订阅登录**——不买 API 也能用，订阅价即成本。这一层是所有「极简哲学」的底座：模型接入被抽象干净，agent 内核不必关心方言。
- **pi-agent-core**：agent 运行时——工具调用循环 + 状态管理。体积小，可被任何上层复用（Slack bot、Web UI 都跑在同一内核上）。
- **无内置权限 / 沙箱系统**：默认以启动用户的权限直接执行命令。安全隔离是**可选**的，三种方式：Gondolin 扩展（工具路由进 Linux micro-VM）、整进程 Docker 容器、OpenShell 策略沙箱——均为「整进程隔离」，不是每任务一个环境。
- **存储**：JSONL 会话文件，fork / compact 均为纯文本操作——可 diff、可 grep、可发布。

## 8.4 端到端工作流

```
$ pi                                              ← 启动 TUI
你：把这个 markdown 转成 PDF 的命令加到 Makefile
pi（内核只有一个循环）：
  → read Makefile → 看到现有 target 风格
  → edit 插入新 target → 提示「要跑一下确认吗」？不，pi 不弹窗——
  → 直接 bash: make docs → 失败 → 读错误 → 修 → 再跑 → 成功
你：不满意这次改动 → fork 会话回到改动前 → 换一种写法
$ pi --json "列出 TODO"                           ← 结构化输出
$ pi-pods 部署 vLLM                              ← 远端 GPU 跑模型，本地 agent 连它
```

## 8.5 它不适合什么

- **企业 / 生产环境**：没有内置审批与沙箱，默认裸奔——需要自行套容器或策略沙箱，安全责任在用户肩上。这不是「疏漏」，是设计选择。
- **需要「agent 自己搞不定时找人」的用户**：没有权限弹窗意味着没有「人机交接点」——大模型直接执行所有命令，胆小慎用。
- **长程复杂任务**：极简内核没有记忆分层、没有 checkpoint 子代理、没有 judge 验收——100 步以上的大重构不是它的主场（那是 MiMo-Code 的地盘）。
- **希望开箱即得完整 agent 的用户**：monorepo 的工具包取向意味着有些能力（如 Slack bot、pods）需要你自己组装。

## 8.6 快速上手

```bash
# 安装方式见仓库 README（npm 包发布）
pi                                             # 交互式 TUI
pi "直接改掉所有的 console.log"                 # 单发模式
pi --json "…"                                  # JSON 输出
# 用你的订阅账号：登录 Claude Pro / ChatGPT Plus / Copilot 即可
```

## 8.7 本章小结

pi 是本书的「反例」——它证明当一个赛道疯狂做加法时，减法也是蓝海。四个工具、千 token 提示词、零弹窗，换来的是**完全可解释**：agent 的每一步决策空间小到可以复盘。它的 monorepo 结构（pi-ai / pi-agent-core 可复用）还提示了一件事：2026 年的 agent 开发正在「组件化」——LLM 接入层（pi-ai）、运行时层（pi-agent-core）、界面层（pi-tui）是可以独立买卖的积木。

<div class="chap-meta">
<b>下一章</b>第三篇 · 桌面与工作台派 —— 从第九章 CodePilot 开始
</div>
