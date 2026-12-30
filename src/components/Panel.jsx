import { useEffect, useLayoutEffect, useRef } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import gsap from 'gsap'
import { Glyph } from './ui'
import { destinationFor, destinations } from '../content/board'
import { profile } from '../content/profile'
import { useGoHome } from '../lib/home'
import { voyage } from '../lib/voyage'

const EXIT = 0.28
const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"]), input, select, textarea'

// The content surface: a modal that takes over most of the screen once a destination is chosen.
export default function Panel({ phase, dive, turn, section, wide, onExited, children }) {
  const ref = useRef(null)
  const scrollRef = useRef(null)
  const scrimRef = useRef(null)
  const washRef = useRef(null)
  const fresh = useRef(true)
  const navigate = useNavigate()
  const goHome = useGoHome()
  const dest = destinationFor(section)

  // Opening and closing. Coming from the board, the surface waits while the camera travels, then
  // appears in the colour of the ground now filling the view, which clears to paper. Every move
  // starts from the current state, so changing one's mind halfway never jumps.
  useLayoutEffect(() => {
    const el = ref.current
    const scrim = scrimRef.current
    const wash = washRef.current
    const parts = [el, scrim, wash]
    const wasFresh = fresh.current
    fresh.current = false
    gsap.killTweensOf(parts)
    if (phase === 'shown') return
    if (phase === 'leave') {
      const tl = gsap.timeline({ onComplete: onExited })
      tl.to(wash, { opacity: 0.55, duration: EXIT * 0.6, ease: 'power1.out' }, 0)
        .to(el, { opacity: 0, scale: 0.975, duration: EXIT, ease: 'power2.in' }, 0)
        .to(scrim, { opacity: 0, duration: EXIT, ease: 'power1.inOut' }, 0)
      // If frames stall (a hidden tab), still leave.
      const late = setTimeout(() => tl.progress(1), EXIT * 1000 + 200)
      return () => {
        clearTimeout(late)
        tl.kill()
      }
    }
    if (wasFresh) {
      gsap.set([el, scrim], { opacity: 0 })
      gsap.set(el, { scale: dive ? 0.94 : 0.97 })
      gsap.set(wash, { opacity: dive ? 1 : 0.6 })
    }
    const at = dive ? voyage.remaining() / 1000 : 0
    const T = dive ? voyage.pace.surface : 0.3
    // Until it can be seen it cannot be pressed: a second click lands on nothing.
    const overlay = el.parentElement
    overlay.style.pointerEvents = at ? 'none' : ''
    const settle = () => {
      overlay.style.pointerEvents = ''
      gsap.set(parts, { clearProps: 'opacity,transform' })
    }
    const tl = gsap.timeline({ onComplete: settle })
    tl.to(el, { opacity: 1, duration: T * 0.6, ease: 'power1.out' }, at)
      .to(el, { scale: 1, duration: T, ease: 'power3.out' }, at)
      .to(scrim, { opacity: 1, duration: T, ease: 'power1.out' }, at)
      .to(wash, { opacity: 0, duration: T, ease: 'power1.inOut' }, at + T * 0.25)
      .call(() => (overlay.style.pointerEvents = ''), null, at + T * 0.4)
    const late = setTimeout(() => tl.progress(1), (at + T * 1.25) * 1000 + 400)
    return () => {
      clearTimeout(late)
      tl.kill()
      overlay.style.pointerEvents = ''
    }
    // `dive` only describes this entrance; `onExited` is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  // New section: start at the top of its content.
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = 0
  }, [section])

  // Keep keyboard focus inside the surface while it is open.
  useEffect(() => {
    if (phase === 'leave') return
    const el = ref.current
    const onKey = (e) => {
      if (e.key !== 'Tab') return
      const items = [...el.querySelectorAll(FOCUSABLE)].filter((n) => !n.closest('[inert]') && n.getClientRects().length)
      if (!items.length) return
      const first = items[0]
      const last = items[items.length - 1]
      if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [phase])

  return (
    <div className={`overlay overlay--${wide ? 'wide' : 'full'} is-${phase} on-${dest?.terrain ?? 'desert'}`}>
      <div className="overlay__scrim" ref={scrimRef} onClick={() => navigate('/')} aria-hidden="true" />
      <section
        ref={ref}
        className={`panel panel--${wide ? 'wide' : 'full'} panel--${phase}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="panel-title"
        inert={phase === 'leave'}
      >
        <div className="panel__bar">
          <Link to="/" className="panel__back">
            <Glyph name="back" size={18} />
            Back to board
          </Link>
          <button type="button" className="panel__home" onClick={goHome}>
            <Glyph name="home" size={17} />
            Home
            <span className="sr-only">: back to the game box</span>
          </button>
          <nav className="panel__tabs" aria-label="Sections">
            {destinations.map((d) => (
              <NavLink key={d.id} to={d.to} className={`panel__tab panel__tab--${d.terrain}`}>
                <span className="panel__tab-dot" aria-hidden="true" />
                {d.label}
              </NavLink>
            ))}
          </nav>
          <a className="panel__resume" href={profile.resume} target="_blank" rel="noopener">
            Résumé
            <Glyph name="external" size={15} />
            <span className="sr-only">(PDF, opens in a new tab)</span>
          </a>
        </div>
        <div className={`panel__scroll panel__scroll--${dest?.terrain ?? 'desert'}`} ref={scrollRef} data-panel-scroll>
          <div className="panel__content" key={section} data-turn={turn}>
            {children}
          </div>
        </div>
        <div className="panel__wash" ref={washRef} aria-hidden="true" />
      </section>
    </div>
  )
}
