// The shared look of the portfolio's 3D world. The main board (world.js) and the career island
// (island.js) are both built from these pieces, so an improvement here reaches both:
//   LIGHT, SEA        daylight and night values
//   createTerrain     tall hex land on a sandy foot
//   createWater       the living sea, with foam that follows whatever land has risen
//   createRoads       wooden planks laid along a line, over any height of ground
//   createLandmarks   buildings, waving flags, lit windows
//   createClouds      low, slow puffs
//   ringFor           the golden outline that marks a hovered or chosen tile
//
// Convention: y = 0 is the surface of the sea. Nothing here animates by itself: a scene sets a
// progress value and calls the matching `apply`, or passes its clock to the ambient functions.
import {
  CanvasTexture,
  CatmullRomCurve3,
  Color,
  CylinderGeometry,
  DoubleSide,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  Object3D,
  PlaneGeometry,
  RepeatWrapping,
  ShaderMaterial,
  ShadowMaterial,
  ShapeGeometry,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  Vector4,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { fills } from '../content/terrain'
import { SQRT3, hash } from '../lib/hex'
import { part } from './atmosphere'
import { hexShape, tileUV } from './geometry'
import { drawTileTop } from './textures'

export const LIGHT = {
  day: { sky: '#fffdf8', ground: '#d8d0bc', hemi: 1.45, key: '#fff6e6', power: 2.0 },
  night: { sky: '#9fc4da', ground: '#2a4553', hemi: 0.82, key: '#9fb8e6', power: 0.9 },
}
// Where the sun stands: fairly low over the viewer's left shoulder, so everything has a lit side.
export const SUN = new Vector3(-8, 15, 7)
export const SHADOW_STRENGTH = 0.68
export const SEA = {
  day: { a: '#a9dcd9', b: '#8ccfce', foam: '#f4fffc' },
  night: { a: '#1d4a56', b: '#143945', foam: '#8fc2cf' },
}
const WINDOW = { day: '#5f7f90', night: '#ffc873' }
const TILE = { r: 0.945, round: 0.15, bevel: 0.03, foot: 0.4 } // foot: how far land reaches below the sea

export const hexXZ = (q, r) => [SQRT3 * (q + r / 2), 1.5 * r]

const tint = new Color()
const blend = (target, a, b, t) => target.set(a).lerp(tint.set(b), t)

// Canvas textures for one renderer, remembered so they can all be let go together.
export function textureMaker(renderer) {
  const list = []
  const tex = (source, { color = true, aniso = 4, repeat = false } = {}) => {
    const t = new CanvasTexture(source)
    if (color) t.colorSpace = SRGBColorSpace
    t.anisotropy = Math.min(aniso, renderer.capabilities.getMaxAnisotropy())
    if (repeat) t.wrapS = t.wrapT = RepeatWrapping
    list.push(t)
    return t
  }
  tex.dispose = () => list.forEach((t) => t.dispose())
  return tex
}

// ---------- Land

// Unexplored land is blank map paper with a dashed outline.
function drawBlank() {
  const c = drawTileTop('desert', 'none')
  const x = c.getContext('2d')
  x.fillStyle = 'rgb(250 247 238 / 0.72)'
  x.fillRect(0, 0, 256, 256)
  x.strokeStyle = 'rgb(140 122 96 / 0.5)'
  x.lineWidth = 3.5
  x.lineCap = 'round'
  x.setLineDash([11, 12])
  x.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 180) * (60 * i - 90)
    x.lineTo(128 + Math.cos(a) * 101, 128 + Math.sin(a) * 101)
  }
  x.closePath()
  x.stroke()
  return c
}

const SIDE = { mountains: '#9ba7b3', hills: '#c9795f', desert: '#e3cfa2', unexplored: '#e6dcc6' }

// `topFor(terrain)` and `sideFor(terrain)` let a board bring its own finish.
export function createTerrain({ tex, topFor, sideFor }) {
  const geos = new Map()
  const tileGeo = (h) => {
    if (!geos.has(h)) {
      const g = new ExtrudeGeometry(hexShape(TILE.r - TILE.bevel, TILE.round), {
        depth: h + TILE.foot - TILE.bevel * 2,
        bevelEnabled: true,
        bevelThickness: TILE.bevel,
        bevelSize: TILE.bevel,
        bevelSegments: 2,
        curveSegments: 4,
        UVGenerator: tileUV(TILE.r),
      })
      g.rotateX(-Math.PI / 2).translate(0, TILE.bevel - TILE.foot, 0)
      geos.set(h, g)
    }
    return geos.get(h)
  }
  const sandGeo = new ExtrudeGeometry(hexShape(1.06, 0.3), { depth: TILE.foot + 0.02, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.05, bevelSegments: 2, curveSegments: 5 })
  sandGeo.rotateX(-Math.PI / 2).translate(0, -TILE.foot, 0)
  const sandMat = new MeshLambertMaterial({ color: '#f6e9c8' })
  const mats = new Map()
  const matsFor = (terrain) => {
    if (!mats.has(terrain)) {
      mats.set(terrain, [
        new MeshLambertMaterial({ map: tex(topFor?.(terrain) ?? (terrain === 'unexplored' ? drawBlank() : drawTileTop(terrain, 'none'))) }),
        new MeshLambertMaterial({ color: sideFor?.(terrain) ?? SIDE[terrain] ?? new Color(fills[terrain][1]).lerp(new Color('#a98258'), 0.42) }),
      ])
    }
    return mats.get(terrain)
  }
  return {
    // One tile: { group, mesh }, standing at its place with its top at height h.
    tile({ q, r, terrain, h }) {
      const [x, z] = hexXZ(q, r)
      const group = new Group()
      group.position.set(x, 0, z)
      const mesh = new Mesh(tileGeo(h), matsFor(terrain))
      mesh.castShadow = mesh.receiveShadow = true
      const sand = new Mesh(sandGeo, sandMat)
      sand.receiveShadow = true
      group.add(mesh, sand)
      return { x, z, group, mesh }
    },
  }
}

// How far under the sea a tile waits, at rise p (0 below, 1 in place).
export const sunkBy = (h, p) => (p - 1) * (h + 0.3)

// The golden outline around a hovered or chosen tile.
export function ringFor() {
  const shape = hexShape(0.9, 0.16)
  shape.holes.push(hexShape(0.82, 0.14))
  const geo = new ShapeGeometry(shape, 5).rotateX(-Math.PI / 2)
  return () => {
    const ring = new Mesh(geo, new MeshBasicMaterial({ color: '#ffd567', transparent: true, opacity: 0, depthWrite: false }))
    ring.position.y = 0.012
    ring.renderOrder = 2
    ring.visible = false
    return ring
  }
}

// ---------- Water

const WATER_VERT = `
varying vec2 vW;
void main() {
  vW = position.xz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`
// A calm sea: slow veins of light, and a soft line of foam that breathes against whatever land has
// risen so far (uLand is a small map of it: bright on land, falling away with distance).
const WATER_FRAG = `
varying vec2 vW;
uniform float uTime;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uFoam;
uniform vec3 uLight;
uniform float uNight;
uniform vec2 uReach;
uniform sampler2D uLand;
uniform vec4 uBounds;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float veins(vec2 p, float t) {
  p.x -= t * 0.07;
  vec2 warp = vec2(noise(p * 0.7 + vec2(t * 0.03, 0.0)), noise(p * 0.7 + vec2(5.2, -t * 0.025)));
  p += (warp - 0.5) * 1.4;
  float n = noise(p * 1.35);
  return smoothstep(0.86, 0.995, 1.0 - abs(n * 2.0 - 1.0));
}
void main() {
  if (abs(vW.x) > uReach.x || abs(vW.y) > uReach.y) discard;
  vec2 uv = (vW - uBounds.xy) / uBounds.zw;
  float land = texture2D(uLand, vec2(uv.x, 1.0 - uv.y)).r;
  vec2 p = vec2(vW.x * 0.5, vW.y * 0.95);
  vec3 col = mix(uA, uB, smoothstep(0.25, 0.8, noise(p * 0.45 + vec2(uTime * 0.012, 4.0))));
  float light = veins(p, uTime) * 0.8 + veins(p * 1.8 + 3.1, uTime * 1.25 + 9.0) * 0.4;
  col = mix(col, uFoam, light * mix(0.2, 0.1, uNight) * (1.0 - smoothstep(0.1, 0.42, land)));
  // Shallows, then two thin foam lines drifting in and out.
  col = mix(col, uFoam, smoothstep(0.12, 0.5, land) * mix(0.3, 0.1, uNight));
  float wob = (noise(vW * 2.2 + uTime * 0.12) - 0.5) * 0.09;
  float edge = land + wob + sin(uTime * 0.55) * 0.018;
  float foam = smoothstep(0.3, 0.335, edge) * (1.0 - smoothstep(0.35, 0.39, edge)) * 0.75;
  foam += smoothstep(0.17, 0.195, edge) * (1.0 - smoothstep(0.2, 0.23, edge)) * 0.3;
  col = mix(col, uFoam, foam * mix(0.8, 0.45, uNight));
  gl_FragColor = vec4(col * uLight, 1.0);
  #include <colorspace_fragment>
}
`

// `land` is a list of { x, z, p }: call `landMoved()` after any p changes.
export function createWater({ tex, land, sea = SEA }) {
  const pad = 2.2
  const xs = land.map((t) => t.x)
  const zs = land.map((t) => t.z)
  const bounds = new Vector4(Math.min(...xs) - pad, Math.min(...zs) - pad, Math.max(...xs) - Math.min(...xs) + pad * 2, Math.max(...zs) - Math.min(...zs) + pad * 2)
  const K = 14
  const map = document.createElement('canvas')
  map.width = Math.round(bounds.z * K)
  map.height = Math.round(bounds.w * K)
  const ctx = map.getContext('2d')
  const landTex = tex(map, { color: false })
  let stale = true
  const drawLand = () => {
    ctx.globalCompositeOperation = 'source-over'
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, map.width, map.height)
    ctx.globalCompositeOperation = 'lighten' // the union of every tile's falloff
    for (const t of land) {
      const a = Math.min(1, Math.max(0, t.p))
      if (a < 0.02) continue
      const x = (t.x - bounds.x) * K
      const y = (t.z - bounds.y) * K
      const g = ctx.createRadialGradient(x, y, 0, x, y, 1.75 * K)
      const v = Math.round(255 * a)
      g.addColorStop(0, `rgb(${v} ${v} ${v})`)
      g.addColorStop(1, 'rgb(0 0 0)')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, map.width, map.height)
    }
    landTex.needsUpdate = true
  }
  const uniforms = {
    uTime: { value: 6 },
    uA: { value: new Color() },
    uB: { value: new Color() },
    uFoam: { value: new Color() },
    uLight: { value: new Color(1, 1, 1) },
    uNight: { value: 0 },
    uReach: { value: new Vector2(1e3, 1e3) },
    uLand: { value: landTex },
    uBounds: { value: bounds },
  }
  const geo = new PlaneGeometry(90, 90).rotateX(-Math.PI / 2)
  const group = new Group()
  group.add(new Mesh(geo, new ShaderMaterial({ uniforms, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG })))
  const shade = new Mesh(geo, new ShadowMaterial({ opacity: 0.14, color: '#123b40', depthWrite: false }))
  shade.position.y = 0.004
  shade.receiveShadow = true
  group.add(shade)
  return {
    group,
    shade,
    uniforms,
    landMoved: () => (stale = true),
    // Call before drawing a frame.
    refresh() {
      if (!stale) return
      stale = false
      drawLand()
    },
    setNight(v) {
      blend(uniforms.uA.value, sea.day.a, sea.night.a, v)
      blend(uniforms.uB.value, sea.day.b, sea.night.b, v)
      blend(uniforms.uFoam.value, sea.day.foam, sea.night.foam, v)
      uniforms.uNight.value = v
    },
  }
}

// ---------- Roads

const PLANK_GAP = 0.105
const WOOD = ['#b98a60', '#c4966b', '#ad7f57'].map((c) => new Color(c))
const WOOD_NEW = ['#e6cda6', '#efd9b6', '#dfc398'].map((c) => new Color(c))
const WOOD_HOT = new Color('#ffdc86')

// `routes`: [{ points: [[x, z], ...], planned, sparse, ...own }]. `groundAt(x, z)` gives the height
// of the land. Each road has p (0 to 1, planks laid) and hot (0 to 1, lit up).
export function createRoads({ routes, groundAt }) {
  const planks = []
  const roads = routes.map((route, i) => {
    const curve = new CatmullRomCurve3(route.points.map(([x, z]) => new Vector3(x, 0, z)), false, 'centripetal')
    const gap = route.sparse ? PLANK_GAP * 2 : PLANK_GAP
    const n = Math.max(3, Math.round(curve.getLength() / gap))
    const road = { ...route, p: 0, hot: 0, start: planks.length, count: 0, line: [] }
    const line = Array.from({ length: n + 1 }, (_, k) => curve.getPointAt(k / n))
    // Never below ground, with a gentle ramp up to higher tiles.
    const heights = line.map((a, k) => {
      let h = 0
      for (let j = Math.max(0, k - 8); j <= Math.min(n, k + 8); j++) h = Math.max(h, groundAt(line[j].x, line[j].z) - Math.abs(j - k) * gap * 0.62)
      return Math.max(h, groundAt(a.x, a.z))
    })
    const seed = route.seed ?? i
    line.forEach((a, k) => {
      const t = curve.getTangentAt(k / n)
      const slope = (heights[Math.min(n, k + 1)] - heights[Math.max(0, k - 1)]) / (gap * 2) || 0
      const jig = hash(seed * 13 + k, k * 7) - 0.5
      planks.push({
        x: a.x,
        y: heights[k] + 0.018,
        z: a.z,
        yaw: Math.atan2(t.x, t.z) + jig * 0.09,
        pitch: -Math.atan(slope),
        wide: 1 + jig * 0.14,
        at: k / (n + 1),
        color: (route.planned ? WOOD_NEW : WOOD)[(k * 7 + seed) % 3],
      })
      road.line.push([a.x, a.z])
    })
    road.count = planks.length - road.start
    return road
  })
  const mesh = new InstancedMesh(new RoundedBoxGeometry(0.25, 0.034, 0.078, 1, 0.012), new MeshLambertMaterial(), planks.length)
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  const dummy = new Object3D()
  dummy.rotation.order = 'YXZ'
  const apply = (road) => {
    const reach = road.p * 1.12
    for (let k = 0; k < road.count; k++) {
      const pl = planks[road.start + k]
      const a = Math.min(1, Math.max(0, (reach - pl.at) / 0.12))
      const s = Math.max(a, 1e-4)
      dummy.position.set(pl.x, pl.y + (1 - a) * 0.16, pl.z)
      dummy.rotation.set(pl.pitch, pl.yaw, 0)
      dummy.scale.set(s * pl.wide, s, s)
      dummy.updateMatrix()
      mesh.setMatrixAt(road.start + k, dummy.matrix)
      mesh.setColorAt(road.start + k, tint.copy(pl.color).lerp(WOOD_HOT, road.hot * 0.85))
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor.needsUpdate = true
  }
  return { mesh, roads, apply, lines: roads.flatMap((r) => r.line) }
}

// ---------- Landmarks: turns a builder's parts (see landmarks.js) into a model.

export function createLandmarks() {
  const solidMat = new MeshLambertMaterial({ vertexColors: true, flatShading: true, side: DoubleSide })
  const windowMat = new MeshBasicMaterial({ color: WINDOW.day })
  const emptyMat = new MeshLambertMaterial({ color: WINDOW.day }) // still being built: nobody home yet
  const flagGeo = new PlaneGeometry(0.2, 0.115, 8, 1).translate(0.1, 0, 0)
  const flagPos = flagGeo.getAttribute('position')
  const flagBase = flagPos.array.slice()
  const flagMats = new Map()
  const poleGeo = new CylinderGeometry(0.0065, 0.008, 1, 6).translate(0, 0.5, 0)
  const poleMat = new MeshLambertMaterial({ color: '#8a6749' })

  return {
    // `built` comes from buildLandmark. Returns a group; `scale` makes it larger than life.
    make(built, { scale = 1, dark = false } = {}) {
      const model = new Group()
      model.scale.setScalar(scale)
      const solid = new Mesh(mergeGeometries(built.solid), solidMat)
      solid.castShadow = solid.receiveShadow = true
      model.add(solid)
      if (built.glass.length) model.add(new Mesh(mergeGeometries(built.glass), dark ? emptyMat : windowMat))
      for (const f of built.flags) {
        const pole = new Mesh(poleGeo, poleMat)
        pole.scale.y = f.h
        pole.position.set(f.x, f.y, f.z)
        pole.castShadow = true
        if (!flagMats.has(f.color)) flagMats.set(f.color, new MeshLambertMaterial({ color: f.color, side: DoubleSide, emissive: f.color, emissiveIntensity: 0.12 }))
        const cloth = new Mesh(flagGeo, flagMats.get(f.color))
        cloth.position.set(f.x, f.y + f.h - 0.06, f.z)
        cloth.rotation.y = 0.25
        cloth.castShadow = true
        model.add(pole, cloth)
      }
      return model
    },
    // Everything that moves by itself, at `clock` seconds.
    ambient(clock) {
      for (let i = 0; i < flagPos.count; i++) {
        const x = flagBase[i * 3]
        const reach = x / 0.2
        flagPos.setZ(i, Math.sin(clock * 3.1 - x * 26) * 0.022 * reach)
        flagPos.setY(i, flagBase[i * 3 + 1] - reach * reach * 0.012 + Math.sin(clock * 2.3 - x * 14) * 0.005 * reach)
      }
      flagPos.needsUpdate = true
    },
    setNight(v) {
      blend(windowMat.color, WINDOW.day, WINDOW.night, v)
      flagMats.forEach((m) => (m.emissiveIntensity = 0.12 + 0.3 * v))
    },
  }
}

// ---------- Clouds: `spots` are [x, y, z, scale].
export function createClouds(spots) {
  const group = new Group()
  const material = new MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: 0.86 })
  const ball = new SphereGeometry(1, 14, 10)
  const geo = mergeGeometries(
    [[0, 0, 0, 0.3], [0.3, -0.04, 0.03, 0.22], [-0.3, -0.05, 0, 0.21], [0.1, 0.1, -0.06, 0.2]].map(([x, y, z, r]) =>
      part(ball, '#ffffff', x, y, z, { sx: r, sy: r * 0.62, sz: r * 0.8, shade: 0.12 }),
    ),
  )
  for (const [x, y, z, s] of spots) {
    const m = new Mesh(geo, material)
    m.position.set(x, y, z)
    m.scale.setScalar(s)
    m.userData = { x, y, k: x * 1.7 }
    group.add(m)
  }
  return {
    group,
    setOpacity: (v) => (material.opacity = 0.86 * v),
    ambient(clock) {
      for (const m of group.children) {
        m.position.x = m.userData.x + Math.sin(clock * 0.16 + m.userData.k) * 0.16
        m.position.y = m.userData.y + Math.sin(clock * 0.27 + m.userData.k * 2) * 0.035
      }
    },
  }
}

// Free everything a scene holds.
export function disposeScene(scene) {
  const mats = new Set()
  const geos = new Set()
  scene.traverse((o) => {
    if (o.geometry) geos.add(o.geometry)
    if (o.material) [].concat(o.material).forEach((m) => mats.add(m))
    if (o.isInstancedMesh) o.dispose()
  })
  geos.forEach((g) => g.dispose())
  mats.forEach((m) => m.dispose())
}
