import { lazy, Suspense, useEffect, useRef, useState } from 'react'

const Charts = lazy(() => import('./Charts'))

export default function DeferredChart({ type = 'forecast', className = '', ...props }) {
  const chartRef = useRef(null)
  const [shouldLoad, setShouldLoad] = useState(false)

  useEffect(() => {
    if (!chartRef.current) return undefined
    if (!('IntersectionObserver' in window)) {
      const frame = requestAnimationFrame(() => setShouldLoad(true))
      return () => cancelAnimationFrame(frame)
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setShouldLoad(true)
        observer.disconnect()
      }
    }, { rootMargin: '180px' })
    observer.observe(chartRef.current)
    return () => observer.disconnect()
  }, [])

  return (
    <div ref={chartRef} className={`deferred-chart deferred-${type} ${className}`}>
      {shouldLoad
        ? <Suspense fallback={<div className="chart-empty">Loading interactive chart…</div>}><Charts type={type} {...props} /></Suspense>
        : <div className="chart-empty">Interactive chart loads when in view.</div>}
    </div>
  )
}