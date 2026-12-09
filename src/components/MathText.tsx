import katex from 'katex'
import 'katex/dist/katex.min.css'

export function MathText({ text }: { text: string }) {
  return <>{text.split(/(\$\$[\s\S]+?\$\$|\$[^$\n]+\$)/g).map((part, index) => {
    const displayMode = part.startsWith('$$') && part.endsWith('$$')
    const inline = !displayMode && part.startsWith('$') && part.endsWith('$')
    if (!displayMode && !inline) return <span key={index}>{part}</span>
    try {
      const expression = part.slice(displayMode ? 2 : 1, displayMode ? -2 : -1)
      return <span key={index} className={displayMode ? 'k12-math-block' : 'k12-math-inline'}
        dangerouslySetInnerHTML={{ __html: katex.renderToString(expression, {
          displayMode, throwOnError: true, trust: false, strict: 'ignore',
        }) }} />
    } catch {
      return <span key={index} className="k12-math-error">[Công thức cần kiểm tra]</span>
    }
  })}</>
}

export function LessonBody({ body }: { body: string }) {
  return <div className="student-lesson-body">{body.split(/\n\s*\n/).filter(Boolean).map((section, index) => {
    const line = section.trim()
    if (line.startsWith('## ')) return <h3 key={index}><MathText text={line.slice(3)} /></h3>
    if (line.startsWith('### ')) return <h4 key={index}><MathText text={line.slice(4)} /></h4>
    return <p key={index}><MathText text={line} /></p>
  })}</div>
}
