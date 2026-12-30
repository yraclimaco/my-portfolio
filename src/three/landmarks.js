// The buildings on the career island (see content/journey.js). Each is a small wooden-game-piece
// model put together from simple painted parts, then merged, so a landmark is only a couple of
// draw calls. Everything is built around the origin, standing on y = 0, facing +z.
//
// A builder returns { height, flags } and fills `c`:
//   c.add(parts, { x, y, z, rot, s })   solid, painted parts
//   c.lit(parts, { ... })               windows: dark by day, warm at night
import {
  BoxGeometry,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Matrix4,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { part, pine } from './atmosphere'

const C = {
  wall: '#f7ecd6',
  wallWarm: '#f0dcbc',
  terracotta: '#cd6145',
  slate: '#6e8aa0',
  sage: '#7fa178',
  timber: '#b98e6a',
  timberPale: '#dcbd93',
  timberDark: '#8a6749',
  stone: '#c9cdd0',
  stoneDark: '#a3abb3',
  concrete: '#e2dccf',
  sand: '#eadcb8',
  panel: '#3f6286',
  gold: '#f3bd3c',
  white: '#fffaf0',
  coral: '#e58a72',
  teal: '#5fb0b3',
  asphalt: '#8d949a',
}
export const FLAG = { gold: '#f6bd2f', sage: '#6fa06f', coral: '#e2775d', blue: '#5b93b8', cream: '#fff3da' }

const boxG = new BoxGeometry(1, 1, 1)
const softG = new RoundedBoxGeometry(1, 1, 1, 2, 0.08)
const cylG = new CylinderGeometry(1, 1, 1, 10)
const roundG = new CylinderGeometry(1, 1, 1, 20)
const coneG = new ConeGeometry(1, 1, 4, 1).rotateY(Math.PI / 4)
const ballG = new SphereGeometry(1, 12, 8)

// Boxes and posts are placed by the middle of their base.
const block = (w, h, d, color, x = 0, y = 0, z = 0, o = {}) => part(boxG, color, x, y + h / 2, z, { sx: w, sy: h, sz: d, shade: 0.08, ...o })
const soft = (w, h, d, color, x = 0, y = 0, z = 0, o = {}) => part(softG, color, x, y + h / 2, z, { sx: w, sy: h, sz: d, shade: 0.08, ...o })
const post = (r, h, color, x = 0, y = 0, z = 0, o = {}) => part(cylG, color, x, y + h / 2, z, { sx: r, sy: h, sz: r, shade: 0.06, ...o })
const drum = (r, h, color, x = 0, y = 0, z = 0, o = {}) => part(roundG, color, x, y + h / 2, z, { sx: r, sy: h, sz: r, shade: 0.1, ...o })
const pyramid = (w, h, d, color, x = 0, y = 0, z = 0) => part(coneG, color, x, y + h / 2, z, { sx: w * 0.707, sy: h, sz: d * 0.707, shade: 0.12 })

// A gabled body: the classic settlement silhouette, turned so the gable faces +z.
function gable(w, wallH, peakH, d, color) {
  const s = new Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(w / 2, wallH)
  s.lineTo(0, wallH + peakH)
  s.lineTo(-w / 2, wallH)
  s.closePath()
  const g = new ExtrudeGeometry(s, { depth: d, bevelEnabled: false }).translate(0, 0, -d / 2)
  return part(g, color, 0, 0, 0, { shade: 0.08 })
}

function roofSlabs(w, wallH, peakH, d, color, { over = 0.03, t = 0.024 } = {}) {
  const run = w / 2 + over
  const drop = (peakH / (w / 2)) * over
  const len = Math.hypot(run, peakH + drop)
  const a = Math.atan2(peakH + drop, run)
  return [-1, 1].map((side) =>
    part(boxG, color, (side * run) / 2, wallH + (peakH - drop) / 2 + t * 0.55, 0, { sx: len + t * 0.6, sy: t, sz: d + over * 2, tiltZ: -side * a, shade: 0.04 }),
  )
}

const windowPane = (w, h, x, y, z) => block(w, h, 0.008, '#ffffff', x, y, z, { shade: 0 })

// A house. Returns solid parts and window parts, to be placed together.
function house({ w = 0.24, h = 0.13, peak = 0.11, d = 0.28, wall = C.wall, roof = C.terracotta, chimney = true, door = true } = {}) {
  const solid = [gable(w, h, peak, d, wall), ...roofSlabs(w, h, peak, d, roof), block(w + 0.02, 0.018, d + 0.02, C.stoneDark)]
  if (chimney) solid.push(block(0.036, 0.1, 0.036, C.stone, w * 0.24, h + peak * 0.35, -d * 0.2))
  if (door) solid.push(block(0.05, 0.085, 0.01, C.timberDark, 0, 0.012, d / 2 + 0.002))
  const glass = [windowPane(0.036, 0.036, 0, h + 0.012, d / 2 + 0.002)]
  if (w > 0.22) glass.push(windowPane(0.036, 0.042, -w * 0.32, 0.055, d / 2 + 0.002), windowPane(0.036, 0.042, w * 0.32, 0.055, d / 2 + 0.002))
  for (const side of [-1, 1]) for (const k of [-0.22, 0.22]) glass.push(block(0.008, 0.042, 0.042, '#ffffff', side * (w / 2 + 0.002), 0.055, k * d, { shade: 0 }))
  return { solid, glass }
}

// Scaffolding around a w × d footprint: poles, rails and a plank deck at each level.
function scaffold(w, d, h, levels = 2) {
  const out = []
  const xs = [-w / 2, 0, w / 2]
  const zs = [-d / 2, d / 2]
  for (const x of xs) for (const z of zs) out.push(post(0.009, h, C.timberPale, x, 0, z))
  for (const x of [-w / 2, w / 2]) out.push(post(0.009, h, C.timberPale, x, 0, 0))
  for (let l = 1; l <= levels; l++) {
    const y = (h * l) / (levels + 0.25)
    for (const z of zs) {
      out.push(block(w + 0.05, 0.011, 0.011, C.timber, 0, y, z))
      out.push(block(w + 0.02, 0.01, 0.05, C.timberPale, 0, y - 0.012, z + Math.sign(z) * 0.018))
    }
    for (const x of [-w / 2, w / 2]) out.push(block(0.011, 0.011, d + 0.05, C.timber, x, y, 0))
  }
  // One diagonal brace on each long side.
  const len = Math.hypot(w / 2, h * 0.42)
  for (const z of zs) out.push(part(boxG, C.timber, w * 0.25, h * 0.24, z, { sx: len, sy: 0.009, sz: 0.009, tiltZ: Math.atan2(h * 0.42, w / 2), shade: 0 }))
  return out
}

function crane(h = 0.62) {
  return [
    block(0.09, 0.03, 0.09, C.stoneDark),
    post(0.014, h, C.gold),
    block(0.42, 0.018, 0.018, C.gold, 0.1, h - 0.03, 0),
    block(0.06, 0.045, 0.04, C.stoneDark, -0.1, h - 0.06, 0),
    post(0.003, 0.2, C.timberDark, 0.26, h - 0.23, 0),
    soft(0.07, 0.04, 0.05, C.timber, 0.26, h - 0.27, 0),
  ]
}

const lumber = () => [0, 1, 2, 3, 4].map((i) => block(0.2, 0.02, 0.028, i % 2 ? C.timberPale : C.timber, 0, i < 3 ? 0 : 0.021, (i < 3 ? i - 1 : i - 3.5) * 0.032))

const crate = (s = 0.06, color = C.timber) => [soft(s, s, s, color), block(s + 0.004, 0.008, s + 0.004, C.timberDark, 0, s * 0.45, 0)]

// A pier running out over the water, and the little boat tied to it.
function pier() {
  const out = []
  for (let i = 0; i < 13; i++) out.push(block(0.2, 0.016, 0.052, i % 3 === 1 ? C.timber : C.timberPale, 0, -0.03, 0.42 + i * 0.06))
  for (const z of [0.6, 0.84, 1.08]) for (const x of [-0.09, 0.09]) out.push(post(0.014, 0.3, C.timberDark, x, -0.24, z))
  return out
}

function boat() {
  const hull = new Shape()
  hull.moveTo(0, 0.2)
  hull.quadraticCurveTo(0.09, 0.08, 0.075, -0.12)
  hull.lineTo(-0.075, -0.12)
  hull.quadraticCurveTo(-0.09, 0.08, 0, 0.2)
  const hullG = new ExtrudeGeometry(hull, { depth: 0.06, bevelEnabled: false }).rotateX(Math.PI / 2)
  return [part(hullG, C.terracotta, 0, 0.06, 0, { shade: 0.2 }), block(0.1, 0.05, 0.08, C.white, 0, 0.055, 0.03), block(0.12, 0.012, 0.1, C.teal, 0, 0.105, 0.03), post(0.006, 0.24, C.timberDark, 0, 0.05, -0.05)]
}

// ---------- Landmarks

const builders = {
  // UC San Diego: the founding settlement, around a library of widening concrete tiers.
  campus(c) {
    const tiers = [0.2, 0.3, 0.4, 0.42, 0.32, 0.2]
    const lib = []
    const glass = []
    for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      lib.push(part(boxG, C.concrete, x * 0.1, 0.09, z * 0.1, { sx: 0.035, sy: 0.22, sz: 0.035, tiltZ: -x * 0.42, tiltX: z * 0.42, shade: 0.12 }))
    }
    lib.push(block(0.12, 0.17, 0.12, C.concrete), drum(0.3, 0.02, C.sand))
    tiers.forEach((w, i) => {
      const y = 0.16 + i * 0.062
      lib.push(block(w, 0.018, w, C.concrete, 0, y, 0))
      glass.push(block(w - 0.03, 0.044, w - 0.03, '#ffffff', 0, y + 0.018, 0, { shade: 0 }))
    })
    lib.push(block(0.21, 0.02, 0.21, C.concrete, 0, 0.16 + tiers.length * 0.062, 0))
    c.add(lib, { x: 0.02, z: -0.16, rot: 0.5 })
    c.lit(glass, { x: 0.02, z: -0.16, rot: 0.5 })
    c.house({ roof: C.sage }, { x: -0.42, z: 0.22, rot: 0.5, s: 0.82 })
    c.tree(0.46, 0.22, 0.34)
    c.tree(-0.42, -0.3, 0.4)
    return { height: 0.62, flags: [{ x: 0.02, y: 0.55, z: -0.16, h: 0.18, color: FLAG.blue }] }
  },

  // Center for Community Energy: cottages with solar roofs, and a row of ground panels.
  solar(c) {
    const cottage = (at, roof) => {
      c.house({ w: 0.28, d: 0.32, roof, chimney: false }, at)
      const slope = Math.atan2(0.11, 0.14)
      const cells = [-1, 0, 1].map((k) => part(boxG, C.panel, 0.075, 0.218, k * 0.09, { sx: 0.13, sy: 0.012, sz: 0.078, tiltZ: -slope, shade: 0 }))
      c.add(cells, at)
    }
    cottage({ x: -0.16, z: -0.16, rot: 0.25 }, C.terracotta)
    cottage({ x: 0.3, z: -0.28, rot: 0.1, s: 0.82 }, C.slate)
    for (let i = 0; i < 3; i++) {
      c.add(
        [
          post(0.01, 0.07, C.stoneDark, 0, 0, 0),
          part(boxG, C.panel, 0, 0.095, 0, { sx: 0.17, sy: 0.012, sz: 0.12, tiltX: 0.6, shade: 0 }),
          part(boxG, C.white, 0, 0.0955, 0, { sx: 0.006, sy: 0.0135, sz: 0.12, tiltX: 0.6, shade: 0 }),
        ],
        { x: -0.12 + i * 0.23, z: 0.3 - i * 0.03, rot: 0.15 },
      )
    }
    c.tree(-0.5, 0.12, 0.3)
    return { height: 0.36, flags: [] }
  },

  // DS3 and ParkSmart: a city, with a gold flag for each showcase award and a tidy car park.
  city(c, stop) {
    const keep = [
      block(0.24, 0.5, 0.24, C.wall),
      block(0.28, 0.025, 0.28, C.stone, 0, 0.5, 0),
      block(0.27, 0.02, 0.27, C.stoneDark),
      block(0.055, 0.1, 0.012, C.timberDark, 0, 0.01, 0.122),
    ]
    for (const x of [-0.115, 0, 0.115]) for (const z of [-0.115, 0.115]) keep.push(block(0.05, 0.04, 0.05, C.stone, x, 0.525, z))
    keep.push(pyramid(0.2, 0.15, 0.2, C.terracotta, 0, 0.525, 0))
    const at = { x: -0.06, z: -0.2, rot: 0.2 }
    c.add(keep, at)
    const panes = []
    for (const y of [0.17, 0.29, 0.41]) for (const x of [-0.06, 0.06]) panes.push(windowPane(0.038, 0.055, x, y, 0.122), block(0.006, 0.055, 0.038, '#ffffff', 0.122, y, x, { shade: 0 }))
    c.lit(panes, at)
    c.house({ w: 0.26, h: 0.2, peak: 0.13, d: 0.32 }, { x: 0.3, z: -0.24, rot: 0.2 })
    c.house({ w: 0.24, h: 0.16, d: 0.3, roof: C.slate }, { x: -0.38, z: -0.06, rot: 0.65 })
    c.house({ w: 0.2, d: 0.22, roof: C.terracotta }, { x: -0.3, z: 0.3, rot: 0.4, s: 0.9 })
    // The car park.
    const lot = [soft(0.4, 0.014, 0.25, C.asphalt)]
    for (let i = 0; i < 5; i++) lot.push(block(0.006, 0.016, 0.12, C.white, -0.16 + i * 0.08, 0, -0.05))
    ;[C.coral, null, C.teal, C.gold].forEach((color, i) => {
      if (!color) return
      const x = -0.12 + i * 0.08
      lot.push(soft(0.048, 0.03, 0.09, color, x, 0.018, -0.05), soft(0.04, 0.024, 0.046, C.white, x, 0.044, -0.054))
    })
    c.add(lot, { x: 0.2, z: 0.26, rot: 0.2 })
    // One gold flag for each award in the data: on the keep, then on the houses.
    const spots = [
      { x: -0.06, y: 0.66, z: -0.2, h: 0.22 },
      { x: 0.3, y: 0.34, z: -0.24, h: 0.2 },
      { x: -0.38, y: 0.27, z: -0.06, h: 0.2 },
    ]
    return { height: 0.84, flags: spots.slice(0, stop.awards?.length ?? 0).map((s) => ({ ...s, color: FLAG.gold })) }
  },

  // i4NS: a survey outpost in the mountains, with a listening dish and a mast.
  outpost(c) {
    const rock = (x, z, r, h, rot) => c.add([part(ballG, C.stoneDark, 0, 0, 0, { sx: r, sy: h, sz: r * 0.85, shade: 0.24 })], { x, z, rot })
    rock(-0.4, -0.3, 0.2, 0.2, 0.4)
    rock(0.46, 0.02, 0.13, 0.12, 1)
    c.add([soft(0.62, 0.05, 0.46, C.stone)], { x: 0.02, z: -0.08, rot: 0.2 })
    c.house({ w: 0.24, d: 0.3, wall: C.wallWarm, roof: C.sage }, { x: -0.13, y: 0.05, z: -0.04, rot: 0.35 })
    const dish = [
      block(0.1, 0.07, 0.1, C.wall),
      post(0.018, 0.09, C.stoneDark, 0, 0.07, 0),
      part(new SphereGeometry(1, 18, 7, 0, Math.PI * 2, 0, Math.PI * 0.36).rotateX(Math.PI), C.white, 0, 0.32, 0.05, { sx: 0.17, sy: 0.17, sz: 0.17, tiltX: 0.75, shade: 0.05 }),
      part(cylG, C.stoneDark, 0, 0.26, 0.1, { sx: 0.006, sy: 0.17, sz: 0.006, tiltX: 0.75, shade: 0 }),
      part(ballG, C.coral, 0, 0.33, 0.165, { sx: 0.016, sy: 0.016, sz: 0.016, shade: 0 }),
    ]
    c.add(dish, { x: 0.22, y: 0.05, z: -0.1, rot: 0.35 })
    const mast = [post(0.008, 0.46, C.timberDark)]
    for (const y of [0.24, 0.33, 0.41]) mast.push(block(0.12 - y * 0.12, 0.006, 0.006, C.timberDark, 0, y, 0))
    c.add(mast, { x: -0.02, y: 0.05, z: -0.28, rot: 0.6 })
    c.tree(-0.34, 0.3, 0.3)
    return { height: 0.56, flags: [{ x: -0.3, y: 0.05, z: 0.14, h: 0.34, color: FLAG.sage }] }
  },

  // Product Management Club: a market hall going up, with its first stalls in place.
  market(c, stop) {
    c.add([soft(0.5, 0.03, 0.4, C.stone)], { x: -0.04, z: -0.12, rot: 0.2 })
    const frame = []
    for (const x of [-0.18, 0, 0.18]) {
      for (const z of [-0.13, 0.13]) frame.push(block(0.024, 0.2, 0.024, C.timber, x, 0.03, z))
      for (const side of [-1, 1]) frame.push(part(boxG, C.timber, x, 0.285, side * 0.07, { sx: 0.02, sy: 0.018, sz: 0.18, tiltX: side * 0.68, shade: 0 }))
    }
    frame.push(block(0.42, 0.022, 0.024, C.timber, 0, 0.225, -0.13), block(0.42, 0.022, 0.024, C.timber, 0, 0.225, 0.13), block(0.42, 0.02, 0.02, C.timber, 0, 0.335, 0))
    // Half of the back wall and the first strip of roof are in.
    frame.push(block(0.2, 0.12, 0.018, C.wall, -0.09, 0.03, -0.13), part(boxG, C.coral, -0.12, 0.292, -0.075, { sx: 0.15, sy: 0.014, sz: 0.19, tiltX: -0.68, shade: 0 }))
    c.add(frame, { x: -0.04, z: -0.12, rot: 0.2 })
    if (stop.incoming) c.add(scaffold(0.52, 0.42, 0.36), { x: -0.04, z: -0.12, rot: 0.2 })
    const stall = (color) => [
      block(0.16, 0.06, 0.08, C.timberPale),
      ...[[-0.072, 0.045], [0.072, 0.045], [-0.072, -0.045], [0.072, -0.045]].map(([x, z]) => post(0.006, 0.16, C.timber, x, 0, z)),
      ...[0, 1, 2, 3].map((i) => part(boxG, i % 2 ? C.white : color, -0.063 + i * 0.042, 0.168, 0, { sx: 0.042, sy: 0.01, sz: 0.13, tiltX: 0.22, shade: 0 })),
    ]
    c.add(stall(C.coral), { x: -0.32, z: 0.3, rot: 0.3 })
    c.add(stall(C.teal), { x: -0.04, z: 0.38, rot: 0.1 })
    c.add(lumber(), { x: 0.4, z: 0.2, rot: 1.2 })
    c.add(crate(), { x: 0.42, z: -0.12, rot: 0.4 })
    c.add(crate(0.05), { x: 0.35, z: -0.02, rot: 0.1 })
    return { height: 0.5, flags: [] }
  },

  // FamFluence: a port under construction. The pier is in; the lighthouse is halfway up.
  port(c, stop) {
    const tiers = [[0.115, C.white], [0.105, C.coral], [0.096, C.white], [0.088, C.coral]]
    const light = [drum(0.17, 0.04, C.stone)]
    tiers.forEach(([r, color], i) => light.push(drum(r, 0.1, color, 0, 0.04 + i * 0.1, 0)))
    c.add(light, { x: -0.22, z: -0.2 })
    c.lit([windowPane(0.03, 0.05, 0, 0.17, 0.104), windowPane(0.03, 0.05, 0, 0.36, 0.09)], { x: -0.22, z: -0.2, rot: 0.3 })
    if (stop.incoming) c.add(scaffold(0.34, 0.34, 0.6, 3), { x: -0.22, z: -0.2, rot: 0.2 })
    c.house({ w: 0.24, d: 0.28, wall: C.wallWarm, roof: C.teal, chimney: false }, { x: 0.27, z: -0.2, rot: -0.2, s: 0.92 })
    // The pier runs out over the water.
    c.add(pier(), { x: 0.08 })
    c.add(crate(0.06), { x: 0.04, y: -0.014, z: 0.96, rot: 0.3 })
    c.add(crate(0.07, C.teal), { x: 0.36, z: 0.16, rot: 0.5 })
    c.add(crate(0.06), { x: 0.45, z: 0.08, rot: 0.2 })
    // A little boat tied alongside.
    c.add(boat(), { x: 0.36, y: -0.2, z: 0.92, rot: 0.1 })
    return { height: 0.68, flags: [] }
  },

  // USAFacts: an observatory on the high ground. The drum is built; the dome is still ribs.
  observatory(c, stop) {
    const at = { x: -0.06, z: -0.1 }
    c.add([drum(0.32, 0.04, C.stone), drum(0.25, 0.22, C.wall, 0, 0.04, 0), drum(0.27, 0.025, C.stoneDark, 0, 0.26, 0), block(0.07, 0.11, 0.02, C.timberDark, 0, 0.04, 0.245)], at)
    const panes = []
    for (const a of [0.7, -0.7, 1.4, -1.4]) panes.push(part(boxG, '#ffffff', Math.sin(a) * 0.249, 0.17, Math.cos(a) * 0.249, { sx: 0.045, sy: 0.065, sz: 0.008, rotY: a, shade: 0 }))
    c.lit(panes, at)
    const rib = new TorusGeometry(0.235, 0.009, 5, 18, Math.PI)
    const dome = [0, 1, 2, 3, 4].map((i) => part(rib, C.timber, 0, 0.285, 0, { rotY: (i / 5) * Math.PI, shade: 0.04 }))
    for (const [r, y] of [[0.205, 0.4], [0.13, 0.48]]) dome.push(part(new TorusGeometry(r, 0.007, 5, 22).rotateX(Math.PI / 2), C.timberPale, 0, y, 0, { shade: 0 }))
    // The first panels of the dome's skin, and the telescope waiting inside.
    dome.push(part(new SphereGeometry(0.232, 8, 6, 2.6, 1.25, 0.25, Math.PI / 2 - 0.3), C.slate, 0, 0.285, 0, { shade: 0.1 }))
    dome.push(part(cylG, C.gold, 0.03, 0.42, 0.06, { sx: 0.034, sy: 0.3, sz: 0.034, tiltX: 0.75, shade: 0.1 }), part(cylG, C.timberDark, 0.03, 0.5, 0.145, { sx: 0.042, sy: 0.05, sz: 0.042, tiltX: 0.75, shade: 0 }))
    c.add(dome, at)
    if (stop.incoming) {
      c.add(scaffold(0.6, 0.6, 0.36, 2), { ...at, rot: 0.35 })
      c.add(crane(0.72), { x: 0.42, z: -0.32, rot: 2.7 })
    }
    c.add(lumber(), { x: 0.4, z: 0.26, rot: 0.5 })
    return { height: 0.74, flags: [] }
  },

  // The next chapter: a signpost at the edge of the map.
  unexplored(c) {
    c.add(
      [
        post(0.018, 0.46, C.timber),
        soft(0.3, 0.09, 0.022, C.timberPale, 0.05, 0.31, 0.016, { tiltZ: 0.05 }),
        soft(0.24, 0.075, 0.022, C.timber, -0.04, 0.2, 0.016, { tiltZ: -0.06 }),
        part(ballG, C.stoneDark, 0.05, 0.01, 0.02, { sx: 0.06, sy: 0.035, sz: 0.05, shade: 0.2 }),
        part(ballG, C.stone, -0.05, 0.008, 0.03, { sx: 0.045, sy: 0.03, sz: 0.04, shade: 0.2 }),
      ],
      { x: 0.02, z: 0.1, rot: 0.25 },
    )
    return { height: 0.5, flags: [] }
  },

  // The plain default for a new experience.
  settlement(c, stop) {
    c.house({}, { x: -0.12, z: -0.1, rot: 0.3 })
    c.house({ roof: C.slate }, { x: 0.26, z: 0.08, rot: -0.2, s: 0.85 })
    if (stop.incoming) c.add(scaffold(0.36, 0.4, 0.34), { x: -0.12, z: -0.1, rot: 0.3 })
    c.tree(-0.46, 0.2, 0.34)
    return { height: 0.4, flags: [] }
  },
}

const M = new Matrix4()
const Q = new Quaternion()
const UP = new Vector3(0, 1, 0)
const steady = () => 0.5

export function buildLandmark(stop) {
  const solid = []
  const glass = []
  const put = (list, parts, { x = 0, y = 0, z = 0, rot = 0, s = 1 } = {}) => {
    M.compose(new Vector3(x, y, z), Q.setFromAxisAngle(UP, rot), new Vector3(s, s, s))
    for (const g of parts) list.push(g.clone().applyMatrix4(M))
  }
  const c = {
    add: (parts, at) => put(solid, parts, at),
    lit: (parts, at) => put(glass, parts, at),
    house(options, at) {
      const h = house(options)
      put(solid, h.solid, at)
      put(glass, h.glass, at)
    },
    tree(x, z, h) {
      pine({ solid, sway: solid, rand: steady, shadow() {} }, x, z, h, h * 0.27)
    },

  }
  const { height, flags } = (builders[stop.kind] ?? builders.settlement)(c, stop)
  return { solid, glass, height, flags }
}
