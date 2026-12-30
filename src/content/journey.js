// The Road So Far: where each experience stands on the island, oldest first.
//
// The words come from content/experience.js (and profile.js for the founding settlement), so both
// views of the Experience page always agree. This file only says where things stand and what they
// look like. To add an experience:
//   1. Add the role to content/experience.js.
//   2. Add a stop below, before 'next': its id, a short `name` and `when` for labels, its `tile`,
//      the tiles its road passes `through` from the previous stop, and a `kind` of landmark
//      (see the builders in three/landmarks.js; 'settlement' is the plain default).
//   3. Give it some land: tiles in `land` whose `with` is its id. They rise when it arrives.
// Status is read from the data: `incoming` roles are drawn as construction sites.
import { experience } from './experience'
import { profile } from './profile'

const founding = {
  id: 'ucsd',
  role: 'Data Science student',
  org: profile.education.school,
  place: profile.education.degree,
  dates: profile.education.expected,
  summary: 'The founding settlement. Everything else on the island is built from here.',
  link: { label: 'Education on the About page', to: '/about' },
  founding: true,
}

const unexplored = {
  id: 'next',
  role: 'Unexplored territory',
  org: 'The next chapter',
  dates: 'Still to come',
  summary: 'The road keeps going. This part of the map has not been drawn yet.',
  link: { label: 'Get in touch', to: '/contact' },
  unexplored: true,
}

// [q, r] are axial hex coordinates (pointy top): +q runs right, +r runs towards the camera.
const stops = [
  { id: 'ucsd', name: 'UC San Diego', when: 'Founding', tile: [-3, 0], kind: 'campus' },
  { id: 'cce', name: 'CCE', when: 'Feb 2026', tile: [-1, -1], through: [[-2, 0]], kind: 'solar' },
  { id: 'ds3', name: 'DS3', when: 'Aug 2026', tile: [-1, 1], through: [[-1, 0]], kind: 'city' },
  { id: 'i4ns', name: 'i4NS', when: 'Sept 2026', tile: [1, -1], through: [[0, 0]], kind: 'outpost' },
  { id: 'pmc', name: 'PM Club', when: 'Jan 2027', tile: [1, 1], through: [[1, 0]], kind: 'market' },
  { id: 'famfluence', name: 'FamFluence', when: 'Jan 2027', tile: [2, 2], through: [[2, 1]], kind: 'port' },
  { id: 'usafacts', name: 'USAFacts', when: 'Summer 2027', tile: [3, -1], through: [[3, 1], [3, 0]], kind: 'observatory' },
  { id: 'next', name: 'What’s next', when: 'Beyond', tile: [5, -2], through: [[4, -1]], kind: 'unexplored' },
]

const byId = Object.fromEntries([founding, ...experience, unexplored].map((e) => [e.id, e]))

export const journey = stops.filter((s) => byId[s.id]).map((s) => ({ ...byId[s.id], ...s }))

if (import.meta.env.DEV) {
  const missing = experience.filter((e) => !stops.some((s) => s.id === e.id)).map((e) => e.id)
  if (missing.length) console.warn(`content/journey.js: no landmark yet for ${missing.join(', ')}`)
}

// Land, as [q, r, terrain, height]. Each group rises from the sea when its stop arrives.
const territory = {
  ucsd: [[-3, 0, 'pasture', 0.28], [-3, -1, 'wheat', 0.2], [-4, 1, 'forest', 0.22], [-3, 1, 'pasture', 0.2]],
  cce: [[-1, -1, 'pasture', 0.22], [-2, 0, 'pasture', 0.22], [-2, -1, 'wheat', 0.18], [-1, -2, 'forest', 0.26]],
  ds3: [[-1, 1, 'pasture', 0.34], [-1, 0, 'pasture', 0.24], [-2, 1, 'pasture', 0.2], [-2, 2, 'pasture', 0.22], [-3, 2, 'forest', 0.18], [-1, 2, 'wheat', 0.2]],
  i4ns: [[1, -1, 'mountains', 0.5], [0, 0, 'forest', 0.32], [0, -1, 'mountains', 0.42], [1, -2, 'mountains', 0.4], [2, -2, 'forest', 0.3]],
  pmc: [[1, 1, 'desert', 0.24], [1, 0, 'pasture', 0.32], [0, 1, 'pasture', 0.24], [0, 2, 'wheat', 0.18]],
  famfluence: [[2, 2, 'desert', 0.18], [2, 1, 'pasture', 0.22], [1, 2, 'hills', 0.2]],
  usafacts: [[3, -1, 'hills', 0.48], [3, 1, 'pasture', 0.2], [3, 0, 'pasture', 0.3], [2, 0, 'forest', 0.28], [2, -1, 'wheat', 0.34], [3, -2, 'mountains', 0.4]],
  next: [[4, -1, 'unexplored', 0.3], [5, -2, 'unexplored', 0.26], [5, -1, 'unexplored', 0.2]],
}

export const land = Object.entries(territory).flatMap(([id, tiles]) => tiles.map(([q, r, terrain, h]) => ({ q, r, terrain, h, with: id })))

// The latest stop that is not still to come: where the road has actually reached.
export const todayIndex = journey.reduce((at, s, i) => (s.incoming || s.unexplored ? at : i), 0)

export const statusOf = (s) => (s.incoming ? 'Incoming' : s.current ? 'Current' : null)
