// Fetch what a page shows first while the visitor is still deciding (hover, focus) or while the
// camera is on its way there. Each section is asked for once.
import { projects } from '../content/projects'

const done = new Set()
const image = (src) => (new Image().src = src)

const first = {
  work: () => projects.slice(0, 4).forEach((p) => p.thumb && image(p.thumb.src)),
  experience: () => import('../three/island').catch(() => {}),
}

export function preloadSection(id) {
  if (!id || done.has(id)) return
  done.add(id)
  first[id]?.()
}
