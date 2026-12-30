import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { about, certification, interests, involvement } from '../content/about'
import { profile } from '../content/profile'
import { MOTION_OK, finishIfStalled, gsap, panelScroller, refreshWhenSettled, revealOnce, useGSAP } from '../lib/scroll'
import { usePageMeta } from '../lib/usePageMeta'

// Line icons for the interest tiles.
const ICONS = {
  chart: <path d="M4 20h16M7 16v-4M12 16V8M17 16v-6M6 8l5-4 3 3 4-4" />,
  phone: <path d="M8 3h8a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 16 21H8a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 8 3ZM10.5 18h3" />,
  gamepad: <path d="M7 8h10a4.5 4.5 0 0 1 4.4 5.400l-.5 2.4a2.2 2.2 0 0 1-3.8 1L15.5 15h-7l-1.600 1.800a2.2 2.2 0 0 1-3.8-1l-.5-2.4A4.5 4.5 0 0 1 7 8ZM8 10.500v3M6.500 12h3M15.500 11h.01M17.500 13h.01" />,
}

function Interest({ item }) {
  return (
    <li className={`interest interest--${item.id}`}>
      <span className="interest__hex" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          {ICONS[item.icon]}
        </svg>
      </span>
      <h3 className="interest__title">{item.title}</h3>
      <p className="interest__text">{item.text}</p>
    </li>
  )
}

export default function About() {
  usePageMeta('About', 'About Yra Climaco: Data Science at UC San Diego, background, and goals.')
  const root = useRef(null)

  useGSAP(
    () => {
      const scroller = panelScroller(root.current)
      const mm = gsap.matchMedia()
      mm.add(MOTION_OK, () => {
        const intro = gsap
          .timeline({ delay: 0.15 })
          .from('.about__portrait-img', { y: 18, opacity: 0, duration: 0.7, ease: 'power3.out' })
          .from('.about__copy > *', { y: 12, opacity: 0, duration: 0.5, stagger: 0.08, ease: 'power2.out' }, 0.05)
        const offs = [
          finishIfStalled(intro),
          revealOnce('.interest', scroller, { stagger: 0.07 }),
          revealOnce('.fact', scroller),
          revealOnce('.involve__item', scroller, { stagger: 0.07 }),
          refreshWhenSettled(root.current),
        ]
        return () => offs.forEach((f) => f())
      })
    },
    { scope: root },
  )

  return (
    <div className="section section--about" ref={root}>
      <header className="section__head">
        <h1 id="panel-title" className="section__title" tabIndex={-1}>
          About
        </h1>
      </header>

      <div className="about">
        <figure className="portrait">
          <img
            className="about__portrait-img"
            src={profile.portrait.src}
            width={profile.portrait.width}
            height={profile.portrait.height}
            alt="Portrait of Yra Climaco, smiling, wearing glasses and a pinstripe jacket."
          />
          <figcaption>
            {profile.name}
            <span>{profile.location}</span>
          </figcaption>
        </figure>
        <div className="about__copy">
          {about.paragraphs.map((t, i) => (
            <p key={t} className={i === 0 ? 'about__lead' : undefined}>
              {t}
            </p>
          ))}
          <p className="about__more">
            See my <Link to="/skills">Skills</Link>, or what I do <Link to="/beyond-data">Beyond Data</Link>.
          </p>
        </div>
      </div>

      <section className="block" aria-labelledby="interests-title">
        <h2 id="interests-title" className="section__h2">
          What drives my curiosity
        </h2>
        <ul className="interests">
          {interests.map((item) => (
            <Interest key={item.id} item={item} />
          ))}
        </ul>
      </section>

      <section className="block" aria-labelledby="facts-title">
        <h2 id="facts-title" className="section__h2">
          Education and certification
        </h2>
        <dl className="facts">
          <div className="fact">
            <dt>Degree</dt>
            <dd>
              <strong>{profile.education.school}</strong>
              <span>{profile.education.degree}</span>
              <span>GPA {profile.education.gpa}</span>
              <span className="muted">{profile.education.expected}</span>
            </dd>
          </div>
          <div className="fact">
            <dt>Certification</dt>
            <dd>
              <strong>{certification.name}</strong>
              <span className="muted">
                {certification.issuer}
                <span aria-hidden="true"> · </span>
                {certification.date}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <section className="block" aria-labelledby="involve-title">
        <h2 id="involve-title" className="section__h2">
          Campus involvement
        </h2>
        <ul className="involve">
          {involvement.map((x) => (
            <li className="involve__item" key={x.id}>
              <h3 className="involve__title">
                {x.logo && <img className="involve__logo" src={x.logo} width="32" height="32" alt="" />}
                {x.title}
              </h3>
              {x.meta && <p className="involve__meta">{x.meta}</p>}
              <p className="involve__text">{x.text}</p>
              <Link className="involve__link" to={x.link.to}>
                {x.link.label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
