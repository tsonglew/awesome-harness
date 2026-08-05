import DefaultTheme from 'vitepress/theme'
import './custom.css'

let mermaidLoaded = false

async function renderMermaid() {
  if (typeof window === 'undefined') return
  const blocks = document.querySelectorAll('pre > code.language-mermaid')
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
  for (const code of blocks) {
    const pre = code.parentElement
    if (!pre || pre.dataset.rendered) continue
    pre.dataset.rendered = '1'
    try {
      const { svg } = await mermaid.render('mmd-' + Math.random().toString(36).slice(2), code.textContent)
      const wrap = document.createElement('div')
      wrap.className = 'mermaid-wrap'
      wrap.innerHTML = svg
      pre.replaceWith(wrap)
    } catch (e) {
      pre.dataset.rendered = 'failed'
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
