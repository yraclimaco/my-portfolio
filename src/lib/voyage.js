// Timing shared by everything that takes part in moving between the board and a page: the camera
// (three/world.js), the content surface (components/Panel.jsx), and pages that would rather wait
// for the surface to be in view before starting something heavy or something worth seeing.

// Seconds. `dive` and `rise` are the camera's; `reveal` is when the surface starts to appear.
const FULL = { dive: 0.8, reveal: 0.52, surface: 0.36, rise: 0.85 }
// For devices that cannot keep up: the same journey, over sooner.
const LITE = { dive: 0.45, reveal: 0.2, surface: 0.26, rise: 0.5 }

let lite = (navigator.deviceMemory ?? 8) <= 2
let arrivesAt = 0
let restsAt = 0

export const voyage = {
  // True while a 3D board is up and able to move.
  ready: false,
  get pace() {
    return lite ? LITE : FULL
  },
  // The board reports how long its frames took on a journey; a slow one shortens the next.
  report(msPerFrame) {
    lite = msPerFrame > 34
  },
  // A page is on its way: in view after `reveal` seconds, and still `opening` seconds later.
  begin(reveal, opening) {
    arrivesAt = performance.now() + reveal * 1000
    restsAt = arrivesAt + opening * 1000
  },
  // Milliseconds until the surface is in view (0 when it already is).
  remaining: () => Math.max(0, arrivesAt - performance.now()),
  // Resolves once nothing is moving: the moment for heavy work that would drop frames.
  settled: () => new Promise((r) => setTimeout(r, Math.max(0, restsAt - performance.now()))),
}
