// The Road So Far: the career island on the Experience page. A small scene of its own, built from
// the same kit as the main board (three/kit.js), that only runs while it is on screen; the main board is paused behind the content surface.
//
// Everything that builds has a progress `p` from 0 to 1 (a tile, a road, a landmark). GSAP is the
// only owner of those values, of the camera rig, and of the day/night blend. The ticker draws when
// something changed, plus gentle ambient motion (water, flags, breeze) at a relaxed rate.
import {
  Color,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PCFShadowMap,
  PerspectiveCamera,
  Raycaster,
  Scene,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import gsap from 'gsap'
import { pointInHex } from '../lib/hex'
import { buildDetails } from './atmosphere'
import { LIGHT, SHADOW_STRENGTH, SUN, createClouds, createLandmarks, createRoads, createTerrain, createWater, disposeScene, hexXZ, ringFor, sunkBy, textureMaker } from './kit'
import { buildLandmark } from './landmarks'
import { drawSoftDot } from './textures'

const FOV = 26
const LANDSCAPE = { yaw: 0.14, pitch: 0.66 }
const PORTRAIT = { yaw: 1.32, pitch: 0.86 } // seen from the far end, so the journey runs down the screen
const BUILD = 1.32 // landmarks are a little larger than life, like game pieces

export function createIsland({ container, stops, land, reduced, night: startNight, startAt, getLabel, getReserve, onSelect, onHover, onFirstFrame, onContextLost }) {
  const small = Math.min(container.clientWidth, window.innerHeight) < 600 || window.matchMedia('(pointer: coarse)').matches
  const renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75))
  renderer.outputColorSpace = SRGBColorSpace
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  container.appendChild(canvas)

  const scene = new Scene()
  const camera = new PerspectiveCamera(FOV, 1, 0.5, 200)
  const tex = textureMaker(renderer)
  let dirty = true
  let shadowsDirty = true
  const touch = () => (dirty = shadowsDirty = true)

  // ---------- Light
  const hemi = new HemisphereLight()
  const key = new DirectionalLight()
  key.position.copy(SUN)
  key.castShadow = true
  key.shadow.mapSize.set(small ? 1024 : 2048, small ? 1024 : 2048)
  Object.assign(key.shadow.camera, { left: -11, right: 11, top: 9, bottom: -9, near: 2, far: 40 })
  key.shadow.bias = -0.0005
  key.shadow.normalBias = 0.02
  key.shadow.radius = 4
  key.shadow.intensity = SHADOW_STRENGTH
  scene.add(hemi, key)

  // ---------- Land. Each tile is a group that rises out of the sea, carrying a sandy foot,
  // its scenery, and (on some) a landmark.
  const xs = land.map((t) => hexXZ(t.q, t.r)[0])
  const zs = land.map((t) => hexXZ(t.q, t.r)[1])
  const mid = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2]
  key.position.x += mid[0]
  key.target.position.set(mid[0], 0, mid[1])
  scene.add(key.target)

  const order = Object.fromEntries(stops.map((s, i) => [s.id, i]))
  const terrain = createTerrain({ tex })
  const tiles = land.map((t) => {
    const made = terrain.tile(t)
    scene.add(made.group)
    return { ...t, ...made, stage: order[t.with] ?? 0, p: 0 }
  })
  const tileAt = (x, z) => tiles.find((t) => pointInHex(x, z, t.x, t.z, 1)) ?? null
  const tileByKey = (q, r) => tiles.find((t) => t.q === q && t.r === r)

  // ---------- Roads, from each stop to the next. Over open water a road is a low bridge.
  const track = createRoads({
    groundAt: (x, z) => tileAt(x, z)?.h ?? 0.07,
    routes: stops.slice(1).map((s, k) => {
      const points = [stops[k].tile, ...(s.through ?? []), s.tile].map(([q, r]) => hexXZ(q, r))
      // Leave each landmark by its front edge rather than its middle, where the buildings are.
      const ease = (a, b) => [a[0] + (b[0] - a[0]) * 0.3, a[1] + (b[1] - a[1]) * 0.3]
      const first = ease(points[0], points[1])
      const last = ease(points[points.length - 1], points.length === 2 ? first : points[points.length - 2])
      points[0] = first
      points[points.length - 1] = last
      return { i: k + 1, seed: k + 1, points, planned: Boolean(s.incoming || s.unexplored), sparse: s.unexplored }
    }),
  })
  scene.add(track.mesh)
  const roads = track.roads
  const applyRoad = (road) => {
    track.apply(road)
    touch()
  }

  // ---------- Scenery, kept off the roads and the landmark tiles.
  const landmarkTiles = new Set(stops.map((s) => s.tile.join()))
  const softDot = tex(drawSoftDot(64, 0.15), { color: false })
  const scenery = buildDetails({
    tiles: tiles.map((t) => ({ q: t.q, r: t.r, terrain: landmarkTiles.has([t.q, t.r].join()) ? null : t.terrain, d: 2 })),
    tileMeshes: tiles.map((t) => t.group),
    localTop: (t) => tileByKey(t.q, t.r).h,
    startScale: 1,
    shadowMap: softDot,
    keepClear: (t) => {
      const [cx, cz] = hexXZ(t.q, t.r)
      return track.lines.map(([x, z]) => [x - cx, z - cz, 0.1]).filter(([x, z]) => Math.hypot(x, z) < 1.1)
    },
  })
  scenery.forEach((s) => (tiles[s.index].holder = s.holder))

  // Tiles rise with a small overshoot (from GSAP's ease); their scenery grows in just behind.
  const applyTile = (t) => {
    t.group.position.y = sunkBy(t.h, t.p)
    t.group.visible = t.p > 0.002
    t.holder?.scale.setScalar(Math.max(0.001, Math.min(1.06, (t.p - 0.45) / 0.55)))
    water.landMoved()
    touch()
  }

  // ---------- Landmarks
  const models = createLandmarks()
  const hitGeo = new CylinderGeometry(0.72, 0.8, 1, 8)
  const hitMat = new MeshBasicMaterial({ visible: false })
  const makeRing = ringFor()

  const marks = stops.map((s, i) => {
    const tile = tileByKey(...s.tile)
    const built = buildLandmark(s)
    const root = new Group()
    root.position.set(0, tile.h, 0)
    const body = new Group()
    body.add(models.make(built, { scale: BUILD, dark: s.incoming }))
    root.add(body)
    const height = built.height * BUILD
    const ring = makeRing()
    root.add(ring)
    const hit = new Mesh(hitGeo, hitMat)
    hit.scale.y = height + 0.1
    hit.position.y = height / 2
    hit.userData.id = s.id
    root.add(hit)
    tile.group.add(root)
    return { id: s.id, i, tile, root, body, ring, hit, height, p: 0, hot: 0 }
  })
  const markById = Object.fromEntries(marks.map((m) => [m.id, m]))
  const applyMark = (m) => {
    m.body.visible = m.p > 0.002
    m.body.scale.set(Math.max(0.001, m.p), Math.max(0.001, m.p) * (1 + m.hot * 0.05), Math.max(0.001, m.p))
    m.body.position.y = m.hot * 0.05
    m.ring.material.opacity = m.hot * 0.95
    m.ring.visible = m.hot > 0.01 && m.p > 0.5
    touch()
  }

  // ---------- Mist over the unexplored land.
  const next = markById.next
  const [nx, nz] = next ? [next.tile.x, next.tile.z] : [0, 0]
  const mist = createClouds(next ? [[nx + 1.15, 0.72, nz + 0.35, 1.05], [nx + 0.35, 0.95, nz - 1.05, 1.15], [nx + 1.5, 0.6, nz + 1.75, 0.9], [nx - 1.15, 0.8, nz - 0.75, 0.75]] : [])
  scene.add(mist.group)

  // ---------- Sea
  const water = createWater({ tex, land: tiles })
  scene.add(water.group)

  // ---------- Day and night
  const night = { v: startNight ? 1 : 0 }
  const tint = new Color()
  const mix = (target, a, b) => target.set(a).lerp(tint.set(b), night.v)
  const applyNight = () => {
    const { day, night: dark } = LIGHT
    mix(hemi.color, day.sky, dark.sky)
    mix(hemi.groundColor, day.ground, dark.ground)
    mix(key.color, day.key, dark.key)
    hemi.intensity = day.hemi + (dark.hemi - day.hemi) * night.v
    key.intensity = day.power + (dark.power - day.power) * night.v
    water.setNight(night.v)
    models.setNight(night.v)
    dirty = true
  }

  // ---------- Camera rig
  let W = 1
  let H = 1
  const rig = { yaw: 0, pitch: 1, dist: 30, tx: 0, ty: 0, tz: 0 }
  const orbit = { yaw: 0 } // a visitor's own drag, on top of the framed view
  const applyRig = () => {
    const yaw = rig.yaw + orbit.yaw
    const cp = Math.cos(rig.pitch)
    const dist = rig.dist * (1 + Math.abs(orbit.yaw) * 0.5) // ease back while turned, so the ends stay in view
    camera.position.set(rig.tx + dist * Math.sin(yaw) * cp, rig.ty + dist * Math.sin(rig.pitch), rig.tz + dist * Math.cos(yaw) * cp)
    camera.rotation.set(-rig.pitch, yaw, 0, 'YXZ')
    camera.updateMatrixWorld()
    dirty = true
  }
  const v = new Vector3()
  const toScreen = (x, y, z) => {
    v.set(x, y, z).project(camera)
    return [((v.x + 1) / 2) * W, ((1 - v.y) / 2) * H]
  }
  const right = new Vector3()
  const up = new Vector3()
  // The view (for a given yaw and pitch) that fits `points` inside the pixel rectangle `rect`.
  const fit = (view, points, rect) => {
    const saved = { ...rig }
    const turn = orbit.yaw
    orbit.yaw = 0
    Object.assign(rig, { dist: 26, tx: mid[0], ty: 0.2, tz: mid[1] }, view)
    for (let n = 0; n < 12; n++) {
      applyRig()
      let x0 = Infinity
      let x1 = -Infinity
      let y0 = Infinity
      let y1 = -Infinity
      for (const p of points) {
        const [x, y] = toScreen(...p)
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
        y0 = Math.min(y0, y)
        y1 = Math.max(y1, y)
      }
      rig.dist *= Math.max((x1 - x0) / rect.w, (y1 - y0) / rect.h)
      const dx = rect.x + rect.w / 2 - (x0 + x1) / 2
      const dy = rect.y + rect.h / 2 - (y0 + y1) / 2
      const wpp = (2 * rig.dist * Math.tan((FOV * Math.PI) / 360)) / H
      right.setFromMatrixColumn(camera.matrixWorld, 0)
      up.setFromMatrixColumn(camera.matrixWorld, 1)
      rig.tx -= (right.x * dx - up.x * dy) * wpp
      rig.ty -= (right.y * dx - up.y * dy) * wpp
      rig.tz -= (right.z * dx - up.z * dy) * wpp
    }
    const out = { ...rig }
    Object.assign(rig, saved)
    orbit.yaw = turn
    applyRig()
    return out
  }
  const isPortrait = () => W / H < 0.95
  // Narrower stages look down a little more steeply, which spreads the labels apart.
  const base = () => (isPortrait() ? PORTRAIT : { ...LANDSCAPE, pitch: W / H < 2 ? 0.8 : LANDSCAPE.pitch })
  const hull = tiles.flatMap((t) => Array.from({ length: 6 }, (_, k) => {
    const a = (Math.PI / 180) * (60 * k - 90)
    return [t.x + Math.cos(a) * 1.05, t.h * 0.5, t.z + Math.sin(a) * 1.05]
  })).concat(marks.filter((m) => stops[m.i].kind === 'port').map((m) => [m.tile.x + 0.2, 0, m.tile.z + 1.6]))
  const reserve = () => ({ top: 0, right: 0, bottom: 0, left: 0, ...getReserve?.() })
  const overview = () => {
    const r = reserve()
    return fit(base(), hull, { x: r.left, y: r.top, w: Math.max(60, W - r.left - r.right), h: Math.max(60, H - r.top - r.bottom) })
  }
  const closeUp = (m) => {
    const r = reserve()
    const w = Math.max(60, W - r.left - r.right)
    const h = Math.max(60, H - r.top - r.bottom)
    const b = base()
    const R = 1.75
    const pts = []
    for (const [a, c] of [[-R, -R], [R, -R], [-R, R], [R, R]]) pts.push([m.tile.x + a, m.tile.h, m.tile.z + c])
    pts.push([m.tile.x, m.tile.h + m.height + 0.3, m.tile.z])
    return fit({ yaw: b.yaw + 0.22, pitch: b.pitch - 0.08 }, pts, { x: r.left + w * 0.04, y: r.top + h * 0.06, w: w * 0.92, h: h * 0.88 })
  }

  let selected = null
  let camTween = null
  const goTo = (pose, duration) => {
    camTween?.kill()
    if (reduced || !duration) {
      Object.assign(rig, pose)
      orbit.yaw = 0
      applyRig()
      return
    }
    camTween = gsap.timeline({ onUpdate: applyRig }).to(rig, { ...pose, duration, ease: 'power3.inOut' }, 0).to(orbit, { yaw: 0, duration, ease: 'power3.inOut' }, 0)
  }

  // Arriving from the main board: the camera is still low over the land, and draws back to take in
  // the whole island, so one flight seems to carry on into the next.
  const approach = () => {
    if (reduced || selected || build) return
    const to = { ...rig }
    camTween?.kill()
    Object.assign(rig, { dist: to.dist * 0.62, pitch: to.pitch + 0.08, yaw: to.yaw - 0.12 })
    applyRig()
    camTween = gsap.to(rig, { ...to, duration: 1.05, ease: 'power3.out', onUpdate: applyRig })
  }

  // ---------- Building the world up to a stop
  let stage = startAt
  const FAR = tiles.map((t) => {
    const m = marks[t.stage]
    return Math.hypot(t.x - m.tile.x, t.z - m.tile.z)
  })
  const set = (item, p, apply) => {
    gsap.killTweensOf(item, 'p')
    item.p = p
    apply(item)
  }
  const jump = (to) => {
    stage = to
    tiles.forEach((t) => set(t, t.stage <= to ? 1 : 0, applyTile))
    roads.forEach((r) => set(r, r.i <= to ? 1 : 0, applyRoad))
    marks.forEach((m) => set(m, m.i <= to ? 1 : 0, applyMark))
  }
  // One stop arriving (or leaving): land first, then the road reaching it, then the landmark.
  const raise = (tl, i, on, at, k = 1) => {
    const to = on ? 1 : 0
    tiles.forEach((t, n) => {
      if (t.stage !== i || t.p === to) return
      const delay = on ? FAR[n] * 0.06 : 0.12 + FAR[n] * 0.03
      tl.to(t, { p: to, duration: (on ? 0.6 : 0.4) * k, ease: on ? 'back.out(1.5)' : 'power2.in', overwrite: 'auto', onUpdate: applyTile, onUpdateParams: [t] }, at + delay * k)
    })
    const road = roads.find((r) => r.i === i)
    if (road && road.p !== to) tl.to(road, { p: to, duration: (on ? 0.65 : 0.3) * k, ease: on ? 'power1.inOut' : 'power1.in', overwrite: 'auto', onUpdate: applyRoad, onUpdateParams: [road] }, at + (on ? 0.16 : 0) * k)
    const m = marks[i]
    if (m.p !== to) {
      const major = stops[i].awards
      tl.to(m, { p: to, duration: (on ? (major ? 0.85 : 0.55) : 0.25) * k, ease: on ? `back.out(${major ? 2.4 : 1.7})` : 'power2.in', overwrite: 'auto', onUpdate: applyMark, onUpdateParams: [m] }, at + (on ? 0.42 : 0) * k)
      // A milestone gets a short glow as it lands.
      if (on && major) {
        tl.to(m, { hot: 1, duration: 0.3, ease: 'power2.out', onUpdate: applyMark, onUpdateParams: [m] }, at + 0.7 * k)
        tl.to(m, { hot: () => heat(m), duration: 0.8, ease: 'power1.inOut', onUpdate: applyMark, onUpdateParams: [m] }, at + 1.15 * k)
      }
    }
  }
  let build = null
  const stopBuild = () => {
    build?.kill()
    build = null
  }
  const setStage = (to, { animate = true } = {}) => {
    if (to === stage && !build) return
    const from = stage
    stopBuild()
    if (reduced || !animate) return jump(to)
    stage = to
    build = gsap.timeline({ onComplete: () => (build = null) })
    // Anything an interrupted build left halfway is finished too.
    const list = marks.map((m) => m.i)
    list.filter((i) => i <= to).forEach((i) => raise(build, i, true, Math.max(0, i - from - 1) * 0.16))
    list.filter((i) => i > to).reverse().forEach((i, n) => raise(build, i, false, n * 0.05))
  }

  // The whole journey from the beginning: the entrance, and the replay button.
  const play = ({ onStage, onDone, arrive = false } = {}) => {
    stopBuild()
    const last = stops.length - 1
    if (reduced) {
      jump(last)
      onStage?.(last)
      onDone?.()
      return
    }
    jump(0)
    marks[0].p = 0
    applyMark(marks[0])
    tiles.forEach((t) => set(t, 0, applyTile))
    const to = overview()
    camTween?.kill()
    orbit.yaw = 0
    if (arrive) {
      Object.assign(rig, to, { yaw: to.yaw - 0.55, pitch: Math.min(1.3, to.pitch + 0.42), dist: to.dist * 1.35 })
      applyRig()
    }
    const step = arrive ? 0.27 : 0.42
    build = gsap.timeline({
      onComplete: () => {
        build = null
        onDone?.()
      },
    })
    build.to(rig, { ...to, duration: arrive ? step * last + 0.7 : 0.8, ease: 'power2.inOut', onUpdate: applyRig }, 0)
    for (let i = 0; i <= last; i++) {
      const at = 0.1 + i * step
      build.call(() => {
        stage = i
        onStage?.(i)
      }, null, at)
      raise(build, i, true, at)
    }
  }
  const finish = () => {
    if (build) build.progress(1)
  }

  // ---------- Hover and selection
  let hot = null
  const heat = (m) => (m.id === hot || m.id === selected ? 1 : 0)
  const warm = () => {
    for (const m of marks) {
      const to = heat(m)
      if (Math.abs(m.hot - to) > 0.001) gsap.to(m, { hot: to, duration: reduced ? 0 : 0.24, ease: 'power2.out', overwrite: 'auto', onUpdate: applyMark, onUpdateParams: [m] })
    }
    const lit = [hot, selected].filter(Boolean).map((id) => markById[id].i)
    for (const r of roads) {
      const to = lit.some((i) => r.i === i || r.i === i + 1) ? 1 : 0
      if (r.hot !== to) gsap.to(r, { hot: to, duration: reduced ? 0 : 0.3, ease: 'power1.out', overwrite: 'auto', onUpdate: applyRoad, onUpdateParams: [r] })
    }
  }
  const setHot = (id) => {
    if (id === hot) return
    hot = id
    warm()
  }
  const select = (id, { animate = true } = {}) => {
    finish()
    const same = selected === id
    selected = id
    warm()
    if (!same || !animate) goTo(id ? closeUp(markById[id]) : overview(), animate ? (id ? 0.95 : 0.85) : 0)
  }

  // ---------- Labels: HTML, anchored above each landmark.
  const placeLabels = () => {
    for (const m of marks) {
      const el = getLabel?.(m.id)
      if (!el) continue
      const [x, y] = toScreen(m.tile.x, m.tile.group.position.y + m.tile.h + m.height + 0.12, m.tile.z)
      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`
      el.toggleAttribute('data-off', m.p < 0.35 || x < -20 || x > W + 20 || y < 0 || y > H + 60 || (selected !== null && x < 210 && y < 100))
    }
  }

  // ---------- Loop
  let active = true
  let first = false
  let lastAmbient = 0
  let clock = 6
  const gap = small ? 1000 / 24 : 1000 / 32
  const ambient = () => {
    water.uniforms.uTime.value = clock
    models.ambient(clock)
    mist.ambient(clock)
    scenery.forEach((s, i) => {
      if (s.pivot) s.pivot.rotation.z = Math.sin(clock * 0.85 + i * 1.3) * 0.03
    })
  }
  const draw = () => {
    water.refresh()
    const p = Math.min(1, Math.max(0, next?.tile.p ?? 1))
    mist.group.visible = p > 0.05
    mist.setOpacity(p)
    renderer.shadowMap.autoUpdate = shadowsDirty
    renderer.render(scene, camera)
    dirty = shadowsDirty = false
    placeLabels()
    if (!first) {
      first = true
      onFirstFrame?.()
    }
  }
  const tick = () => {
    if (!active) return
    const now = performance.now()
    if (!reduced && now - lastAmbient >= gap) {
      clock += Math.min(0.1, (now - lastAmbient) / 1000)
      lastAmbient = now
      ambient()
      dirty = true
    }
    if (dirty) draw()
  }

  // ---------- Pointer: hover, click, and a sideways drag to look around.
  const ray = new Raycaster()
  const ndc = new Vector2()
  const hits = marks.map((m) => m.hit)
  const pick = (e) => {
    const r = canvas.getBoundingClientRect()
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    ray.setFromCamera(ndc, camera)
    const hit = ray.intersectObjects(hits).find((h) => markById[h.object.userData.id].p > 0.5)
    return hit?.object.userData.id ?? null
  }
  let press = null
  const onMove = (e) => {
    if (press && e.pointerId === press.id) {
      const dx = e.clientX - press.x
      if (!press.moved && Math.abs(dx) > 6) {
        press.moved = true
        canvas.setPointerCapture(e.pointerId)
      }
      if (press.moved) {
        if (!build) camTween?.kill()
        orbit.yaw = Math.max(-0.3, Math.min(0.6, press.yaw - dx * 0.0032))
        applyRig()
      }
      return
    }
    if (e.pointerType === 'touch') return
    const id = pick(e)
    canvas.style.cursor = id ? 'pointer' : 'grab'
    setHot(id)
    onHover?.(id)
  }
  const onDown = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    press = { id: e.pointerId, x: e.clientX, y: e.clientY, yaw: orbit.yaw, moved: false }
  }
  const onUp = (e) => {
    const p = press
    press = null
    if (!p || p.moved || Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) return
    const id = pick(e)
    if (id) onSelect?.(id)
  }
  const onLeave = () => {
    if (press) return
    setHot(null)
    onHover?.(null)
  }
  const onCancel = () => (press = null)
  const onLost = (e) => {
    e.preventDefault()
    onContextLost?.()
  }
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onCancel)
  canvas.addEventListener('pointerleave', onLeave)
  canvas.addEventListener('webglcontextlost', onLost)

  // ---------- Size
  const resize = (force = false) => {
    const w = Math.max(1, container.clientWidth)
    const h = Math.max(1, container.clientHeight)
    if (w === W && h === H && !force) return
    if (first) finish()
    W = w
    H = h
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
    camTween?.kill()
    Object.assign(rig, selected ? closeUp(markById[selected]) : overview())
    applyRig()
    if (active) draw()
  }
  const ro = new ResizeObserver(() => resize())

  // ---------- Start
  jump(startAt)
  applyNight()
  ambient()
  resize(true)
  ro.observe(container)
  gsap.ticker.add(tick)

  return {
    setStage,
    play,
    approach,
    finish,
    select,
    setHot,
    get building() {
      return Boolean(build)
    },
    setNight(on, animate = true) {
      gsap.killTweensOf(night)
      if (reduced || !animate) {
        night.v = on ? 1 : 0
        applyNight()
      } else gsap.to(night, { v: on ? 1 : 0, duration: 0.8, ease: 'power1.inOut', onUpdate: applyNight })
    },
    setActive(on) {
      active = on
      dirty = true
    },
    debug: import.meta.env.DEV ? { renderer, rig, marks, draw, state: () => ({ stage, building: Boolean(build), selected, hot }) } : undefined,
    dispose() {
      stopBuild()
      camTween?.kill()
      gsap.killTweensOf([night, ...tiles, ...roads, ...marks])
      gsap.ticker.remove(tick)
      ro.disconnect()
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointerup', onUp)
      canvas.removeEventListener('pointercancel', onCancel)
      canvas.removeEventListener('pointerleave', onLeave)
      canvas.removeEventListener('webglcontextlost', onLost)
      disposeScene(scene)
      tex.dispose()
      key.shadow.map?.dispose()
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
