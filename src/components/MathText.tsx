import katex from 'katex'
import 'katex/dist/katex.min.css'
import './MathText.css'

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

function ParabolaDiagram() {
  const points = Array.from({ length: 41 }, (_, index) => {
    const x = (index - 20) / 10
    return `${160 + 55 * x},${190 - 40 * x * x}`
  }).join(' ')
  return <figure className="k12-math-figure">
    <svg viewBox="0 0 320 220" role="img" aria-label="Đồ thị y bằng x bình phương: đỉnh O, đối xứng qua trục Oy, đi qua âm một một và một một">
      <line x1="18" y1="190" x2="302" y2="190" className="k12-graph-axis" stroke="#7a7c9d" strokeWidth="1.5" />
      <line x1="160" y1="207" x2="160" y2="14" className="k12-graph-axis" stroke="#7a7c9d" strokeWidth="1.5" />
      <path d="M302 190l-7 -4m7 4l-7 4M160 14l-4 7m4 -7l4 7" className="k12-graph-axis" fill="none" stroke="#7a7c9d" strokeWidth="1.5" />
      <polyline points={points} className="k12-graph-curve" fill="none" stroke="#635cc9" strokeWidth="2.8" />
      {[[-1, 105, 150], [0, 160, 190], [1, 215, 150]].map(([x, cx, cy]) =>
        <circle key={x} cx={cx} cy={cy} r="4" className="k12-graph-point" fill="#d7537a" />)}
      <text x="298" y="207">x</text><text x="170" y="19">y</text><text x="166" y="205">O</text>
      <text x="90" y="207">−1</text><text x="210" y="207">1</text>
      <text x="45" y="143">(−1;1)</text><text x="215" y="143">(1;1)</text>
    </svg>
    <figcaption><MathText text="Ví dụ $y=x^2$: đồ thị đi qua O, (−1;1), (1;1), mở lên và đối xứng qua Oy. Với hệ số âm, chiều mở đổi xuống." /></figcaption>
  </figure>
}

export function LessonBody({ body }: { body: string }) {
  return <div className="student-lesson-body">{body.split(/\n\s*\n/).filter(Boolean).map((section, index) => {
    const line = section.trim()
    if (line === '[[parabola-y-x2]]') return <ParabolaDiagram key={index} />
    if (line.startsWith('## ')) return <h3 key={index}><MathText text={line.slice(3)} /></h3>
    if (line.startsWith('### ')) return <h4 key={index}><MathText text={line.slice(4)} /></h4>
    return <p key={index}><MathText text={line} /></p>
  })}</div>
}
