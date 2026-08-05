import { defineConfig } from 'vitepress'

const zhSidebar = [
  { text: '前言', link: '/preface', activeMatch: '^/preface' },
  {
    text: '第一篇 · 总论',
    collapsed: false,
    items: [
      { text: '第一章 · 什么是 Agent Harness', link: '/intro/what-is-agent-harness' },
      { text: '第二章 · 解剖一个 Harness', link: '/intro/anatomy' },
    ],
  },
  {
    text: '第二篇 · 终端原生派',
    collapsed: false,
    items: [
      { text: '第三章 · codex（OpenAI）', link: '/projects/codex' },
      { text: '第四章 · grok-build（xAI）', link: '/projects/grok-build' },
      { text: '第五章 · opencode（SST）', link: '/projects/opencode' },
      { text: '第六章 · kimi-code（Moonshot）', link: '/projects/kimi-code' },
      { text: '第七章 · MiMo-Code（小米）', link: '/projects/mimo-code' },
      { text: '第八章 · pi（badlogic）', link: '/projects/pi' },
    ],
  },
  {
    text: '第三篇 · 桌面与工作台派',
    collapsed: false,
    items: [
      { text: '第九章 · CodePilot（op7418）', link: '/projects/codepilot' },
      { text: '第十章 · deepchat（ThinkInAI）', link: '/projects/deepchat' },
      { text: '第十一章 · Kun（KunAgent）', link: '/projects/kun' },
    ],
  },
  {
    text: '第四篇 · 编排平台派',
    collapsed: false,
    items: [
      { text: '第十二章 · multica', link: '/projects/multica' },
    ],
  },
  {
    text: '第五篇 · 横向对比',
    collapsed: false,
    items: [
      { text: '第十三章 · 特性矩阵', link: '/compare/matrix' },
      { text: '第十四章 · 选型指南', link: '/compare/selection' },
    ],
  },
  {
    text: '附录',
    collapsed: false,
    items: [
      { text: '术语表', link: '/appendix/glossary' },
    ],
  },
]

const enSidebar = [
  { text: 'Preface', link: '/preface', activeMatch: '^/preface' },
  {
    text: 'Part I · Foundations',
    collapsed: false,
    items: [
      { text: 'Ch.1 · What is an Agent Harness', link: '/intro/what-is-agent-harness' },
      { text: 'Ch.2 · Anatomy of a Harness', link: '/intro/anatomy' },
    ],
  },
  {
    text: 'Part II · Terminal-Native',
    collapsed: false,
    items: [
      { text: 'Ch.3 · codex (OpenAI)', link: '/projects/codex' },
      { text: 'Ch.4 · grok-build (xAI)', link: '/projects/grok-build' },
      { text: 'Ch.5 · opencode (SST)', link: '/projects/opencode' },
      { text: 'Ch.6 · kimi-code (Moonshot)', link: '/projects/kimi-code' },
      { text: 'Ch.7 · MiMo-Code (Xiaomi)', link: '/projects/mimo-code' },
      { text: 'Ch.8 · pi (badlogic)', link: '/projects/pi' },
    ],
  },
  {
    text: 'Part III · Desktop & Workbench',
    collapsed: false,
    items: [
      { text: 'Ch.9 · CodePilot (op7418)', link: '/projects/codepilot' },
      { text: 'Ch.10 · deepchat (ThinkInAI)', link: '/projects/deepchat' },
      { text: 'Ch.11 · Kun (KunAgent)', link: '/projects/kun' },
    ],
  },
  {
    text: 'Part IV · Orchestration Platform',
    collapsed: false,
    items: [
      { text: 'Ch.12 · multica', link: '/projects/multica' },
    ],
  },
  {
    text: 'Part V · Comparison',
    collapsed: false,
    items: [
      { text: 'Ch.13 · Feature Matrix', link: '/compare/matrix' },
      { text: 'Ch.14 · Selection Guide', link: '/compare/selection' },
    ],
  },
  {
    text: 'Appendix',
    collapsed: false,
    items: [
      { text: 'Glossary', link: '/appendix/glossary' },
    ],
  },
]

export default defineConfig({
  lang: 'zh-CN',
  base: '/awesome-harness/',
  cleanUrls: true,
  lastUpdated: true,

  head: [
    ['meta', { name: 'theme-color', content: '#0b0f14' }],
    ['link', { rel: 'icon', type: 'image/svg+xml', href: '/awesome-harness/favicon.svg' }],
  ],

  locales: {
    root: {
      label: '简体中文',
      lang: 'zh-CN',
      title: 'Agent Harness 全景',
      description: '十家开源 Agent Harness 的功能与实现方式研究 —— CodePilot、codex、deepchat、grok-build、kimi-code、Kun、MiMo-Code、multica、opencode、pi-mono',
      themeConfig: {
        nav: [
          { text: '首页', link: '/' },
          { text: '前言', link: '/preface' },
          { text: '总论', link: '/intro/what-is-agent-harness' },
          {
            text: '十家详解',
            items: [
              { text: '终端原生派', items: [
                { text: '第三章 · codex', link: '/projects/codex' },
                { text: '第四章 · grok-build', link: '/projects/grok-build' },
                { text: '第五章 · opencode', link: '/projects/opencode' },
                { text: '第六章 · kimi-code', link: '/projects/kimi-code' },
                { text: '第七章 · MiMo-Code', link: '/projects/mimo-code' },
                { text: '第八章 · pi', link: '/projects/pi' },
              ]},
              { text: '桌面与工作台派', items: [
                { text: '第九章 · CodePilot', link: '/projects/codepilot' },
                { text: '第十章 · deepchat', link: '/projects/deepchat' },
                { text: '第十一章 · Kun', link: '/projects/kun' },
              ]},
              { text: '编排平台派', items: [
                { text: '第十二章 · multica', link: '/projects/multica' },
              ]},
            ],
          },
          {
            text: '对比与附录',
            items: [
              { text: '第十三章 · 特性矩阵', link: '/compare/matrix' },
              { text: '第十四章 · 选型指南', link: '/compare/selection' },
              { text: '附录 · 术语表', link: '/appendix/glossary' },
            ],
          },
          { text: 'GitHub', link: 'https://github.com/tsonglew/awesome-harness' },
        ],
        sidebar: zhSidebar,
        outline: { level: [2, 3], label: '本页目录' },
        docFooter: { prev: '上一章', next: '下一章' },
        lastUpdated: { text: '更新于', formatOptions: { dateStyle: 'medium' } },
        search: {
          provider: 'local',
          options: {
            translations: {
              button: { buttonText: '搜索全书', buttonAriaLabel: '搜索全书' },
              modal: { noResultsText: '未找到相关内容', resetButtonTitle: '清除', footer: { selectText: '选择', navigateText: '切换', closeText: '关闭' } },
            },
          },
        },
        footer: {
          message: '调研数据来自各项目 GitHub 仓库与 README（2026-08）',
          copyright: '由 awesome-harness 整理维护',
        },
      },
    },
    en: {
      label: 'English',
      lang: 'en-US',
      title: 'Agent Harness Panorama',
      description: 'A source-level study of 10 open-source agent harnesses — CodePilot, codex, deepchat, grok-build, kimi-code, Kun, MiMo-Code, multica, opencode, pi-mono',
      themeConfig: {
        nav: [
          { text: 'Home', link: '/' },
          { text: 'Preface', link: '/preface' },
          { text: 'Foundations', link: '/intro/what-is-agent-harness' },
          {
            text: 'The Ten',
            items: [
              { text: 'Terminal-Native', items: [
                { text: 'Ch.3 · codex', link: '/projects/codex' },
                { text: 'Ch.4 · grok-build', link: '/projects/grok-build' },
                { text: 'Ch.5 · opencode', link: '/projects/opencode' },
                { text: 'Ch.6 · kimi-code', link: '/projects/kimi-code' },
                { text: 'Ch.7 · MiMo-Code', link: '/projects/mimo-code' },
                { text: 'Ch.8 · pi', link: '/projects/pi' },
              ]},
              { text: 'Desktop & Workbench', items: [
                { text: 'Ch.9 · CodePilot', link: '/projects/codepilot' },
                { text: 'Ch.10 · deepchat', link: '/projects/deepchat' },
                { text: 'Ch.11 · Kun', link: '/projects/kun' },
              ]},
              { text: 'Orchestration', items: [
                { text: 'Ch.12 · multica', link: '/projects/multica' },
              ]},
            ],
          },
          {
            text: 'Compare & Appendix',
            items: [
              { text: 'Ch.13 · Feature Matrix', link: '/compare/matrix' },
              { text: 'Ch.14 · Selection Guide', link: '/compare/selection' },
              { text: 'Appendix · Glossary', link: '/appendix/glossary' },
            ],
          },
          { text: 'GitHub', link: 'https://github.com/tsonglew/awesome-harness' },
        ],
        sidebar: enSidebar,
        outline: { level: [2, 3], label: 'On this page' },
        docFooter: { prev: 'Previous', next: 'Next' },
        lastUpdated: { text: 'Updated', formatOptions: { dateStyle: 'medium' } },
        search: {
          provider: 'local',
          options: {
            translations: {
              button: { buttonText: 'Search the book', buttonAriaLabel: 'Search the book' },
              modal: { noResultsText: 'No results found', resetButtonTitle: 'Clear', footer: { selectText: 'to select', navigateText: 'to navigate', closeText: 'to close' } },
            },
          },
        },
        footer: {
          message: 'Research data from project GitHub repos & READMEs (2026-08)',
          copyright: 'Curated by awesome-harness',
        },
      },
    },
  },

  themeConfig: {
    siteTitle: 'Agent Harness 全景',
    // 语言切换器的 label/link（每语言的 nav/sidebar 等主题配置见顶层 locales.<key>.themeConfig）
    locales: {
      root: { label: '简体中文' },
      en: { label: 'English' },
    },
  },
})
