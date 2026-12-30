import { Link } from 'react-router-dom'
import { statusOf } from '../../content/journey'

export function OrgLogo({ logo, className = 'role__logo' }) {
  if (!logo) return null
  return (
    <img
      className={`${className}${logo.mono ? ' role__logo--mono' : ''}`}
      src={logo.src}
      width={logo.width}
      height={logo.height}
      style={{ '--logo-size': `${logo.size}px` }}
      alt=""
      decoding="async"
    />
  )
}

// Everything there is to say about one stop. Both views of the Experience page use this, so a role
// reads the same in the island's detail panel and in the timeline.
export default function RoleContent({ job, headingId, headingRef }) {
  const status = statusOf(job)
  return (
    <>
      <OrgLogo logo={job.logo} />
      <p className="role__when">
        {job.dates && <span>{job.dates}</span>}
        {status && <span className={`tag${job.incoming ? ' tag--incoming' : ''}`}>{status}</span>}
      </p>
      <h2 className="role__title" id={headingId} ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
        {job.role}
      </h2>
      <p className="role__org">
        {job.org}
        {job.place && (
          <>
            <span aria-hidden="true"> · </span>
            {job.place}
          </>
        )}
      </p>
      {job.awards && (
        <ul className="chips role__awards" aria-label="Awards">
          {job.awards.map((a) => (
            <li key={a}>
              <svg viewBox="0 0 12 14" width="11" height="13" aria-hidden="true">
                <path d="M2 1v12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                <path d="M3 1.6h7.5L8.4 4.4l2.1 2.8H3z" fill="#f6bd2f" />
              </svg>
              {a}
            </li>
          ))}
        </ul>
      )}
      <p className="role__summary">{job.summary}</p>
      {job.bullets && (
        <ul className="bullets">
          {job.bullets.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {job.skills && (
        <ul className="chips" aria-label="Skills used">
          {job.skills.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ul>
      )}
      {job.link && (
        <p className="role__link">
          <Link to={job.link.to}>{job.link.label}</Link>
        </p>
      )}
    </>
  )
}
