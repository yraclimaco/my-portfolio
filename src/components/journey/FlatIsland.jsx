import { useLayoutEffect, useRef } from 'react'
import { fills } from '../../content/terrain'
import { SQRT3 } from '../../lib/hex'

// The island as a flat, printed map: used when the 3D scene cannot be drawn. Same land, roads and
// stops, drawn as SVG.
const xz = (q, r) => [SQRT3 * (q + r / 2), 1.5 * r]
const COLORS = { ...Object.fromEntries(Object.entries(fills).map(([k, [, c]]) => [k, c])), unexplored: '#efe8d6' }

export default function FlatIsland({ land, stops, stage, portrait, getLabel }) {
  // On tall screens the map is turned, so the journey runs down the page.
  const turn = ([x, z]) => (portrait ? [-z, x] : [x, z])
  const pts = land.map((t) => turn(xz(t.q, t.r)))
  const pad = 1.5
  const x0 = Math.min(...pts.map((p) => p[0])) - pad
  const y0 = Math.min(...pts.map((p) => p[1])) - pad
  const w = Math.max(...pts.map((p) => p[0])) + pad - x0
  const h = Math.max(...pts.map((p) => p[1])) + pad - y0
  const order = Object.fromEntries(stops.map((s, i) => [s.id, i]))
  const hex = (q, r, size) => {
    const [x, z] = xz(q, r)
    return Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 180) * (60 * i - 90)
      return turn([x + Math.cos(a) * size, z + Math.sin(a) * size]).map((n) => n.toFixed(3)).join(',')
    }).join(' ')
  }

  const svg = useRef(null)
  useLayoutEffect(() => {
    const place = () => {
      const [W, H] = [svg.current.clientWidth, svg.current.clientHeight]
      const k = Math.min(W / w, H / h) // the map is centred and never stretched
      for (const s of stops) {
        const el = getLabel(s.id)
        if (!el) continue
        const [x, y] = turn(xz(...s.tile))
        el.style.transform = `translate(${(W - w * k) / 2 + (x - x0) * k}px, ${(H - h * k) / 2 + (y - y0 - 0.3) * k}px)`
        el.toggleAttribute('data-off', order[s.id] > stage)
      }
    }
    place()
    const ro = new ResizeObserver(place)
    ro.observe(svg.current)
    return () => ro.disconnect()
  })

  return (
    <svg ref={svg} className="flat-island" viewBox={`${x0} ${y0} ${w} ${h}`} aria-hidden="true">
      {land.map((t) => order[t.with] <= stage && <polygon key={`s${t.q},${t.r}`} points={hex(t.q, t.r, 1.12)} fill="#f6e9c8" />)}
      {land.map(
        (t) =>
          order[t.with] <= stage && (
            <polygon key={`${t.q},${t.r}`} points={hex(t.q, t.r, 0.95)} fill={COLORS[t.terrain]} stroke={t.terrain === 'unexplored' ? '#a8977a' : 'none'} strokeWidth="0.04" strokeDasharray="0.14 0.14" />
          ),
      )}
      {stops.map((s, i) => {
        if (i === 0 || i > stage) return null
        const line = [stops[i - 1].tile, ...(s.through ?? []), s.tile].map(([q, r]) => turn(xz(q, r)).join(',')).join(' ')
        const planned = s.incoming || s.unexplored
        return <polyline key={s.id} points={line} fill="none" stroke={planned ? '#d9b98c' : '#a97b54'} strokeWidth="0.2" strokeLinejoin="round" strokeLinecap="round" strokeDasharray={planned ? '0.02 0.34' : undefined} />
      })}
      {stops.map((s, i) => {
        if (i > stage) return null
        const [x, y] = turn(xz(...s.tile))
        return (
          <g key={s.id} transform={`translate(${x} ${y})`}>
            <path
              d={s.awards ? 'M-.42.3V-.12L-.2-.36.02-.12h.4V.3z' : 'M-.28.28V-.06L0-.34.28-.06V.28z'}
              fill={s.incoming || s.unexplored ? '#fdf8ee' : '#cd6145'}
              stroke="#7d5a3f"
              strokeWidth="0.05"
              strokeLinejoin="round"
              strokeDasharray={s.incoming || s.unexplored ? '0.1 0.08' : undefined}
            />
          </g>
        )
      })}
    </svg>
  )
}
