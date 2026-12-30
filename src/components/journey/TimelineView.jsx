import { useEffect, useRef } from 'react'
import { Link, useLocation } from 'react-router-dom'
import RoleContent from './RoleContent'
import { experience } from '../../content/experience'
import { MOTION_OK, ScrollTrigger, arriveAtAnchor, gsap, panelScroller, refreshWhenSettled, useGSAP } from '../../lib/scroll'

// The conventional view: every role in full, newest first.
export default function TimelineView() {
  const root = useRef(null)
  const location = useLocation()

  // Arriving at a specific role (/experience#ds3): go to it once the surface has opened.
  useEffect(() => arriveAtAnchor(location.hash.slice(1)), [location.hash])

  useGSAP(
    () => {
      const scroller = panelScroller(root.current)
      if (!scroller) return
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        // Markers start unfilled only when they will be filled in; otherwise they show as reached.
        const timeline = root.current.querySelector('.timeline')
        timeline.classList.add('is-animated')
        // The connecting line draws with the scroll (tied directly to it, no smoothing lag). On a
        // surface too short to scroll, 'max' is 0 and the line is simply drawn in full.
        gsap.fromTo(
          '.timeline__fill',
          { scaleY: 0 },
          { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.timeline', scroller, start: 'top 75%', end: 'max', scrub: true } },
        )
        // Each entry is emphasised once as it arrives: its marker fills and the entry rises in.
        gsap.utils.toArray('.role', root.current).forEach((role, i) => {
          const body = role.querySelector('.role__body')
          gsap.set(body, { opacity: 0, y: 14 })
          ScrollTrigger.create({
            trigger: role,
            scroller,
            start: 'top 88%',
            once: true,
            onEnter: () => {
              role.classList.add('is-reached')
              gsap.to(body, { opacity: 1, y: 0, duration: 0.5, ease: 'power2.out', delay: i < 2 ? 0.12 + i * 0.08 : 0, clearProps: 'transform' })
            },
          })
        })
        // Safety net (wall clock): anything on screen that missed its trigger is shown anyway.
        const safety = setTimeout(() =>
          gsap.utils.toArray('.role', root.current).forEach((role) => {
            const r = role.getBoundingClientRect()
            const box = scroller.getBoundingClientRect()
            if (r.top < box.bottom && !role.classList.contains('is-reached')) {
              role.classList.add('is-reached')
              gsap.set(role.querySelector('.role__body'), { opacity: 1, y: 0 })
            }
          }),
        1600)
        const stopRefresh = refreshWhenSettled(root.current)
        return () => {
          clearTimeout(safety)
          stopRefresh()
          timeline.classList.remove('is-animated')
        }
      })
    },
    { scope: root },
  )

  return (
    <div className="road-timeline" ref={root}>
      <div className="timeline">
        <div className="timeline__line" aria-hidden="true">
          <span className="timeline__fill" />
        </div>
        <ol className="roles">
          {experience.map((job) => (
            <li className={`role${job.current || job.incoming ? ' is-current' : ''}`} key={job.id} id={job.id}>
              <span className="role__dot" aria-hidden="true" />
              <div className="role__body">
                <RoleContent job={job} />
              </div>
            </li>
          ))}
        </ol>
      </div>
      <p className="section__aside">
        Education and certification are on the <Link to="/about">About</Link> page.
      </p>
    </div>
  )
}
