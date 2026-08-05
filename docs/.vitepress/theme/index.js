import DefaultTheme from 'vitepress/theme'
import './custom.css'

let mermaidLoaded = false

async function renderMermaid() {
  if (typeof window === 'undefined') return
  // VitePress 把 mermaid 代码块渲染为 div.language-mermaid（Shiki 高亮后的 HTML）
  const blocks = document.querySelectorAll('div.language-mermaid')
  if (!blocks.length) return
  const { default: mermaid } = await import('mermaid')
  if (!mermaidLoaded) {
    mermaid.initialize({
      startOnLoad: false,
      theme: 'dark',
      securityLevel: 'loose',
      fontFamily: 'inherit',
      themeVariables: {
        primaryColor: '#131a23',
        primaryBorderColor: '#4cc2ff',
        primaryTextColor: '#d7e0ea',
        lineColor: '#5c7186',
        secondaryColor: '#18222e',
        tertiaryColor: '#10161e',
      },
    })
    mermaidLoaded = true
  }
  for (const block of blocks) {
    if (block.dataset.rendered) continue
    block.dataset.rendered = '1'
    try {
      const src = block.querySelector('pre')?.textContent ?? block.textContent
      const { svg } = await mermaid.render('mmd-' + Math.random().toString(36).slice(2), src)
      const wrap = document.createElement('div')
      wrap.className = 'mermaid-wrap'
      wrap.innerHTML = svg
      block.replaceWith(wrap)
    } catch (e) {
      block.dataset.rendered = 'failed'
      console.error('[mermaid] render failed:', e)
    }
  }
}

export default {
  ...DefaultTheme,
  enhanceApp({ router }) {
    if (typeof window !== 'undefined') {
      const run = () => setTimeout(renderMermaid, 30)
      router.onAfterRouteChanged = run
      run()
    }
  },
}
