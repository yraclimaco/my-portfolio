// The whole 3D world: a game box on a dark table that opens onto the board you then play on.
// One scene, one camera, one set of materials from the closed box to the interactive board.
//
// The board shares its way of making land, sea and light with the career island (kit.js). The
// terrain standing on it is made in scenery.js.
//
// Ownership of animated properties (so nothing fights):
//   GSAP     lid, camera rig, environment mix, interior light, tiles, robber, intro overlay opacity
//   journey  the camera's trips between the whole board and one tile (GSAP): `visit`
//   ticker   pointer tilt + hover lift (intro only), dust mote drift (intro only)
//   drift    (atmosphere.js) wind trails and leaves, board only, GSAP-driven and paused behind content
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Plane,
  PlaneGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Raycaster,
  Scene,
  ShadowMaterial,
  SphereGeometry,
  SpotLight,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import gsap from 'gsap'
import { HOME, destinations, islandTiles } from '../content/board'
import { SQRT3, pointInHex } from '../lib/hex'
import { buildDetails, createDrift } from './atmosphere'
import { fontsReady, robberGeometry, wallRing } from './geometry'
import { LIGHT, SHADOW_STRENGTH, SUN, createTerrain, createWater, disposeScene, sunkBy, textureMaker } from './kit'
import { sceneryFor } from './scenery'
import { voyage } from '../lib/voyage'
import { GROUND, drawContactShadow, drawGround, drawLid, drawPaper, drawSoftDot } from './textures'

// World units: one unit is one hex size. The box is roomy, so once the camera is down at the
// board its walls sit outside the frame and the sea around the island fills the view.
const BASE = { w: 24, d: 17, h: 2.8, wall: 0.26 }
const LID = { w: 24.4, d: 17.4, h: 1.5, top: 0.28, wall: 0.2 }
const CORNER = 0.2
const SEA_Y = 1.6 // the sea's surface, inside the box
const LAND_H = 0.2
const TILE_TOP = SEA_Y + LAND_H
const HOVER_LIFT = 0.09
const HOVER_LIGHT = 0.13 // how much a raised tile brightens...
const HOVER_DIM = 0.07 // ...and the rest of the board steps back
// Clear turquoise, deeper away from the shore.
const SEA_COLORS = {
  day: { a: '#93d8d3', b: '#67c1c2', foam: '#f6fffc' },
  night: { a: '#1d4a56', b: '#143945', foam: '#8fc2cf' },
}
const LID_CLOSED_Y = BASE.h + 0.02 - LID.h + LID.top
const FOV = 28
const ROBBER_H = 0.68
const ROBBER_SUNK_Y = SEA_Y - ROBBER_H - 0.06 // fully below the sea while the box is shut

const INTRO_VIEW = { yaw: 0.44, pitch: 0.7 }
const INTRO_VIEW_PORTRAIT = { yaw: 0.34, pitch: 0.84 }
// A clear, comfortably angled overview: labels stay upright and the far row stays readable.
const BOARD_PITCH = 0.98
const BOARD_PITCH_PORTRAIT = 1.06

// Standing inside a tile: lower and closer, until its ground fills the view.
const CLOSE_PITCH = 0.74

// The robber rests low in a destination hex (towards the camera), clear of the label above it.
const REST_DROP = 0.56
const HOME_REST = 0.22
const LABEL_RAISE = 0.42
const LABEL_SPREAD = 1.22

const ENV = {
  intro: { c: '#4b4433', m: '#1f2d2a', e: '#0f1817', sky: '#7f9893', ground: '#2b2a22', hemi: 0.42, key: 0.5, pool: 2.5 },
  board: { c: '#e4f4f1', m: '#cdebe7', e: '#b4dcd8', sky: LIGHT.day.sky, ground: LIGHT.day.ground, hemi: LIGHT.day.hemi, key: LIGHT.day.power, pool: 0 },
}

// Night: the same two environments, re-valued. `night` (0 to 1) blends them; GSAP owns that value.
const ENV_NIGHT = {
  intro: { c: '#2a3a4c', m: '#122030', e: '#070d15', sky: '#86a8cc', ground: '#16212c', hemi: 0.5, key: 0.5, pool: 2.2 },
  board: { c: '#1f4650', m: '#143741', e: '#0b2530', sky: LIGHT.night.sky, ground: LIGHT.night.ground, hemi: LIGHT.night.hemi, key: LIGHT.night.power, pool: 0 },
}
const KEY_COLORS = { day: LIGHT.day.key, night: LIGHT.night.key }
// The key light: high over the closed box, then the same low sun as the career island.
const KEY_INTRO = new Vector3(-9, 26, 11)
const KEY_BOARD = SUN.clone().multiplyScalar(1.6)
const mixHex = new Color()
const mixHex2 = new Color()
const lerpHex = (a, b, t) => `#${mixHex.set(a).lerp(mixHex2.set(b), t).getHexString()}`
const mixEnv = (a, b, t) => {
  const out = {}
  for (const k in a) out[k] = typeof a[k] === 'number' ? a[k] + (b[k] - a[k]) * t : lerpHex(a[k], b[k], t)
  return out
}

// A few small warm lights around the island, in the sea (clear of the labels and the drop targets).
// The first of each pair of columns also carries a real point light.
const LAMP_SPOTS = [
  [-3.4, -4.5, true],
  [3.0, -4.6, false],
  [-5.7, 1.2, false],
  [5.9, -0.8, true],
  [-3.0, 4.6, false],
  [3.6, 4.5, true],
]
const LAMP_DROP = 2.2

const tiles = islandTiles().map((t) => ({ ...t, h: LAND_H }))
const tileXZ = (t) => ({ x: SQRT3 * (t.q + t.r / 2), z: 1.5 * t.r })
const destTile = Object.fromEntries(tiles.filter((t) => t.dest).map((t) => [t.dest, t]))

export function restOf(id) {
  const t = destTile[id]
  if (!t) return { x: 0, z: HOME_REST }
  const p = tileXZ(t)
  return { x: p.x, z: p.z + REST_DROP }
}

// Small seeded random, so the motes sit in the same places on every visit.
function rng(seed) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return s / 2147483647
  }
}

export async function createWorld({
  container,
  bgEl,
  reduced,
  opened,
  robberAt,
  visiting = null, // the destination whose page is open, if the visit starts there
  getLabel,
  getReserve,
  night: startNight = false,
  onFirstFrame,
  onContextLost,
  onBoxClick,
  onTileClick,
  onHot,
  onDrop,
}) {
  await fontsReady()

  const start = container.getBoundingClientRect()
  const portrait = start.width / Math.max(start.height, 1) < 0.8
  const small = Math.min(start.width, start.height) < 600 || window.matchMedia('(pointer: coarse)').matches
  const BOX = portrait ? { ...BASE, w: BASE.d, d: BASE.w } : BASE
  const COVER = portrait ? { ...LID, w: LID.d, d: LID.w } : LID

  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75))
  renderer.outputColorSpace = SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.setClearColor(0x000000, 0)
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(canvas)

  const scene = new Scene()
  scene.fog = new Fog(ENV.board.m, 400, 800)
  const camera = new PerspectiveCamera(FOV, 1, 0.5, 260)
  const tex = textureMaker(renderer)

  // ---------- Lights. On the board, hemisphere + key on upward faces = PI, so prints read true.
  const hemi = new HemisphereLight(ENV.intro.sky, ENV.intro.ground, ENV.intro.hemi)
  scene.add(hemi)
  const key = new DirectionalLight(0xfff6e6, ENV.intro.key) // soft daylight, a touch warm
  key.position.copy(KEY_INTRO)
  key.castShadow = true
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048)
  Object.assign(key.shadow.camera, { near: 4, far: 70 })
  // Wide enough for the whole box, or drawn in around the island for crisper shadows.
  const shadowReach = (n) => {
    Object.assign(key.shadow.camera, { left: -n, right: n, top: n, bottom: -n })
    key.shadow.camera.updateProjectionMatrix()
  }
  shadowReach(opened ? 7 : 18)
  key.shadow.bias = -0.0004
  key.shadow.radius = 4 // softer, more diffuse shadow edges where the renderer supports it
  key.shadow.normalBias = 0.03
  scene.add(key)
  // The warm pool the box sits in.
  const pool = new SpotLight(0xffd8a3, ENV.intro.pool, 0, 0.5, 0.95, 0)
  pool.position.set(2, 30, 8)
  pool.target.position.set(0, 0, 0)
  scene.add(pool, pool.target)
  // Lamplight from inside the box, glimpsed as the lid comes off.
  const glow = new PointLight(0xffc98a, 0, 16, 2)
  glow.position.set(0, SEA_Y + 1.05, 0) // under the lid, so it only shows once the lid lifts
  scene.add(glow)

  const tilt = new Group() // pointer tilt (ticker)
  scene.add(tilt)
  // Everything on the table rides in this group, so the box can drop into place on arrival.
  // GSAP owns it; it rests at the origin whenever the board is in play.
  const slide = new Group()
  tilt.add(slide)
  let slideTl = null
  const settleSlide = () => {
    slideTl?.progress(1)
    slideTl = null
    slide.position.set(0, 0, 0)
    slide.rotation.set(0, 0, 0)
    groundShadows(0)
  }
  // While the box is in the air its shadows stay on the table: smaller and fainter the higher it is.
  // (Called from the arrival timeline's onUpdate, so GSAP stays the only owner.)
  let groundShadows = () => {}

  // ---------- Table shadows
  const contact = new Mesh(
    new PlaneGeometry(BOX.w / 0.62, BOX.d / 0.62),
    new MeshBasicMaterial({ map: tex(drawContactShadow()), transparent: true, opacity: 0.5, depthWrite: false }),
  )
  contact.rotation.x = -Math.PI / 2
  contact.position.y = 0.005
  contact.renderOrder = -1
  slide.add(contact)
  const tableShadow = new Mesh(new PlaneGeometry(90, 90), new ShadowMaterial({ opacity: 0.16, color: new Color('#120d08'), depthWrite: false }))
  tableShadow.rotation.x = -Math.PI / 2
  tableShadow.receiveShadow = true
  slide.add(tableShadow)

  groundShadows = (height) => {
    const t = Math.min(1, Math.max(0, height / 16))
    contact.position.y = 0.005 - height
    tableShadow.position.y = -height
    contact.scale.setScalar(1 + t * 0.35)
    contact.material.opacity = (0.5 - 0.2 * env.value) * (1 - t * 0.85)
    // The lamp's cast shadow would land far to one side of a box high in the air; it only firms
    // up in the last moments of the fall, so the soft shadow beneath reads as the landing spot.
    tableShadow.material.opacity = 0.16 * Math.max(0, 1 - t * 3)
  }

  // ---------- Base
  const kraft = new MeshStandardMaterial({ map: tex(drawPaper('#efe3cb'), { repeat: true }), roughness: 0.92, metalness: 0 })
  kraft.map.repeat.set(3, 3)
  const kraftInside = new MeshStandardMaterial({ map: tex(drawPaper('#e6d7ba'), { repeat: true }), roughness: 0.95, metalness: 0 })
  const base = new Group()
  const baseWalls = new Mesh(wallRing(BOX.w, BOX.d, BOX.wall, BOX.h, CORNER), [kraftInside, kraft])
  baseWalls.castShadow = baseWalls.receiveShadow = true
  base.add(baseWalls)
  const baseFloor = new Mesh(new RoundedBoxGeometry(BOX.w - 0.02, 0.2, BOX.d - 0.02, 2, 0.08), kraft)
  baseFloor.position.y = 0.1
  base.add(baseFloor)
  slide.add(base)

  // ---------- The board, built from the shared kit in a group whose floor is the surface of the sea.
  const isle = new Group()
  isle.position.y = SEA_Y
  slide.add(isle)
  const insW = BOX.w - BOX.wall * 2 - 0.04
  const insD = BOX.d - BOX.wall * 2 - 0.04
  const stackH = SEA_Y - 0.23
  const insertEdge = new Mesh(new RoundedBoxGeometry(insW, stackH, insD, 1, 0.02), kraftInside)
  insertEdge.position.y = 0.2 + stackH / 2
  slide.add(insertEdge)

  const terrain = createTerrain({ tex, topFor: (t) => drawGround(t, small ? 256 : 512), sideFor: (t) => GROUND[t].side })
  // Each tile's group rises out of the sea (p, 0 to 1); its mesh, which carries everything standing
  // on it, lifts a little on hover.
  const land = tiles.map((t) => {
    const made = terrain.tile(t)
    made.mesh.userData = { tile: t }
    isle.add(made.group)
    return { ...t, ...made, p: opened ? 1 : 0 }
  })
  const water = createWater({ tex, land, sea: SEA_COLORS })
  isle.add(water.group)
  const applyRise = (t) => {
    t.group.position.y = sunkBy(t.h, t.p)
    water.landMoved()
  }
  land.forEach(applyRise)
  const destMeshes = Object.fromEntries(land.filter((t) => t.dest).map((t) => [t.dest, t.mesh]))

  // In the box the sea ends at the walls. As the camera comes down the walls sink away and the
  // water runs on past the edge of the view (spread, 0 to 1).
  const sea = {
    value: 0,
    spread(v) {
      if (v === undefined) return sea.value
      sea.value = v
      const x = insW / 2 + (45 - insW / 2) * v
      const z = insD / 2 + (45 - insD / 2) * v
      water.uniforms.uReach.value.set(x, z)
      water.shade.scale.set(x / 45, 1, z / 45)
      base.position.y = -1.7 * v
      return v
    },
  }
  sea.spread(opened ? 1 : 0)

  // The terrain itself: a small sculpted scene on every tile, growing in as the island rises.
  const softDot = tex(drawSoftDot(64, 0.15), { color: false })
  const startScale = opened ? 1 : 0.001
  const details = buildDetails({ tiles, tileMeshes: land.map((t) => t.mesh), localTop: LAND_H, startScale, shadowMap: softDot, recipeFor: sceneryFor })

  // Destinations carry their own copy of their materials, so one tile can catch more light.
  const lit = {}
  for (const t of land) {
    if (!t.dest) continue
    t.mesh.material = t.mesh.material.map((m) => {
      const own = m.clone()
      own.emissive.set(m.map ? '#ffffff' : m.color)
      own.emissiveMap = m.map
      own.emissiveIntensity = 0
      return own
    })
    lit[t.dest] = {
      mats: t.mesh.material,
      get v() {
        return this.mats[0].emissiveIntensity
      },
      set v(x) {
        for (const m of this.mats) m.emissiveIntensity = x
      },
    }
  }

  // The sea moves on the drift's slow clock.
  const ambient = (clock) => (water.uniforms.uTime.value = clock)

  // ---------- Robber: root (board position) > lift (pickup, tilt and wobble, pivoting on its base).
  const robberRoot = new Group()
  const lift = new Group()
  const robber = new Mesh(robberGeometry(ROBBER_H), new MeshStandardMaterial({ color: '#a9adb0', roughness: 0.66, metalness: 0 }))
  robber.castShadow = true
  lift.add(robber)
  const blob = new Mesh(
    new PlaneGeometry(0.62, 0.62),
    new MeshBasicMaterial({ map: softDot, color: '#2b1c10', transparent: true, opacity: 0.38, depthWrite: false }),
  )
  blob.rotation.x = -Math.PI / 2
  blob.position.y = 0.004
  robberRoot.add(blob, lift)
  const rest0 = restOf(robberAt)
  robberRoot.position.set(rest0.x, opened ? TILE_TOP : ROBBER_SUNK_Y, rest0.z)
  slide.add(robberRoot)

  // ---------- Lid
  const sage = new MeshStandardMaterial({ color: '#4f6f52', roughness: 0.82, metalness: 0 })
  const lidInside = new MeshStandardMaterial({ color: '#e9dcc2', roughness: 0.95, metalness: 0 })
  const lidArt = tex(drawLid(portrait ? Math.round((2048 * COVER.w) / COVER.d) : 2048, portrait ? 2048 : Math.round((2048 * COVER.d) / COVER.w)), {
    aniso: 16,
  })
  const print = new MeshStandardMaterial({ map: lidArt, roughness: 0.78, metalness: 0 })
  const hover = new Group() // hover lift (ticker)
  const lid = new Group() // opening (GSAP)
  lid.position.y = LID_CLOSED_Y
  const lidWalls = new Mesh(wallRing(COVER.w, COVER.d, LID.wall, LID.h - LID.top + 0.02, CORNER + 0.02), [lidInside, sage])
  const lidTop = new Mesh(new RoundedBoxGeometry(COVER.w, LID.top, COVER.d, 4, 0.1), [sage, sage, print, lidInside, sage, sage])
  lidTop.position.y = LID.h - LID.top / 2
  for (const m of [lidWalls, lidTop]) {
    m.castShadow = m.receiveShadow = true
    lid.add(m)
  }
  hover.add(lid)
  slide.add(hover)
  if (opened) lid.visible = false

  // ---------- Dust motes: very few, very slow, kept low around the box and away from the title.
  const MOTES = reduced ? 0 : small ? 12 : 26
  const rand = rng(11)
  const moteBase = new Float32Array(MOTES * 3)
  const motePhase = new Float32Array(MOTES)
  for (let i = 0; i < MOTES; i++) {
    const a = rand() * Math.PI * 2
    const r = 0.45 + rand() * 0.55
    moteBase[i * 3] = Math.cos(a) * r * BOX.w * 0.85
    moteBase[i * 3 + 1] = 0.6 + rand() * 3.6
    // Far-side motes would drift up behind the title on screen, so keep them close.
    const z = Math.sin(a) * r * BOX.d * 0.85
    moteBase[i * 3 + 2] = z < 0 ? z * 0.35 : z
    motePhase[i] = rand() * Math.PI * 2
  }
  const moteGeo = new BufferGeometry()
  moteGeo.setAttribute('position', new BufferAttribute(moteBase.slice(), 3))
  const motes = new Points(
    moteGeo,
    new PointsMaterial({
      map: tex(drawSoftDot(32, 0.3), { color: false }),
      color: '#ffe1b0',
      size: small ? 0.2 : 0.16,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
      blending: AdditiveBlending,
      fog: false,
    }),
  )
  motes.visible = !opened && MOTES > 0
  scene.add(motes)

  // ---------- Drift: a few wind trails and leaves over the board (never under reduced motion).
  const drift = reduced ? null : createDrift({ parent: slide, makeTexture: tex, small, baseY: TILE_TOP, swayers: details.map((h) => h.pivot), onFlow: ambient })

  // ---------- Environment mix: 0 = quiet intro table, 1 = calm board. One setter, one owner (GSAP).
  const cA = new Color()
  const cB = new Color()
  const css = (a, b, t) => `#${cA.set(a).lerp(cB.set(b), t).getHexString()}`
  let fogNear = 60
  let fogFar = 140
  const env = { value: 0 }
  const dim = { value: 0 } // the board stepping back behind a raised tile
  const night = { value: startNight ? 1 : 0 } // 0 day, 1 night (GSAP owns it)
  const applyEnv = (t) => {
    env.value = t
    const I = mixEnv(ENV.intro, ENV_NIGHT.intro, night.value)
    const B = mixEnv(ENV.board, ENV_NIGHT.board, night.value)
    key.color.set(lerpHex(KEY_COLORS.day, KEY_COLORS.night, night.value))
    scene.fog.color.set(B.m)
    const back = 1 - dim.value * t
    hemi.intensity = (I.hemi + (B.hemi - I.hemi) * t) * back
    hemi.color.set(I.sky).lerp(cB.set(B.sky), t)
    hemi.groundColor.set(I.ground).lerp(cB.set(B.ground), t)
    key.intensity = (I.key + (B.key - I.key) * t) * back
    key.position.lerpVectors(KEY_INTRO, KEY_BOARD, t)
    key.shadow.intensity = 1 - (1 - SHADOW_STRENGTH) * t // gentler shadows once the board is in daylight
    pool.intensity = I.pool + (B.pool - I.pool) * t
    scene.fog.near = 400 + (fogNear - 400) * t
    scene.fog.far = 800 + (fogFar - 800) * t
    motes.material.opacity = 0.5 * Math.max(0, 1 - t * 1.8)
    contact.material.opacity = 0.5 - 0.2 * t
    // The sea is lit by hand: lamplight in the box, daylight on the board.
    water.uniforms.uLight.value.setRGB(0.34 + 0.66 * t, 0.32 + 0.68 * t, 0.28 + 0.72 * t)
  }
  // The table's darkness lifts a little later than the lights, once the board fills most of
  // the frame, so the passage reads as warm lamplight then daylight rather than a grey fade.
  const bg = { value: 0 }
  const applyBg = (t) => {
    bg.value = t
    if (!bgEl) return
    const I = mixEnv(ENV.intro, ENV_NIGHT.intro, night.value)
    const B = mixEnv(ENV.board, ENV_NIGHT.board, night.value)
    bgEl.style.setProperty('--bg-c', css(I.c, B.c, t))
    bgEl.style.setProperty('--bg-m', css(I.m, B.m, t))
    bgEl.style.setProperty('--bg-e', css(I.e, B.e, t))
  }
  const envProxy = {
    mix: (v) => (v === undefined ? env.value : applyEnv(v)),
    bg: (v) => (v === undefined ? bg.value : applyBg(v)),
  }

  // ---------- Night: a few warm lights around the island. Each has a glowing orb; some also carry a
  // real point light (a small, fixed number, so the lighting setup never changes when toggling).
  // They exist only while the board is showing, and descend into place from just above.
  const lampGroup = new Group()
  lampGroup.visible = false
  slide.add(lampGroup)
  const orbGeo = new SphereGeometry(0.07, 12, 9)
  const lamps = LAMP_SPOTS.slice(0, small ? 4 : 6).map(([x, z, real]) => {
    const g = new Group()
    const baseY = TILE_TOP + 0.55
    g.position.set(x, baseY + LAMP_DROP, z)
    g.add(new Mesh(orbGeo, new MeshBasicMaterial({ color: '#ffd28a', fog: false })))
    const glow = new Sprite(
      new SpriteMaterial({ map: softDot, color: '#ff9a3c', transparent: true, opacity: 0, blending: AdditiveBlending, depthWrite: false, fog: false }),
    )
    glow.scale.setScalar(0.78)
    g.add(glow)
    let light = null
    if (real) {
      light = new PointLight(0xffb866, 0, 8, 2)
      g.add(light)
    }
    lampGroup.add(g)
    return { g, glow, light, baseY, p: 0 }
  })
  const applyLamp = (l) => {
    l.g.position.y = l.baseY + LAMP_DROP * (1 - l.p)
    l.glow.material.opacity = 0.5 * l.p
    if (l.light) l.light.intensity = 2.4 * l.p
    l.g.visible = l.p > 0.003
    dirty = true
  }
  const syncLamps = () => (lampGroup.visible = phase === 'board' && lamps.some((l) => l.p > 0.003))
  // Lights come down (or lift away) one after another, overlapping, about 0.8s in all.
  const lampsTo = (on, { animate, delay = 0 }) => {
    lamps.forEach((l, i) => {
      gsap.killTweensOf(l)
      if (!animate || reduced) {
        l.p = on ? 1 : 0
        applyLamp(l)
      } else {
        gsap.to(l, { p: on ? 1 : 0, duration: on ? 0.55 : 0.4, delay: delay + i * 0.05, ease: on ? 'power2.out' : 'power2.in', onUpdate: () => (applyLamp(l), syncLamps()), onComplete: syncLamps })
      }
    })
    syncLamps()
  }
  const robberMat = robber.material
  robberMat.emissive.set('#8fa4bd')
  const applyNight = () => {
    // Environment (lights, fog, page background) follows the blend; so do the robber's gentle
    // self-light (to stay easy to find) and the water's tone.
    applyEnv(env.value)
    applyBg(bg.value)
    robberMat.emissiveIntensity = 0.32 * night.value
    water.setNight(night.value)
    dirty = true
  }
  let nightTl = null
  const setNight = (on, { animate = true } = {}) => {
    const target = on ? 1 : 0
    nightTl?.kill()
    nightTl = null
    if (!animate || reduced) {
      night.value = target
      applyNight()
      lampsTo(on && phase === 'board', { animate: false })
      keepDrawing(0.2)
      return
    }
    // One short timeline: the light dims and the colours shift, while the small lights descend
    // (or lift away) a beat behind. A new toggle replaces whatever is still running.
    nightTl = gsap.timeline()
    nightTl.to(night, { value: target, duration: 0.8, ease: 'power1.inOut', onUpdate: applyNight }, 0)
    if (phase === 'board') lampsTo(on, { animate: true, delay: on ? 0.2 : 0 })
    keepDrawing(1.4)
  }

  // ---------- Camera rig: yaw / pitch / distance around a target. GSAP tweens it.
  const introView = portrait ? INTRO_VIEW_PORTRAIT : INTRO_VIEW
  const rig = { ...introView, dist: 60, tx: 0, ty: 1.2, tz: 0 }
  const applyRig = () => {
    const cp = Math.cos(rig.pitch)
    camera.position.set(rig.tx + rig.dist * Math.sin(rig.yaw) * cp, rig.ty + rig.dist * Math.sin(rig.pitch), rig.tz + rig.dist * Math.cos(rig.yaw) * cp)
    camera.rotation.set(-rig.pitch, rig.yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
  }
  const zoom = { log: (v) => (v === undefined ? Math.log(rig.dist) : (rig.dist = Math.exp(v))) }

  let W = 1
  let H = 1
  const v = new Vector3()
  const right = new Vector3()
  const up = new Vector3()
  const toScreen = (p) => {
    v.copy(p).project(camera)
    return { x: ((v.x + 1) / 2) * W, y: ((1 - v.y) / 2) * H }
  }

  // Place the camera (for a given yaw/pitch) so `points` fit inside the pixel rectangle `rect`.
  const fit = (target, points, rect) => {
    const saved = { ...rig }
    // Always solved from the same start, never from where the camera happens to be, so the same
    // window gives the same framing however the visitor got there.
    Object.assign(rig, { dist: 30, tx: 0, tz: 0 }, target)
    for (let i = 0; i < 40; i++) {
      applyRig()
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const p of points) {
        const s = toScreen(p)
        x0 = Math.min(x0, s.x)
        x1 = Math.max(x1, s.x)
        y0 = Math.min(y0, s.y)
        y1 = Math.max(y1, s.y)
      }
      const scale = Math.max((x1 - x0) / rect.w, (y1 - y0) / rect.h)
      rig.dist *= scale
      const dx = rect.x + rect.w / 2 - (x0 + x1) / 2
      const dy = rect.y + rect.h / 2 - (y0 + y1) / 2
      const wpp = (2 * rig.dist * Math.tan((FOV * Math.PI) / 360)) / H
      right.setFromMatrixColumn(camera.matrixWorld, 0)
      up.setFromMatrixColumn(camera.matrixWorld, 1)
      rig.tx -= (right.x * dx - up.x * dy) * wpp
      rig.ty -= (right.y * dx - up.y * dy) * wpp
      rig.tz -= (right.z * dx - up.z * dy) * wpp
      if (Math.abs(scale - 1) < 1e-4 && Math.abs(dx) + Math.abs(dy) < 0.05) break
    }
    const out = { yaw: rig.yaw, pitch: rig.pitch, dist: rig.dist, tx: rig.tx, ty: rig.ty, tz: rig.tz }
    Object.assign(rig, saved)
    return out
  }

  const boxCorners = []
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, LID_CLOSED_Y + LID.h]) boxCorners.push(new Vector3((sx * COVER.w) / 2, y, (sz * COVER.d) / 2))
  // Framing hulls: the whole island, or (on phones) the destinations ring with a generous margin,
  // letting the outer ring run off the sides so the destinations stay large.
  const hull = (maxRing, radius) => {
    const pts = []
    for (const t of tiles) {
      if (t.d > maxRing) continue
      const p = tileXZ(t)
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 180) * (60 * i - 90)
        pts.push(new Vector3(p.x + Math.cos(a) * radius, TILE_TOP, p.z + Math.sin(a) * radius))
      }
    }
    return pts
  }
  const islandHull = hull(2, 1.02)
  const innerHull = hull(1, 1.8)

  const introPose = () => {
    const { top, bottom } = getReserve?.() ?? { top: H * 0.2, bottom: H * 0.2 }
    const padX = Math.max(W * 0.06, 16)
    const rect = { x: padX, y: top, w: W - padX * 2, h: Math.max(H - top - bottom, H * 0.3) }
    const maxW = Math.min(rect.w, 780)
    rect.x += (rect.w - maxW) / 2
    rect.w = maxW
    return fit({ ...introView, ty: 1.2 }, boxCorners, rect)
  }

  const boardPose = () => {
    const headerH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 60
    const narrow = W < 600
    const top = headerH + (narrow ? 4 : 16)
    const bottom = narrow ? 16 : 28
    const padX = narrow ? 0 : Math.max(W * 0.05, 24)
    const rect = { x: padX, y: top, w: W - padX * 2, h: H - top - bottom }
    const pose = fit({ yaw: 0, pitch: portrait ? BOARD_PITCH_PORTRAIT : BOARD_PITCH, ty: TILE_TOP }, narrow ? innerHull : islandHull, rect)
    // Distance haze only begins well beyond the island, so the sea stays clean.
    fogNear = pose.dist * 2.2
    fogFar = pose.dist * 5
    return pose
  }

  // Inside one tile: its ground fills the frame, whatever the screen's shape.
  const closePose = (id) => {
    const { yaw } = boardPose() // (and the haze that goes with it)
    const p = tileXZ(destTile[id])
    const across = 2 * Math.tan((FOV * Math.PI) / 360) * (W / H)
    return { yaw, pitch: CLOSE_PITCH, dist: Math.max(2.9, 1.5 / across), tx: p.x, ty: TILE_TOP + 0.08, tz: p.z + 0.08 }
  }
  let at = reduced || !destTile[visiting] ? null : visiting // which tile the camera is in, if any
  const pose = () => (at ? closePose(at) : boardPose())

  const placePool = () => {
    if (!bgEl) return
    const s = toScreen(v.set(0, 1.2, 0))
    bgEl.style.setProperty('--pool-x', `${Math.round(s.x)}px`)
    bgEl.style.setProperty('--pool-y', `${Math.round(s.y)}px`)
  }

  // ---------- Labels: crisp HTML anchored to the 3D destinations.
  const anchor = new Vector3()
  // How visible the labels are: the visited destination's own, and all the others.
  const show = { own: 1, rest: 1 }
  let owner = null
  const clear = (el, o) => el && (el.style.opacity = o > 0.995 ? '' : o.toFixed(3))
  const updateLabels = () => {
    clear(getLabel?.('hint'), show.rest)
    for (const d of destinations) {
      const el = getLabel?.(d.id)
      if (!el) continue
      const p = tileXZ(destTile[d.id])
      // Top and bottom row labels lean a little outward, so neighbouring labels never touch.
      const x = Math.abs(p.z) > 1 ? p.x * LABEL_SPREAD : p.x
      const s = toScreen(anchor.set(x, TILE_TOP + destMeshes[d.id].position.y, p.z - LABEL_RAISE))
      el.style.transform = `translate3d(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px, 0)`
      clear(el, d.id === owner ? show.own : show.rest)
    }
  }

  // ---------- Phases and the render loop
  let phase = opened ? 'board' : 'intro'
  let active = null // the opening timeline
  let paused = false
  let dirty = true
  let busyUntil = 0 // keep drawing while board tweens run
  let firstFrame = false
  const keepDrawing = (seconds) => (busyUntil = Math.max(busyUntil, performance.now() + seconds * 1000 + 60))

  const tiltTarget = { x: 0, y: 0 }
  let hoverTarget = 0
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches
  const moteAttr = moteGeo.getAttribute('position')
  let lastDecor = 0
  const decorGap = small ? 1000 / 24 : 1000 / 36

  const render = () => {
    water.refresh()
    renderer.render(scene, camera)
    updateLabels()
    if (!firstFrame) {
      firstFrame = true
      onFirstFrame?.()
    }
  }

  const tick = (time) => {
    // Behind the content only finishing moves are drawn (e.g. the robber travelling to the
    // chosen destination); everything else waits.
    if (paused && performance.now() >= busyUntil) return
    const now = performance.now()
    let draw = dirty || active !== null || now < busyUntil
    // Wind and leaves redraw at a relaxed rate; the shadow map is reused for those frames.
    let decorOnly = false
    if (drift?.running && phase === 'board' && drift.consumeDirty() && now - lastDecor >= decorGap) {
      lastDecor = now
      decorOnly = !draw
      draw = true
    }
    if (phase !== 'board') {
      const ease = phase === 'intro' ? 0.09 : 0.22
      const dyaw = tiltTarget.x * 0.07 - tilt.rotation.y
      const dpitch = tiltTarget.y * 0.035 - tilt.rotation.x
      const dhover = hoverTarget * 0.14 - hover.position.y
      if (Math.abs(dyaw) > 1e-4 || Math.abs(dpitch) > 1e-4 || Math.abs(dhover) > 1e-4) {
        tilt.rotation.y += dyaw * ease
        tilt.rotation.x += dpitch * ease
        hover.position.y += dhover * 0.16
        draw = true
      }
      if (motes.visible && !reduced) {
        for (let i = 0; i < MOTES; i++) {
          const ph = motePhase[i]
          moteAttr.array[i * 3] = moteBase[i * 3] + Math.sin(time * 0.11 + ph) * 0.5
          moteAttr.array[i * 3 + 1] = moteBase[i * 3 + 1] + Math.sin(time * 0.17 + ph * 1.7) * 0.35
          moteAttr.array[i * 3 + 2] = moteBase[i * 3 + 2] + Math.cos(time * 0.09 + ph) * 0.5
        }
        moteAttr.needsUpdate = true
        draw = true
      }
    }
    if (!draw) return
    dirty = false
    if (active) applyRig()
    renderer.shadowMap.autoUpdate = !decorOnly
    render()
    renderer.shadowMap.autoUpdate = true
  }

  const resize = () => {
    const r = container.getBoundingClientRect()
    W = Math.max(1, Math.round(r.width))
    H = Math.max(1, Math.round(r.height))
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
    if (!active) {
      endJourney()
      Object.assign(rig, phase === 'board' ? pose() : introPose())
      applyRig()
      if (phase === 'board') {
        applyEnv(1)
        applyBg(1)
      }
      else placePool()
    }
    dirty = true
    if (reduced || paused) {
      const was = paused
      paused = false
      tick(gsap.ticker.time)
      paused = was
    }
  }

  // ---------- Journeys: between the whole board and the inside of one tile.
  let journey = null
  let hot = null
  // Everything a journey touches, put where it belongs once the camera is at rest.
  const endJourney = () => {
    journey?.kill()
    journey = null
    gsap.killTweensOf([show, dim, ...Object.values(lit), ...Object.values(destMeshes).map((m) => m.position)])
    for (const [id, m] of Object.entries(destMeshes)) {
      const held = id === hot // already under the pointer again
      m.position.y = held ? HOVER_LIFT : 0
      lit[id].v = held ? HOVER_LIGHT : 0
    }
    show.own = show.rest = at ? 0 : 1
    owner = at
    dim.value = hot ? HOVER_DIM : 0
    if (env.value) applyEnv(env.value)
    if (paused) drift?.pause()
    dirty = true
  }
  // One straight flight: distance changes evenly to the eye, and the target slides across in step
  // with it, so the tile being visited moves in a clean line towards (or away from) the centre.
  const fly = (tl, to, duration, ease) => {
    const from = { ...rig }
    const zoomed = Math.abs(from.dist - to.dist) > 0.5
    const s = { p: 0 }
    let last = 0
    let spent = 0
    let frames = 0
    tl.to(s, {
      p: 1,
      duration,
      ease,
      onUpdate: () => {
        rig.dist = Math.exp(Math.log(from.dist) + (Math.log(to.dist) - Math.log(from.dist)) * s.p)
        const u = zoomed ? (from.dist - rig.dist) / (from.dist - to.dist) : s.p
        for (const k of ['tx', 'ty', 'tz', 'yaw']) rig[k] = from[k] + (to[k] - from[k]) * u
        rig.pitch = from.pitch + (to.pitch - from.pitch) * s.p
        applyRig()
        const now = performance.now()
        if (last) {
          spent += now - last
          frames++
        }
        last = now
      },
      onComplete: () => frames > 4 && voyage.report(spent / frames),
    }, 0)
  }
  // Go to a destination's tile, or (null) back to the whole board. May be called at any moment,
  // including halfway through another journey: it always continues from where the camera is.
  const visit = (id, { animate = true } = {}) => {
    const to = reduced || !destTile[id] ? null : id
    if (to === at) return
    const from = at
    at = to
    if (phase !== 'board') return
    hot = null
    setLabelState('data-hot', [])
    if (!animate || reduced) {
      endJourney()
      Object.assign(rig, pose())
      applyRig()
      keepDrawing(0.05)
      return
    }
    journey?.kill()
    const { dive, rise } = voyage.pace
    const T = to && from ? 0.45 : to ? dive : rise
    const tl = (journey = gsap.timeline({ onComplete: endJourney }))
    const soft = { ease: 'power2.out', overwrite: 'auto' }
    const relight = { ...soft, onUpdate: () => applyEnv(env.value) }
    fly(tl, pose(), T, to && from ? 'power2.inOut' : to ? 'power2.inOut' : 'power3.inOut')
    if (to) {
      // Pressed, like a piece under a fingertip, and released as the camera sets off.
      owner = to
      const m = destMeshes[to].position
      gsap.to(m, { keyframes: [{ y: -0.02, duration: 0.11, ease: 'power2.out' }, { y: 0.03, duration: 0.3, ease: 'power2.out' }], overwrite: 'auto' })
      gsap.to(lit[to], { v: HOVER_LIGHT * 0.8, duration: 0.11, ...soft })
      gsap.to(dim, { value: 0, duration: T * 0.6, ...relight })
      gsap.to(show, { rest: 0, duration: T * 0.3, ...soft })
      gsap.to(show, { own: 0, duration: T * 0.3, delay: T * 0.32, ease: 'power1.in' })
      for (const [other, mesh] of Object.entries(destMeshes)) {
        if (other === to) continue
        gsap.to(mesh.position, { y: 0, duration: 0.2, ...soft })
        gsap.to(lit[other], { v: 0, duration: 0.2, ...soft })
      }
    } else {
      // Back out: the tile just left stays raised until the board is whole again, then settles.
      owner = from
      gsap.killTweensOf(show)
      gsap.to(show, { own: 1, duration: T * 0.35, delay: T * 0.45, ease: 'power1.out' })
      gsap.to(show, { rest: 1, duration: T * 0.35, delay: T * 0.65, ease: 'power1.out' })
      tl.to(destMeshes[from].position, { y: HOVER_LIFT, duration: T * 0.6, ease: 'power2.out' }, 0)
        .to(lit[from], { v: HOVER_LIGHT, duration: T * 0.6, ease: 'power2.out' }, 0)
        .to(destMeshes[from].position, { y: 0, duration: 0.42, ease: 'power2.inOut' }, T + 0.1)
        .to(lit[from], { v: 0, duration: 0.42, ease: 'power2.inOut' }, T + 0.1)
    }
    keepDrawing(tl.duration() + 0.1)
  }

  // ---------- The board's state at rest (also used to skip the opening).
  const settleBoard = () => {
    settleSlide()
    phase = 'board'
    lid.visible = false
    motes.visible = false
    tilt.rotation.set(0, 0, 0)
    hover.position.y = 0
    glow.intensity = 0
    for (const t of land) {
      gsap.killTweensOf([t, t.mesh.position])
      t.p = 1
      t.mesh.position.y = 0
      applyRise(t)
    }
    sea.spread(1)
    shadowReach(7)
    for (const h of details) {
      gsap.killTweensOf(h.holder.scale)
      h.holder.scale.setScalar(1)
    }
    endJourney()
    drift?.show(!paused)
    lampsTo(night.value > 0.5, { animate: true })
    gsap.killTweensOf(robberRoot.position)
    robberRoot.position.y = TILE_TOP
    Object.assign(rig, pose())
    applyRig()
    applyEnv(1)
    applyBg(1)
    canvas.style.cursor = ''
    dirty = true
  }

  // ---------- Opening: the lid lifts with a little weight, the interior glows, the island rises
  // out of the sea, and the camera travels down into an angled overview while the table's
  // darkness gives way to the board's calm daylight. About 1.35s, all on one timeline.
  const open = ({ fadeEls = [], onDone } = {}) => {
    if (active && phase === 'opening') {
      active.progress(1)
      return
    }
    if (phase === 'board') {
      onDone?.()
      return
    }
    // Opening again while the box is still closing: pick up from wherever everything is.
    if (active) {
      active.kill()
      active = null
    }
    settleSlide()
    shadowReach(18)
    const fromClosed = lid.position.y < LID_CLOSED_Y + 0.5
    lid.visible = true
    phase = 'opening'
    canvas.style.cursor = ''
    tiltTarget.x = tiltTarget.y = 0
    hoverTarget = 0
    const to = boardPose()
    const done = () => {
      active = null
      settleBoard()
      onDone?.()
    }
    active = gsap.timeline({ onComplete: done })
    // The intro's words step aside as the lid lifts (they are UI, not a scene fade).
    if (fadeEls.length) active.to(fadeEls, { opacity: 0, y: -6, duration: 0.32, ease: 'power1.out' }, 0)
    // Break the seal, then lift it up and away, tipping back, well clear of the final view.
    if (fromClosed) {
      active
        .to(lid.position, { y: LID_CLOSED_Y + 0.34, duration: 0.24, ease: 'power1.inOut' }, 0)
        .to(lid.rotation, { x: -0.035, duration: 0.24, ease: 'power1.inOut' }, 0)
    }
    active
      .to(lid.position, { y: LID_CLOSED_Y + 34, z: -16, duration: 0.7, ease: 'power2.in' }, 0.24)
      .to(lid.rotation, { x: -0.75, duration: 0.7, ease: 'power2.in' }, 0.24)
      // Warm light from inside, strongest just as the board is revealed.
      .to(glow, { intensity: 4, duration: 0.42, ease: 'power2.out' }, 0.18)
      .to(glow, { intensity: 0, duration: 0.6, ease: 'power1.in' }, 0.7)
      // The camera travels in: the board grows in the frame and the walls slip past the edges.
      .to(rig, { yaw: to.yaw, pitch: to.pitch, tx: to.tx, ty: to.ty, tz: to.tz, duration: 1.0, ease: 'power2.inOut' }, 0.3)
      .to(zoom, { log: Math.log(to.dist), duration: 1.0, ease: 'power1.inOut' }, 0.3)
      // Dark table to calm daylight, carried by the lights rather than a fade.
      .to(envProxy, { mix: 1, duration: 1.0, ease: 'power1.inOut' }, 0.25)
      .to(envProxy, { bg: 1, duration: 0.85, ease: 'power2.in' }, 0.45)
    // The island rises out of the sea from the centre outwards; the robber pops up last.
    for (const t of land) {
      active.to(t, { p: 1, duration: 0.46, ease: 'back.out(1.3)', onUpdate: applyRise, onUpdateParams: [t] }, 0.38 + t.d * 0.09)
    }
    // The box's walls sink away as the sea runs on past them.
    active.to(sea, { spread: 1, duration: 0.5, ease: 'power2.inOut' }, 0.82)
    // Trees, hills and wheat settle in just after the tile beneath them.
    for (const h of details) {
      active.to(h.holder.scale, { x: 1, y: 1, z: 1, duration: 0.5, ease: 'back.out(1.7)' }, 0.62 + h.d * 0.09)
    }
    active.to(robberRoot.position, { y: TILE_TOP, duration: 0.36, ease: 'back.out(2)' }, 0.92)
  }

  // ---------- The closed box at rest (the intro, and where Home returns to).
  const settleIntro = () => {
    settleSlide()
    phase = 'intro'
    lid.visible = true
    gsap.killTweensOf([lid.position, lid.rotation])
    lid.position.set(0, LID_CLOSED_Y, 0)
    lid.rotation.set(0, 0, 0)
    glow.intensity = 0
    endJourney()
    // Under the shut lid the island goes back below the sea, ready to rise again on the next opening.
    for (const t of land) {
      gsap.killTweensOf([t, t.mesh.position])
      t.p = 0
      t.mesh.position.y = 0
      applyRise(t)
    }
    sea.spread(0)
    shadowReach(18)
    for (const h of details) {
      gsap.killTweensOf(h.holder.scale)
      h.holder.scale.setScalar(0.001)
    }
    drift?.hide()
    lampsTo(false, { animate: false })
    robberTl?.kill()
    gsap.killTweensOf(robberRoot.position)
    const p = restOf(robberAtNow)
    robberRoot.position.set(p.x, ROBBER_SUNK_Y, p.z)
    lift.position.set(0, 0, 0)
    lift.rotation.set(0, 0, 0)
    lift.scale.set(1, 1, 1)
    motes.visible = MOTES > 0
    Object.assign(rig, introPose())
    applyRig()
    applyEnv(0)
    applyBg(0)
    placePool()
    dirty = true
  }

  // ---------- Home: the opening in reverse. The camera pulls back out of the board until it sits
  // inside the box again, the table's darkness and warm pool return, and the lid comes back down
  // and settles. About 1.3s, overlapping stages, on one timeline.
  const close = ({ delay = 0, fadeEls = [], onDone } = {}) => {
    if (phase === 'intro' || phase === 'closing') {
      onDone?.()
      return
    }
    if (active) {
      active.kill() // interrupting an opening: reverse from wherever it got to
      active = null
    }
    settleSlide()
    drift?.hide()
    lampsTo(false, { animate: false })
    finish(false)
    setHot(null)
    journey?.kill()
    journey = null
    at = null
    setLabelState('data-target', [])
    clearTimeout(pulseTimer)
    robberTl?.progress(1)
    if (phase === 'board') {
      // The lid waits where the opening left it: high above and behind the camera.
      lid.position.set(0, LID_CLOSED_Y + 34, -16)
      lid.rotation.set(-0.75, 0, 0)
    }
    lid.visible = true
    motes.visible = MOTES > 0
    phase = 'closing'
    shadowReach(18)
    canvas.style.cursor = ''
    const to = introPose()
    active = gsap.timeline({
      delay,
      onComplete: () => {
        active = null
        settleIntro()
        onDone?.()
      },
    })
    active
      .to(rig, { yaw: to.yaw, pitch: to.pitch, tx: to.tx, ty: to.ty, tz: to.tz, duration: 1.0, ease: 'power2.inOut' }, 0)
      .to(zoom, { log: Math.log(to.dist), duration: 1.0, ease: 'power1.inOut' }, 0)
      .to(sea, { spread: 0, duration: 0.7, ease: 'power2.inOut' }, 0)
      .to(envProxy, { bg: 0, duration: 0.8, ease: 'power2.out' }, 0)
      .to(envProxy, { mix: 0, duration: 1.0, ease: 'power1.inOut' }, 0.12)
      // A last glimpse of lamplight inside as the lid comes down over it.
      .to(glow, { intensity: 3, duration: 0.35, ease: 'power2.out' }, 0.45)
      .to(glow, { intensity: 0, duration: 0.3, ease: 'power1.in' }, 0.9)
      .to(lid.position, { y: LID_CLOSED_Y + 0.3, z: 0, duration: 0.78, ease: 'power2.out' }, 0.32)
      .to(lid.rotation, { x: -0.03, duration: 0.78, ease: 'power2.out' }, 0.32)
      // ...and settles onto the base.
      .to(lid.position, { y: LID_CLOSED_Y, duration: 0.2, ease: 'power1.inOut' }, 1.1)
      .to(lid.rotation, { x: 0, duration: 0.2, ease: 'power1.inOut' }, 1.1)
    if (fadeEls.length) active.fromTo(fadeEls, { opacity: 0, y: 6 }, { opacity: 1, y: 0, duration: 0.35, ease: 'power1.out' }, 1.0)
  }

  // Immediate state changes (reduced motion, deep links, interrupted navigation).
  const toBoard = () => {
    if (active && phase === 'opening') return void active.progress(1)
    if (active) {
      active.kill()
      active = null
    }
    if (phase !== 'board') settleBoard()
  }
  const toIntro = () => {
    if (active && phase === 'closing') return void active.progress(1)
    if (active) {
      active.kill()
      active = null
    }
    if (phase !== 'intro') settleIntro()
  }

  // ---------- Robber motion
  let robberTl = null
  const robberTimeline = () => {
    robberTl?.kill()
    robberTl = gsap.timeline()
    return robberTl
  }
  const blobMat = blob.material
  // Held in the hand: lifted, a touch larger, tilted, with a wider, softer shadow.
  const pickUp = (tl, at = 0, d = 0.14) =>
    tl
      .to(lift.position, { y: 0.28, duration: d, ease: 'power2.out' }, at)
      .to(lift.rotation, { z: 0.061, duration: d, ease: 'power2.out' }, at)
      .to(lift.scale, { x: 1.06, y: 1.06, z: 1.06, duration: d, ease: 'power2.out' }, at)
      .to(blob.scale, { x: 1.45, y: 1.45, duration: d, ease: 'power2.out' }, at)
      .to(blobMat, { opacity: 0.18, duration: d, ease: 'power2.out' }, at)
  // Set down like wood on a tabletop: a short drop, the shadow tightening, then a small wobble
  // pivoting on the base that loses energy fast.
  const setDown = (tl, at = 0) =>
    tl
      .to(lift.position, { y: 0, duration: 0.13, ease: 'power2.in' }, at)
      .to(lift.scale, { x: 1, y: 1, z: 1, duration: 0.13, ease: 'power2.in' }, at)
      .to(blob.scale, { x: 1, y: 1, duration: 0.13, ease: 'power2.in' }, at)
      .to(blobMat, { opacity: 0.38, duration: 0.13, ease: 'power2.in' }, at)
      .to(
        lift.rotation,
        {
          keyframes: [
            { z: -0.049, duration: 0.06 },
            { z: 0.026, duration: 0.07 },
            { z: -0.0096, duration: 0.07 },
            { z: 0, duration: 0.07 },
          ],
          easeEach: 'sine.inOut',
        },
        at + 0.1,
      )
  const placeRobber = (id) => {
    robberTl?.kill()
    const p = restOf(id)
    robberRoot.position.set(p.x, TILE_TOP, p.z)
    lift.position.set(0, 0, 0)
    lift.rotation.set(0, 0, 0)
    lift.scale.set(1, 1, 1)
    blob.scale.set(1, 1, 1)
    blobMat.opacity = 0.38
    dirty = true
  }
  let robberAtNow = robberAt
  let settlingTo = null
  const setRobber = (id, travel) => {
    robberAtNow = id
    if (settlingTo === id) {
      settlingTo = null
      return
    }
    if (phase !== 'board' || !travel || reduced) {
      if (phase === 'board') placeRobber(id)
      else {
        const p = restOf(id)
        robberRoot.position.x = p.x
        robberRoot.position.z = p.z
      }
      return
    }
    const p = restOf(id)
    const tl = robberTimeline()
    pickUp(tl, 0, 0.12)
    tl.to(robberRoot.position, { x: p.x, z: p.z, duration: 0.3, ease: 'power2.inOut' }, 0.04)
    setDown(tl, 0.3)
    keepDrawing(tl.duration())
  }

  // ---------- Pointer: the box in the intro; robber, tiles and labels on the board.
  const ray = new Raycaster()
  const ndc = new Vector2()
  const surface = new Plane(new Vector3(0, 1, 0), -TILE_TOP)
  const hitPoint = new Vector3()
  const aim = (e) => {
    const r = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
  }
  // The robber is picked in screen space: distance from the pointer to its projected base-to-head
  // segment. Exact at any camera angle, with extra room for fingers.
  const coarse = window.matchMedia('(pointer: coarse)').matches
  const pb = new Vector3()
  const overRobber = (e) => {
    const r = canvas.getBoundingClientRect()
    const px = e.clientX - r.left
    const py = e.clientY - r.top
    const a = toScreen(pb.set(robberRoot.position.x, robberRoot.position.y + lift.position.y, robberRoot.position.z))
    const b = toScreen(pb.set(robberRoot.position.x, robberRoot.position.y + lift.position.y + ROBBER_H, robberRoot.position.z))
    const len = Math.hypot(b.x - a.x, b.y - a.y)
    const t = Math.max(0, Math.min(1, ((px - a.x) * (b.x - a.x) + (py - a.y) * (b.y - a.y)) / Math.max(len * len, 1e-6)))
    const d = Math.hypot(px - (a.x + (b.x - a.x) * t), py - (a.y + (b.y - a.y) * t))
    return d <= Math.max(len * 0.42, 14) + (coarse ? 10 : 2)
  }
  // The destination under the pointer (after `aim`): its tile, or anything standing on it.
  const destHit = () => {
    let o = ray.intersectObjects(Object.values(destMeshes))[0]?.object
    while (o && !o.userData.tile) o = o.parent
    return o?.userData.tile.dest ?? null
  }
  const boardPoint = (e) => {
    aim(e)
    return ray.ray.intersectPlane(surface, hitPoint) ? { x: hitPoint.x, z: hitPoint.z } : null
  }
  const destUnder = (x, z) => {
    for (const d of destinations) {
      const p = tileXZ(destTile[d.id])
      if (pointInHex(x, z, p.x, p.z, 0.98)) return d.id
    }
    return null
  }
  const setLabelState = (attr, ids) => {
    for (const d of destinations) {
      const el = getLabel?.(d.id)
      if (!el) continue
      if (ids === true || (Array.isArray(ids) && ids.includes(d.id))) el.setAttribute(attr, '')
      else el.removeAttribute(attr)
    }
  }
  // Hover: the tile is picked up a little and catches the light; its shadow opens beneath it, and
  // the rest of the board steps back.
  const light = (id, on) => {
    const how = { duration: 0.2, ease: on ? 'power3.out' : 'power2.out', overwrite: 'auto' }
    gsap.to(destMeshes[id].position, { y: on ? HOVER_LIFT : 0, ...how })
    gsap.to(lit[id], { v: on ? HOVER_LIGHT : 0, ...how })
  }
  const setHot = (id) => {
    if (id === hot) return
    if (hot) light(hot, false)
    if (id) light(id, true)
    if (!hot !== !id) gsap.to(dim, { value: id ? HOVER_DIM : 0, duration: 0.22, ease: 'power2.out', overwrite: 'auto', onUpdate: () => applyEnv(env.value) })
    hot = id
    setLabelState('data-hot', id ? [id] : [])
    keepDrawing(0.24)
    if (id) onHot?.(id)
  }

  let drag = null
  let press = null
  let pulseTimer = null

  const onMove = (e) => {
    if (paused) return
    if (phase === 'intro') {
      if (!reduced && finePointer) {
        tiltTarget.x = (e.clientX / W - 0.5) * 2
        tiltTarget.y = (e.clientY / H - 0.5) * 2
      }
      if (e.target !== canvas) return
      aim(e)
      const over = ray.intersectObjects([lid, base], true).length > 0
      canvas.style.cursor = over ? 'pointer' : ''
      hoverTarget = over && !reduced ? 1 : 0
      return
    }
    if (phase !== 'board') return
    if (drag && e.pointerId === drag.id) {
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 4) drag.moved = true
      const b = boardPoint(e)
      if (!b) return
      const x = b.x - drag.offX
      const z = b.z - drag.offZ
      gsap.set(robberRoot.position, { x, z })
      dirty = true
      setHot(drag.moved ? destUnder(x, z) : null)
      return
    }
    // A label stands for its tile.
    if (e.target !== canvas) return setHot(e.target.closest?.('.dest3d')?.dataset.dest ?? null)
    aim(e)
    if (overRobber(e)) {
      canvas.style.cursor = 'grab'
      setHot(null)
      return
    }
    const id = destHit()
    canvas.style.cursor = id ? 'pointer' : ''
    setHot(id)
  }

  const onDown = (e) => {
    if (paused || (e.pointerType === 'mouse' && e.button !== 0)) return
    if (phase === 'intro') {
      press = { x: e.clientX, y: e.clientY }
      return
    }
    if (phase !== 'board') return
    aim(e)
    if (overRobber(e)) {
      e.preventDefault()
      canvas.setPointerCapture(e.pointerId)
      const b = boardPoint(e) ?? { x: robberRoot.position.x, z: robberRoot.position.z }
      drag = { id: e.pointerId, offX: b.x - robberRoot.position.x, offZ: b.z - robberRoot.position.z, sx: e.clientX, sy: e.clientY, moved: false }
      canvas.style.cursor = 'grabbing'
      setLabelState('data-target', true)
      if (reduced) robberTl?.kill()
      else {
        const tl = robberTimeline()
        pickUp(tl, 0, 0.14)
        keepDrawing(0.2)
      }
      return
    }
    const dest = destHit()
    press = dest ? { x: e.clientX, y: e.clientY, dest } : null
  }

  const finish = (commit) => {
    const d = drag
    if (!d) return
    drag = null
    canvas.style.cursor = ''
    setLabelState('data-target', [])
    const target = commit && d.moved ? hot : null
    setHot(null)
    if (target) {
      settlingTo = target === robberAtNow ? null : target
      if (reduced) placeRobber(target)
      else {
        const p = restOf(target)
        const tl = robberTimeline()
        tl.to(robberRoot.position, { x: p.x, z: p.z, duration: 0.16, ease: 'power2.out' }, 0)
        setDown(tl, 0.06)
        keepDrawing(tl.duration())
      }
      robberAtNow = target
      onDrop?.(target)
    } else if (d.moved) {
      // Not a destination: glide back to where it was resting.
      if (reduced) placeRobber(robberAtNow)
      else {
        const p = restOf(robberAtNow)
        const tl = robberTimeline()
        tl.to(robberRoot.position, { x: p.x, z: p.z, duration: 0.36, ease: 'power2.out' }, 0)
          .to(lift.position, { y: 0, duration: 0.32, ease: 'power2.out' }, 0)
          .to(lift.rotation, { z: 0, duration: 0.32, ease: 'power2.out' }, 0)
          .to(lift.scale, { x: 1, y: 1, z: 1, duration: 0.32, ease: 'power2.out' }, 0)
          .to(blob.scale, { x: 1, y: 1, duration: 0.32, ease: 'power2.out' }, 0)
          .to(blobMat, { opacity: 0.38, duration: 0.32, ease: 'power2.out' }, 0)
        keepDrawing(tl.duration())
      }
    } else {
      // A tap on the robber: set it down and point out where it can go.
      if (reduced) placeRobber(robberAtNow)
      else {
        const tl = robberTimeline()
        setDown(tl, 0)
        keepDrawing(tl.duration())
      }
      setLabelState('data-target', true)
      clearTimeout(pulseTimer)
      pulseTimer = setTimeout(() => setLabelState('data-target', []), 1100)
    }
  }

  const onUp = (e) => {
    if (drag) {
      if (e.pointerId === drag.id) finish(true)
      return
    }
    const p = press
    press = null
    if (!p || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) return
    if (phase === 'intro') {
      aim(e)
      if (ray.intersectObjects([lid, base], true).length) onBoxClick?.()
    } else if (phase === 'board' && p.dest) onTileClick?.(p.dest)
  }
  const onCancel = () => finish(false)
  const onLeave = () => {
    tiltTarget.x = tiltTarget.y = 0
    hoverTarget = 0
    if (!drag) setHot(null)
  }

  window.addEventListener('pointermove', onMove, { passive: true })
  document.documentElement.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onCancel)
  canvas.addEventListener('lostpointercapture', onCancel)
  const onLost = (e) => {
    e.preventDefault()
    onContextLost?.()
  }
  canvas.addEventListener('webglcontextlost', onLost)

  // ---------- Start
  const ro = new ResizeObserver(resize)
  ro.observe(container)
  resize()
  if (opened) settleBoard()
  else {
    applyEnv(0)
    applyBg(0)
  }
  applyNight()
  gsap.ticker.add(tick)

  // ---------- Arrival: the box drops onto the table from above, lands with a soft bounce and a
  // little rock, and the lid jolts on impact. Skipped for reduced motion.
  if (!opened && !reduced) {
    const H0 = 16
    slide.position.set(0, H0, 0)
    slide.rotation.set(0.12, 0.16, -0.08)
    groundShadows(H0)
    const LAND = 0.62
    slideTl = gsap
      .timeline({ delay: 0.35, onUpdate: () => groundShadows(slide.position.y), onComplete: () => (slideTl = null) })
      // Falling: gravity accelerates it; it straightens most of the way on the way down.
      .to(slide.position, { y: 0, duration: LAND, ease: 'power2.in' }, 0)
      .to(slide.rotation, { x: 0.02, y: 0.03, z: -0.012, duration: LAND, ease: 'power1.in' }, 0)
      // Landing: a short bounce that loses most of its energy.
      .to(slide.position, {
        keyframes: [
          { y: 0.34, duration: 0.15, ease: 'power2.out' },
          { y: 0, duration: 0.15, ease: 'power2.in' },
          { y: 0.07, duration: 0.08, ease: 'power2.out' },
          { y: 0, duration: 0.08, ease: 'power2.in' },
        ],
      }, LAND)
      // ...and a little rock on its base as it settles flat.
      .to(slide.rotation, {
        keyframes: [
          { x: -0.022, z: 0.016, y: 0.012, duration: 0.16, ease: 'sine.out' },
          { x: 0.01, z: -0.007, y: 0, duration: 0.16, ease: 'sine.inOut' },
          { x: 0, z: 0, duration: 0.18, ease: 'sine.inOut' },
        ],
      }, LAND)
      // The lid carries on for a moment as the base stops, then drops back into place.
      .to(lid.position, { y: LID_CLOSED_Y + 0.16, duration: 0.1, ease: 'power2.out' }, LAND)
      .to(lid.position, { y: LID_CLOSED_Y, duration: 0.2, ease: 'bounce.out' }, LAND + 0.1)
    keepDrawing(slideTl.totalDuration() + 0.2)
    // If frames stall, still end with the box in place.
    setTimeout(() => slideTl?.progress(1), 4000)
  }
  tick(gsap.ticker.time)

  let disposed = false
  const dispose = () => {
    if (disposed) return
    disposed = true
    active?.kill()
    endJourney()
    robberTl?.kill()
    slideTl?.kill()
    clearTimeout(pulseTimer)
    drift?.dispose()
    nightTl?.kill()
    gsap.killTweensOf([night, ...lamps])
    gsap.killTweensOf([...details.map((h) => h.holder.scale), ...land, ...land.map((t) => t.mesh.position), robberRoot.position, lift.position, lift.rotation, lift.scale, blob.scale, blobMat])
    gsap.ticker.remove(tick)
    ro.disconnect()
    window.removeEventListener('pointermove', onMove)
    document.documentElement.removeEventListener('pointerleave', onLeave)
    canvas.removeEventListener('pointerdown', onDown)
    canvas.removeEventListener('pointerup', onUp)
    canvas.removeEventListener('pointercancel', onCancel)
    canvas.removeEventListener('lostpointercapture', onCancel)
    canvas.removeEventListener('webglcontextlost', onLost)
    disposeScene(scene)
    tex.dispose()
    key.shadow.map?.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }

  return {
    open,
    close,
    toBoard,
    toIntro,
    // Skip whatever is happening to its end state.
    skip: () => {
      if (active) active.progress(1)
      else if (phase === 'intro') settleBoard()
    },
    setRobber,
    visit,
    // Keyboard focus on a label raises its tile, as the pointer does.
    point: (id) => {
      if (phase === 'board' && !paused && !drag) setHot(id)
    },
    setNight,
    setPaused: (p) => {
      paused = p
      if (!p) dirty = true
      if (p) finish(false)
      if (phase === 'board') {
        // On a journey the wind and water carry on until the camera arrives.
        if (!p) drift?.resume()
        else if (!journey) drift?.pause()
      }
    },
    relayout: () => resize(),
    dispose,
    get phase() {
      return phase
    },
    // Dev-only hook for stepping through the opening in slow (software) renderers.
    debug: import.meta.env.DEV
      ? {
          seek(t) {
            active?.pause().seek(t, false)
            applyRig()
            render()
          },
          home: HOME,
          renderer,
          drift,
          draw: () => render(),
          nightState: () => ({ night: +night.value.toFixed(3), lamps: lamps.map((l) => +l.p.toFixed(2)), shown: lampGroup.visible }),
          slide(t) {
            slideTl?.pause().seek(t)
            render()
          },
          // Screen positions for tests: the robber's body, and a destination's resting spot.
          robber: () => toScreen(v.set(robberRoot.position.x, robberRoot.position.y + 0.3, robberRoot.position.z)),
          rest: (id) => {
            const p = restOf(id)
            return toScreen(v.set(p.x, TILE_TOP + 0.3, p.z))
          },
          tile: (id) => {
            const p = tileXZ(destTile[id])
            return toScreen(v.set(p.x, TILE_TOP, p.z + 0.2))
          },
          pick: (x, y) => {
            aim({ clientX: x, clientY: y })
            return { robber: overRobber({ clientX: x, clientY: y }), board: boardPoint({ clientX: x, clientY: y }), rect: canvas.getBoundingClientRect().toJSON(), W, H }
          },
          state: () => ({ phase, at, hot, travelling: Boolean(journey), show: [show.own, show.rest], rig: { ...rig }, robber: robberRoot.position.toArray().map((n) => +n.toFixed(3)), lift: lift.position.y }),
        }
      : undefined,
  }
}
