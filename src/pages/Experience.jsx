import { useState } from 'react'
import IslandView from '../components/journey/IslandView'
import TimelineView from '../components/journey/TimelineView'
import { session } from '../lib/session'
import { usePageMeta } from '../lib/usePageMeta'

const VIEW_KEY = 'yc:road-view'
const VIEWS = [
  ['world', 'World View'],
  ['timeline', 'Timeline View'],
]

// The Road So Far: one set of experiences (content/experience.js), two ways to read it.
export default function Experience() {
  usePageMeta('Experience', 'The Road So Far: the experience of Yra Climaco across data analytics, product development, and research, as an interactive island and a timeline.')
  const [view, setView] = useState(() => (session.get(VIEW_KEY) === 'timeline' ? 'timeline' : 'world'))
  const choose = (v) => {
    setView(v)
    session.set(VIEW_KEY, v)
  }

  return (
    <div className="section section--road">
      <header className="section__head road-head">
        <div>
          <h1 id="panel-title" className="section__title" tabIndex={-1}>
            The Road So Far
          </h1>
          <p className="section__lead">Every experience builds something. Here’s what I’ve built so far.</p>
        </div>
        <div className="view-toggle" role="group" aria-label="Choose a view">
          {VIEWS.map(([id, label]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => choose(id)}>
              {label}
            </button>
          ))}
        </div>
      </header>
      {view === 'world' ? <IslandView /> : <TimelineView />}
    </div>
  )
}
