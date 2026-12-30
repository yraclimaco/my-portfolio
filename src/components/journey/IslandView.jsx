import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import FlatIsland from './FlatIsland'
import RoleContent, { OrgLogo } from './RoleContent'
import { Glyph } from '../ui'
import { journey, land, statusOf, todayIndex } from '../../content/journey'
import { useReducedMotion } from '../../lib/motion'
import { smoothScrollTo } from '../../lib/scroll'
import { session } from '../../lib/session'
import { getTheme, useTheme } from '../../lib/theme'
import { voyage } from '../../lib/voyage'
import { webglAvailable } from '../../lib/webgl'

const SEEN_KEY = 'yc:road-seen'
const LAST = journey.length - 1
// For the Longest Road card: roads already travelled, and those leading to incoming roles.
const ROADS_BUILT = todayIndex
const ROADS_COMING = journey.filter((s) => s.incoming).length
const LEGEND = [
  ['settlement', 'Settlement: an experience'],
  ['city', 'City: a milestone'],
  ['flag', 'Gold flag: an award'],
  ['scaffold', 'Scaffolding: incoming'],
  ['blank', 'Blank map: still to come'],
]
const legendArt = {
  settlement: <path d="M4 17V10l6-5.500 6 5.500v7z" fill="#cd6145" />,
  city: <path d="M2.500 17V8l4-4 4 4h7v9z" fill="#6e8aa0" />,
  flag: (
    <>
      <path d="M5.500 3v14.500" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" />
      <path d="M6.300 3.600h9.200l-2.600 3.300 2.600 3.300H6.300z" fill="#f6bd2f" />
    </>
  ),
  scaffold: <path d="M4.500 17V4M10 17V4M15.500 17V4M3 8h14M3 13h14M4.500 13 10 8" stroke="#c79a68" strokeWidth="1.400" strokeLinecap="round" fill="none" />,
  blank: <path d="M10 3l6 3.500v7L10 17l-6-3.500v-7z" fill="#f4eedf" stroke="#a08b69" strokeWidth="1.300" strokeDasharray="2.200 2" />,
}

// How much of the island stays visible above an open detail panel on small screens.
const peek = (el) => (el.closest('[data-panel-scroll]')?.clientHeight ?? 600) * 0.46

const nearSquare = (logo) => logo && Math.max(logo.width / logo.height, logo.height / logo.width) < 1.4

// The interactive view: the island, a label for every landmark, and a slider through the years.
export default function IslandView() {
  const location = useLocation()
  const reduced = useReducedMotion()
  const theme = useTheme()
  const wanted = journey.find((s) => s.id === location.hash.slice(1))?.id ?? null

  const [engine, setEngine] = useState(() => (webglAvailable() ? '3d' : 'flat'))
  const [ready, setReady] = useState(false)
  const [stage, setStage] = useState(LAST)
  const [selected, setSelected] = useState(wanted)
  const [playing, setPlaying] = useState(false)
  const [portrait, setPortrait] = useState(false)

  const rootRef = useRef(null)
  const stageRef = useRef(null)
  const sceneRef = useRef(null)
  const detailRef = useRef(null)
  const headingRef = useRef(null)
  const labels = useRef({})
  const apiRef = useRef(null)
  const live = useRef({})
  const getLabel = useCallback((id) => labels.current[id] ?? null, [])

  const job = journey.find((s) => s.id === selected) ?? null
  const at = journey.findIndex((s) => s.id === selected)

  const select = (id) => {
    const i = journey.findIndex((s) => s.id === id)
    if (i > stage || playing) {
      apiRef.current?.finish()
      changeStage(Math.max(i, playing ? LAST : stage))
    }
    setSelected(id)
  }
  const close = () => {
    labels.current[selected]?.removeAttribute('data-off')
    labels.current[selected]?.focus({ preventScroll: true })
    setSelected(null)
  }
  const changeStage = (to) => {
    apiRef.current?.finish()
    setPlaying(false)
    setStage(to)
    apiRef.current?.setStage(to)
    if (selected && journey.findIndex((s) => s.id === selected) > to) setSelected(null)
  }
  const play = (arrive = false) => {
    const api = apiRef.current
    if (!api) return
    setSelected(null)
    api.select(null, { animate: false })
    setPlaying(true)
    api.play({ arrive, onStage: setStage, onDone: () => setPlaying(false) })
  }
  const skip = () => {
    apiRef.current?.finish()
    setPlaying(false)
    setStage(LAST)
  }

  useLayoutEffect(() => {
    live.current = { select, play, selected }
  })

  // Create the scene once. It is its own small chunk, loaded only when this view is opened.
  useEffect(() => {
    if (engine !== '3d') return
    let cancelled = false
    let api = null
    const fail = () => {
      if (cancelled) return
      cancelled = true
      api?.dispose()
      apiRef.current = api = null
      setPlaying(false)
      setStage(LAST)
      setEngine('flat')
    }
    const slow = setTimeout(() => !api && fail(), 9000)
    // Building the scene takes a moment, so it waits until the page has finished opening.
    Promise.all([import('../../three/island'), voyage.settled()])
      .then(([{ createIsland }]) => {
        if (cancelled) return
        const first = session.get(SEEN_KEY) !== '1' && !live.current.selected && !reduced
        api = apiRef.current = createIsland({
          container: sceneRef.current,
          stops: journey,
          land,
          reduced,
          night: getTheme() === 'dark',
          startAt: first ? 0 : LAST,
          getLabel,
          // Space the labels, or the open detail panel, take from the picture.
          getReserve: () => {
            const box = stageRef.current
            if (!box) return {}
            const d = detailRef.current
            const tall = box.clientWidth < box.clientHeight
            const beside = d && getComputedStyle(d).position === 'absolute'
            if (beside) return { top: 34, bottom: 8, right: d.offsetWidth + 24 }
            // On small screens only the lower part of the island stays in view above the details.
            if (d) return { top: Math.max(20, sceneRef.current.clientHeight - peek(d) + 20), bottom: 16 }
            return tall ? { top: 52, bottom: 14, left: 14, right: 14 } : { top: 54, bottom: 14, left: 24, right: 24 }
          },
          onSelect: (id) => live.current.select(id),
          onHover: (id) => stageRef.current?.querySelectorAll('.stop').forEach((el) => el.toggleAttribute('data-hot', el.dataset.stop === id)),
          onFirstFrame: () => !cancelled && setReady(true),
          onContextLost: fail,
        })
        if (import.meta.env.DEV) window.__island = api
        session.set(SEEN_KEY, '1')
        if (first) live.current.play(true)
        else if (live.current.selected) api.select(live.current.selected, { animate: false })
        else api.approach()
      })
      .catch(fail)
      .finally(() => clearTimeout(slow))
    return () => {
      cancelled = true
      clearTimeout(slow)
      api?.dispose()
      apiRef.current = null
    }
    // Created once per engine; reduced motion is read at creation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [engine])

  useEffect(() => {
    apiRef.current?.setNight(theme === 'dark')
  }, [theme])

  // Following a link to another role while already here.
  const arrival = location.key + location.hash
  const [lastArrival, setLastArrival] = useState(arrival)
  if (lastArrival !== arrival) {
    setLastArrival(arrival)
    if (wanted) {
      setStage(LAST)
      setSelected(wanted)
    }
  }

  // Selection drives the camera and the focus.
  const wasSelected = useRef(null)
  useEffect(() => {
    apiRef.current?.select(selected)
    const before = wasSelected.current
    wasSelected.current = selected
    if (!selected) return
    if (before !== selected) headingRef.current?.focus({ preventScroll: true })
    if (detailRef.current) detailRef.current.scrollTop = 0
    // On small screens the panel sits under the island: bring it into view, keeping some island.
    const d = detailRef.current
    const area = d?.closest('[data-panel-scroll]')
    if (d && area && getComputedStyle(d).position !== 'absolute') {
      const top = d.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop
      smoothScrollTo(area, Math.max(0, top - peek(d)))
    }
  }, [selected])

  // Escape steps back to the whole island before it closes the page.
  useEffect(() => {
    if (!selected && !playing) return
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      e.preventDefault()
      if (selected) close()
      else skip()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, playing])

  // Draw only while the island is on screen; note when the stage is taller than it is wide.
  useEffect(() => {
    const el = stageRef.current
    const io = new IntersectionObserver(([e]) => apiRef.current?.setActive(e.isIntersecting), { rootMargin: '60px' })
    io.observe(el)
    const ro = new ResizeObserver(() => setPortrait(el.clientWidth / el.clientHeight < 0.95))
    ro.observe(el)
    return () => {
      io.disconnect()
      ro.disconnect()
    }
  }, [])

  const now = journey[stage]
  const hover = (id) => apiRef.current?.setHot(id)

  return (
    <div className={`road${selected ? ' has-detail' : ''}${playing ? ' is-playing' : ''}`} ref={rootRef}>
      <div className={`road__stage road__stage--${engine}${ready || engine === 'flat' ? ' is-ready' : ''}`} ref={stageRef}>
        <div className="road__scene" ref={sceneRef}>
          {engine === 'flat' && <FlatIsland land={land} stops={journey} stage={stage} portrait={portrait} getLabel={getLabel} />}
        </div>
        {!ready && engine === '3d' && (
          <p className="road__loading" role="status">
            Laying out the island…
          </p>
        )}

        <ol className="stops" aria-label="Experiences on the island, oldest first">
          {journey.map((s) => (
            <li key={s.id}>
              <button
                type="button"
                data-stop={s.id}
                data-off=""
                ref={(el) => (labels.current[s.id] = el)}
                className={`stop${s.incoming ? ' stop--incoming' : ''}${s.unexplored ? ' stop--next' : ''}${s.awards ? ' stop--major' : ''}${selected === s.id ? ' is-selected' : ''}`}
                aria-expanded={selected === s.id}
                tabIndex={selected === s.id ? -1 : undefined}
                onClick={() => select(s.id)}
                onPointerEnter={() => hover(s.id)}
                onPointerLeave={() => hover(null)}
                onFocus={() => hover(s.id)}
                onBlur={() => hover(null)}
              >
                <span className="stop__plaque">
                  {nearSquare(s.logo) && <OrgLogo logo={s.logo} className="stop__logo" />}
                  <span className="stop__text">
                    <span className="stop__name">{s.name}</span>
                    <span className="stop__role">{s.role}</span>
                    {s.incoming && <span className="stop__status">Incoming</span>}
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ol>

        <p className="road__longest">
          <svg viewBox="0 0 34 24" width="34" height="24" aria-hidden="true">
            <path d="M3 19 11 8l9 7 10-11" fill="none" stroke="#8a6749" strokeWidth="5.4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M3 19 11 8l9 7 10-11" fill="none" stroke="#e0b57f" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="4.6 3.6" />
          </svg>
          <span>
            <strong>Going for Longest Road</strong>
            <span>
              {ROADS_BUILT} built, {ROADS_COMING} more on the way
            </span>
          </span>
        </p>

        {playing && (
          <button type="button" className="road__skip" onClick={skip}>
            Skip <Glyph name="arrow" size={15} />
          </button>
        )}
        {selected && (
          <button type="button" className="road__full" onClick={close}>
            <Glyph name="back" size={16} /> Full island
          </button>
        )}

        {job && (
          <section className="road__detail" ref={detailRef} aria-labelledby="stop-title" key="detail">
            <div className="road__detail-body" key={job.id}>
              <RoleContent job={job} headingId="stop-title" headingRef={headingRef} />
            </div>
            <nav className="road__step" aria-label="Move along the road">
              <button type="button" disabled={at <= 0} onClick={() => select(journey[at - 1].id)}>
                <Glyph name="back" size={16} /> Earlier
              </button>
              <button type="button" disabled={at >= LAST} onClick={() => select(journey[at + 1].id)}>
                Later <Glyph name="arrow" size={16} />
              </button>
            </nav>
          </section>
        )}
      </div>

      <div className="road__time">
        {engine === '3d' && (
          <button type="button" className="road__replay" onClick={() => play()} disabled={!ready || playing}>
            <svg className="glyph" viewBox="0 0 20 20" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4.500 10a5.700 5.700 0 1 0 1.900-4.200M6.600 2.600v3.500h3.500" />
            </svg>
            Replay
          </button>
        )}
        <div className="road__slider" style={{ '--at': stage / LAST, '--today': todayIndex / LAST }}>
          <input
            type="range"
            min="0"
            max={LAST}
            step="1"
            value={stage}
            aria-label="Point in time"
            aria-valuetext={`${now.when}: ${now.role}, ${now.name}${statusOf(now) ? ` (${statusOf(now)})` : ''}`}
            onChange={(e) => changeStage(Number(e.target.value))}
          />
          <ol className="road__ticks" aria-hidden="true">
            {journey.map((s, i) => (
              <li key={s.id} style={{ '--i': i / LAST }} className={`${i <= stage ? 'is-past' : ''}${i > todayIndex ? ' is-planned' : ''}${i === stage ? ' is-now' : ''}`}>
                <span>{s.when}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>

      <ul className="road__legend" aria-label="Map legend">
        {LEGEND.map(([k, text]) => (
          <li key={k}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true">
              {legendArt[k]}
            </svg>
            {text}
          </li>
        ))}
      </ul>

      {/* Small screens: the labels on the map are short, so every role is also listed here. */}
      <ol className="road__index" aria-label="All experiences">
        {journey
          .filter((s) => !s.unexplored)
          .map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => select(s.id)} aria-expanded={selected === s.id}>
                <strong>{s.role}</strong>
                <span>
                  {s.founding ? s.name : s.org} · {s.dates}
                </span>
              </button>
            </li>
          ))}
      </ol>
    </div>
  )
}
