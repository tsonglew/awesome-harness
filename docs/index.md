---
layout: home

hero:
  name: Agent Harness 全景
  text: 十家开源 Agent Harness 的功能与实现方式研究
  tagline: 像读一本书一样理解终端编码代理：从「什么是 Agent Harness」到逐家解剖 codex、grok-build、opencode、kimi-code、MiMo-Code、pi、CodePilot、deepchat、Kun、multica 的实现方式，再到横向对比与选型指南。
  actions:
    - theme: brand
      text: 从前言读起
      link: /preface
    - theme: alt
      text: 特性矩阵速查
      link: /compare/matrix

features:
  - icon: 📖
    title: 第一章 · 什么是 Agent Harness
    details: 定义、六层共性架构、与「模型」和「应用」的边界
    link: /intro/what-is-agent-harness
  - icon: 🧬
    title: 第二章 · 解剖一个 Harness
    details: agent loop、工具系统、权限模型、状态存储的横向透视
    link: /intro/anatomy
  - icon: 🛡️
    title: 第三章 · codex（OpenAI）
    details: 沙箱 + 三级审批的终端 agent，Rust 实现
    link: /projects/codex
  - icon: 🌀
    title: 第四章 · grok-build（xAI）
    details: 全屏 TUI + 完整 Rust crate workspace，Claude Code 生态零配置兼容
    link: /projects/grok-build
  - icon: ⚡
    title: 第五章 · opencode（SST）
    details: 终端 TUI + 桌面 App，client/server 架构的 Claude Code 开源平替
    link: /projects/opencode
  - icon: 🎬
    title: 第六章 · kimi-code（Moonshot）
    details: 单二进制国产 CLI，视频输入与 AI 原生 MCP 配置
    link: /projects/kimi-code
  - icon: 🧠
    title: 第七章 · MiMo-Code（小米）
    details: opencode 的深度 fork，KV-cache checkpoint 与四层持久记忆
    link: /projects/mimo-code
  - icon: 🪶
    title: 第八章 · pi（badlogic）
    details: 四个内置工具的极简主义，<1000 token 的系统提示词
    link: /projects/pi
  - icon: 🖥️
    title: 第九章 · CodePilot（op7418）
    details: 桌面 agent 客户端，IM 远程遥控与双引擎
    link: /projects/codepilot
  - icon: 💬
    title: 第十章 · deepchat（ThinkInAI）
    details: 桌面客户端 + ACP 编码 agent + tape 式会话记录
    link: /projects/deepchat
  - icon: 🕸️
    title: 第十一章 · Kun（KunAgent）
    details: Agent Graph 委派式工作流，GUI + TUI 双端共用运行时
    link: /projects/kun
  - icon: 🤝
    title: 第十二章 · multica
    details: 把 agent 变成队友的编排平台，issue 全生命周期管理
    link: /projects/multica
  - icon: 📊
    title: 第十三章 · 特性矩阵
    details: 语言 / UI / 模型 / MCP / 权限 / checkpoint / 并行 一张表看清
    link: /compare/matrix
  - icon: 🧭
    title: 第十四章 · 选型指南
    details: 按场景选框架：沙箱、长任务、GUI、遥控、极简、编排
    link: /compare/selection
---
