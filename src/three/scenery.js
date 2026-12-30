// The homepage board's terrain. The board is the same as it ever was: the same tiles, with the same
// few things standing in the same places. This file is only about how well those things are made.
// On the outer ring they are placed by `place` (see atmosphere.js); on the six destinations they
// follow the motif that used to be printed on the tile (content/terrain.js), carved in relief.
import { Color, ConeGeometry, CylinderGeometry, IcosahedronGeometry, LatheGeometry, SphereGeometry, Vector2 } from 'three'
import { brickStack, looseBrick, part, rng } from './atmosphere'

const lathe = (profile, seg) => new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), seg)
const smooth = (a, b, v) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Push each point of a turned form in or out by `f(angle, height)`, so it stops looking turned.
function carve(profile, seg, f) {
  const g = lathe(profile, seg)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i)
    // The seam's two edges share an angle, so they stay together.
    const a = Math.atan2(pos.getZ(i), pos.getX(i))
    const [k, lift = 0] = f(a, y)
    pos.setXYZ(i, pos.getX(i) * k, y + lift, pos.getZ(i) * k)
  }
  g.computeVertexNormals()
  return g
}

// A placed piece, coloured from its own unmoved shape by `hue(x, y, z)`: facet by facet, or
// blended point to point when `blend` is set.
function painted(geo, hue, x, y, z, { blend = false, ...opts }) {
  const g = part(geo, '#ffffff', x, y, z, { ...opts, shade: 0 })
  const own = (geo.index ? geo.toNonIndexed() : geo).getAttribute('position')
  const col = g.getAttribute('color')
  if (blend) {
    for (let i = 0; i < own.count; i++) {
      const c = hue(own.getX(i), own.getY(i), own.getZ(i))
      col.setXYZ(i, c.r, c.g, c.b)
    }
    return g
  }
  for (let i = 0; i < own.count; i += 3) {
    const mid = (get) => (own[get](i) + own[get](i + 1) + own[get](i + 2)) / 3
    const c = hue(mid('getX'), mid('getY'), mid('getZ'))
    for (let k = 0; k < 3; k++) col.setXYZ(i + k, c.r, c.g, c.b)
  }
  return g
}

const tone = (hex, k) => new Color(hex).multiplyScalar(k)
const blendHex = (a, b, t) => new Color(a).lerp(new Color(b), t)

// ---------- Wood

// A bough skirt: many pointed tips that droop a little below the gaps between them.
const boughs = [0, 1, 2].map((v) =>
  carve([[1, 0], [0.84, 0.13], [0.62, 0.36], [0.4, 0.62], [0.2, 0.86], [0.08, 0.97], [0, 1]], 36, (a, y) => {
    const tip = Math.abs(Math.cos(a * (4.5 + (v % 2)) + v)) - 0.6 + Math.sin(a * 2 + v * 2) * 0.12
    const low = 1 - smooth(0.05, 0.7, y)
    return [1 + tip * 0.34 * low, -tip * 0.16 * low]
  }),
)
const trunkG = lathe([[1, 0], [0.68, 0.12], [0.55, 0.4], [0.5, 1]], 8)
const GREENS = ['#2c7f41', '#338a44', '#419647']

function tree(c, x, z, H, R, rand) {
  const trunkH = H * 0.2
  c.rounded.push(part(trunkG, '#a9774f', x, 0, z, { sx: R * 0.2, sy: trunkH * 1.4, sz: R * 0.2, shade: 0.25 }))
  const tiers = H > 0.36 ? 5 : 4
  const green = GREENS[Math.floor(rand() * 3)]
  const leanX = (rand() - 0.5) * 0.05
  const leanZ = (rand() - 0.5) * 0.05
  const turn = rand() * 6
  for (let k = 0; k < tiers; k++) {
    const u = k / (tiers - 1)
    const y = trunkH * 0.8 + u * H * 0.6
    const r = R * (1 - u * 0.7) * (0.95 + rand() * 0.1)
    // Sunlit at the tips, darker where the tier above shades it; the crown is brightest.
    const inner = blendHex(green, '#1f6337', k === tiers - 1 ? 0 : 0.55)
    const outer = blendHex(green, '#93d169', 0.18 + u * 0.4)
    const hue = (px, py, pz) => inner.clone().lerp(outer, smooth(0.3, 1, Math.hypot(px, pz)) * 0.9 + (k === tiers - 1 ? 0.35 * py : 0))
    c.leaves.push(painted(boughs[k % 3], hue, x + leanX * u, y, z + leanZ * u, { sx: r, sy: H * (0.32 - u * 0.03), sz: r, rotY: turn + k * 1.1, blend: true }))
  }
  c.shadow(x + 0.02, z + 0.02, R * 1.55)
}

// ---------- Grain

const stalkG = new CylinderGeometry(0.7, 1, 1, 4, 1, true)
const earG = lathe([[0, 0], [0.8, 0.14], [1, 0.36], [0.72, 0.7], [0, 1]], 5)
const EARS = ['#ffd95c', '#f9c93f', '#ffe27d']

// One plant: a few stalks from one root, each with a heavy ear that nods outwards.
function wheat(c, x, z, h0, rand) {
  const n = 4
  const turn = rand() * 6
  for (let s = 0; s < n; s++) {
    const t = turn + (s / n) * Math.PI * 2
    const h = h0 * (0.86 + rand() * 0.26)
    const tiltZ = -Math.cos(t) * 0.16
    const tiltX = Math.sin(t) * 0.16
    const px = x + Math.cos(t) * 0.012
    const pz = z + Math.sin(t) * 0.012
    const tx = px + Math.cos(t) * 0.08 * h
    const tz = pz + Math.sin(t) * 0.08 * h
    c.sway.push(part(stalkG, '#e3ad3c', px + Math.cos(t) * 0.04 * h, h / 2, pz + Math.sin(t) * 0.04 * h, { sx: 0.0065, sy: h, sz: 0.0065, tiltZ, tiltX, shade: 0.3 }))
    c.sway.push(part(earG, EARS[s % 3], tx, h - 0.012, tz, { sx: 0.018, sy: 0.075, sz: 0.018, tiltZ: tiltZ * 1.8, tiltX: tiltX * 1.8, shade: 0.16 }))
  }
}

// A furrow of turned earth: a soft, slightly wandering ridge made of overlapping clods.
const clodG = new SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2)
function furrow(c, path, n, h, rand) {
  for (let i = 0; i <= n; i++) {
    const [x, z] = path(i / n)
    const [x2, z2] = path((i + 0.5) / n)
    c.rounded.push(part(clodG, i % 2 ? '#d99a35' : '#dfa33e', x, 0, z, { sx: 0.058, sy: 0.022, sz: 0.036, rotY: -Math.atan2(z2 - z, x2 - x), shade: 0.12 }))
    wheat(c, x, z, h, rand)
  }
}

// ---------- Wool

// Fleece: a ball with soft curls all over it.
const fleeceG = (() => {
  const g = new SphereGeometry(1, 20, 14)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = [pos.getX(i), pos.getY(i), pos.getZ(i)]
    const k = 1 + 0.07 * Math.sin(x * 9 + 1) * Math.sin(y * 9) + 0.07 * Math.sin(z * 9 + 2) * Math.cos(x * 7 + y * 4)
    pos.setXYZ(i, x * k, y * k, z * k)
  }
  g.computeVertexNormals()
  return g
})()
const ballG = new SphereGeometry(1, 12, 8)
const legG = new CylinderGeometry(1, 0.8, 1, 6)

function sheep(c, x, z, ang) {
  const K = 1.34
  const cs = Math.cos(ang)
  const sn = Math.sin(ang)
  const at = (geo, col, f, y, s, sx, sy, sz, more = {}) => {
    const { rotY = 0, ...rest } = more
    c.rounded.push(part(geo, col, x + (cs * f - sn * s) * K, y * K, z + (sn * f + cs * s) * K, { sx: sx * K, sy: sy * K, sz: sz * K, rotY: -ang + rotY, shade: 0.1, ...rest }))
  }
  at(fleeceG, '#fffaf0', 0, 0.062, 0, 0.072, 0.052, 0.054, { shade: 0.2 })
  at(fleeceG, '#fffdf7', 0.052, 0.094, 0, 0.026, 0.02, 0.026) // the tuft on its head
  at(ballG, '#fff6e6', -0.074, 0.066, 0, 0.018, 0.018, 0.016)
  at(ballG, '#5f4c40', 0.078, 0.074, 0, 0.032, 0.026, 0.024, { tiltZ: -0.3 })
  for (const side of [-1, 1]) {
    at(ballG, '#6f594b', 0.062, 0.084, side * 0.028, 0.009, 0.007, 0.018, { rotY: side * 0.3 })
    for (const f of [0.034, -0.036]) at(legG, '#5f4c40', f, 0.015, side * 0.024, 0.0085, 0.034, 0.0085)
  }
  c.shadow(x, z, 0.12)
}

const bladeG = new ConeGeometry(1, 1, 4, 1, true)
function tuft(c, x, z, rand) {
  for (let b = 0; b < 6; b++) {
    const t = rand() * 6
    const h = 0.045 + rand() * 0.035
    c.sway.push(part(bladeG, b % 2 ? '#7cc355' : '#93d468', x + Math.cos(t) * 0.018, h / 2, z + Math.sin(t) * 0.018, { sx: 0.009, sy: h, sz: 0.009, tiltZ: -Math.cos(t) * 0.35, tiltX: Math.sin(t) * 0.35, shade: 0.25 }))
  }
}

// ---------- Ore

// A peak with real ridges: buttresses at the foot that draw together towards a blunt, uneven top.
const PEAK = [[1, 0], [0.83, 0.09], [0.68, 0.22], [0.55, 0.37], [0.42, 0.54], [0.3, 0.7], [0.19, 0.85], [0.09, 0.96], [0, 1]]
const peaks = [1.1, 2.7, 4.3].map((s) =>
  carve(PEAK, 22, (a, y) => {
    const ridge = Math.abs(Math.sin(a * 2.5 + s)) * 0.2 + Math.sin(a * 7 + s * 3 + y * 3) * 0.05 + Math.sin(y * 17 + a * 2) * 0.025
    return [0.86 + ridge * 1.5 * (1 - y * 0.35), Math.sin(a * 3 + s) * 0.045 * (y > 0.05 ? 1 : 0)]
  }),
)
const ROCK = ['#a3b8d4', '#afc2da', '#9aaecb']
const chipG = new IcosahedronGeometry(1, 0)

function mountain(c, x, z, R, H, i, yaw, snow = 0.7) {
  c.solid.push(
    painted(
      peaks[i % 3],
      (px, py, pz) => {
        const a = Math.atan2(pz, px)
        // Snow lies lower in some gullies than others.
        if (py > snow + 0.045 * Math.sin(a * 3 + i) + 0.02 * Math.sin(a * 7)) return tone('#fbfdff', 1)
        const grain = 0.95 + 0.07 * Math.sin(py * 26 + a * 1.5) + 0.04 * Math.sin(a * 11)
        return tone(ROCK[i % 3], (0.84 + 0.24 * py) * grain)
      },
      x,
      0,
      z,
      { sx: R, sy: H, sz: R, rotY: yaw },
    ),
  )
  c.shadow(x + 0.02, z + 0.02, R * 1.3)
}

function chip(c, x, z, r, col, rand) {
  c.solid.push(part(chipG, col, x, r * 0.4, z, { sx: r, sy: r * 0.72, sz: r, rotY: rand() * 3, shade: 0.25 }))
  c.shadow(x, z, r * 1.8)
}

// ---------- Brick

// A clay hill: rounded shoulders, rain-cut gullies, and layers that show where the slope is worn.
const CLAY = [[1, 0], [0.93, 0.1], [0.85, 0.24], [0.79, 0.36], [0.73, 0.42], [0.67, 0.55], [0.59, 0.68], [0.5, 0.75], [0.4, 0.88], [0.26, 0.96], [0.12, 0.995], [0, 1]]
const clays = [1.3, 3.1, 4.6].map((s) =>
  carve(CLAY, 26, (a, y) => {
    const gully = 0.11 * Math.sin(a * 2 + s) + 0.07 * Math.sin(a * 5 + s * 2) + 0.045 * Math.sin(a * 9 + s)
    return [1 + gully * (1 - y * 0.5), y > 0.05 ? 0.04 * Math.sin(a * 2 + s * 2) * (1 - y) : 0]
  }),
)
const LAYERS = ['#d0694a', '#dd7d5a', '#c65f42', '#e28c67', '#d5734f', '#eb9d78']

function clayHill(c, x, z, sx, h, sz, i, yaw) {
  c.solid.push(
    painted(
      clays[i % 3],
      (px, py, pz) => {
        const a = Math.atan2(pz, px)
        const layer = py * 5.6 + 0.35 * Math.sin(a * 2 + i)
        return tone(LAYERS[Math.min(5, Math.max(0, Math.floor(layer)))], 0.97 + 0.04 * Math.sin(a * 7))
      },
      x,
      0,
      z,
      { sx, sy: h, sz, rotY: yaw },
    ),
  )
  c.shadow(x + 0.02, z + 0.02, Math.max(sx, sz) * 1.25)
}

// ---------- Sand

// A dune: a long rise that eases out to nothing at its edge, with one sharper, wind-cut side. It is
// the sand's own colour at the foot and sunnier on top.
const duneG = (() => {
  const g = lathe(Array.from({ length: 11 }, (_, i) => [1 - i / 10, (1 - Math.cos((Math.PI * i) / 10)) / 2]), 32)
  const pos = g.getAttribute('position')
  for (let i = 0; i < pos.count; i++) pos.setZ(i, pos.getZ(i) + pos.getY(i) * (0.5 - 0.35 * pos.getX(i) ** 2))
  g.computeVertexNormals()
  return g
})()
const dune = (c, x, z, sx, h, sz, rotY) => c.rounded.push(painted(duneG, (_x, y) => blendHex('#f3dfab', '#fdf0cb', smooth(0, 0.8, y)), x, 0.001, z, { sx, sy: h, sz, rotY, blend: true }))

// ---------- The tiles

// The outer ring: what always stood here, where it always stood. The order of `place` and `rand`
// calls decides those places, so finer detail draws on a sequence of its own (`fine`).
const outer = {
  forest(c, fine) {
    const sizes = [[0.64, 0.17], [0.53, 0.155], [0.41, 0.13]]
    c.place(3, { r: 0.14, h: 0.5 }).forEach(([x, z], i) => tree(c, x, z, ...sizes[i], fine))
  },
  hills(c, fine) {
    const [first, ...rest] = c.place(3, { r: 0.14, h: 0.24 })
    if (first) clayHill(c, first[0], first[1], 0.2, 0.15, 0.16, Math.floor(fine() * 3), fine() * 6)
    rest.forEach(([x, z], i) => brickStack(c, x, z, 3 - i))
    const [loose] = c.place(1, { r: 0.1, h: 0.06 })
    if (loose) looseBrick(c, loose[0], loose[1], c.rand() * 3)
  },
  pasture(c, fine) {
    c.place(2, { r: 0.1, h: 0.12 }).forEach(([x, z]) => sheep(c, x, z, c.rand() * Math.PI * 2))
    for (const [x, z] of c.place(3, { r: 0.04, h: 0.05 })) tuft(c, x, z, fine)
  },
  wheat(c, fine) {
    const [spot] = c.place(1, { r: 0.27, h: 0.22 })
    const [cx, cz] = spot ?? c.center
    const a = c.rand() * Math.PI
    const [ux, uz] = [Math.cos(a), Math.sin(a)]
    for (const row of [-1.5, -0.5, 0.5, 1.5]) {
      const half = 0.3 - Math.abs(row) * 0.045
      furrow(c, (t) => {
        const along = (t * 2 - 1) * half
        const off = row * 0.115 + Math.sin(t * 3 + 0.4) * 0.018
        return [cx + ux * along - uz * off, cz + uz * along + ux * off]
      }, 7, 0.16, fine)
    }
    c.shadow(cx, cz, 0.42)
  },
  mountains(c, fine) {
    const sizes = [[0.17, 0.26, 0.2, 0.33], [0.125, 0.19, 0.145, 0.23], [0.09, 0.13, 0.105, 0.15]]
    sizes.forEach(([r, h, R, H], i) => {
      const [spot] = c.place(1, { r, h })
      if (spot) mountain(c, spot[0], spot[1], R, H, i, c.rand() * 3)
    })
    for (const [x, z] of c.place(2, { r: 0.035, h: 0.03 })) chip(c, x, z, 0.026 + fine() * 0.014, '#b3bfcd', fine)
  },
}

// The destinations: each printed motif, carved. Positions are the motif's own.
const motifs = {
  forest(c, fine) {
    tree(c, -0.19, 0.24, 0.42, 0.14, fine)
    tree(c, 0.12, 0.08, 0.5, 0.155, fine)
    tree(c, 0.26, 0.34, 0.36, 0.12, fine)
  },
  wheat(c, fine) {
    for (const [z, half] of [[-0.06, 0.48], [0.1, 0.52], [0.26, 0.46]]) {
      furrow(c, (t) => [(t * 2 - 1) * half, z - Math.sin(t * Math.PI * 4) * 0.035], 12, 0.15, fine)
    }
  },
  hills(c) {
    clayHill(c, 0.24, 0.1, 0.33, 0.2, 0.22, 1, 0.5)
    clayHill(c, -0.22, 0.16, 0.36, 0.17, 0.22, 0, 0.1)
  },
  pasture(c, fine) {
    sheep(c, 0.18, 0.02, -0.3)
    sheep(c, -0.26, 0.27, 2.7)
    tuft(c, -0.3, 0, fine)
    tuft(c, 0.36, 0.28, fine)
  },
  mountains(c, fine) {
    mountain(c, -0.23, 0.2, 0.27, 0.34, 1, 0.7, 0.8)
    mountain(c, 0.2, 0.17, 0.32, 0.47, 0, 1.9, 0.64)
    chip(c, -0.04, 0.45, 0.032, '#b3bfcd', fine)
  },
  desert(c) {
    dune(c, 0.28, -0.4, 0.4, 0.05, 0.17, -0.12)
    dune(c, -0.34, 0.18, 0.38, 0.05, 0.18, 0.22)
    dune(c, 0.28, 0.36, 0.4, 0.045, 0.17, -0.1)
  },
}

// The recipe for a tile, for buildDetails.
export function sceneryFor(t) {
  const make = (t.d === 2 ? outer : motifs)[t.terrain]
  return make && ((c) => make(c, rng(t.q * 131 + t.r * 37 + 977)))
}
