import { useEffect, useRef } from 'react'

/**
 * Live 3D reconciliation scene (Three.js, lazily loaded).
 *
 * Source A (left, blue) and Source B (right, green) record clusters stream
 * packets into a central decision core. Periodically two records are
 * "matched": a bright link flashes A → core → B and the core pulses.
 * Pointer parallax, slow drift, depth-of-field via fog + glow sprites.
 *
 * Performance contract: single WebGL canvas, instanced cluster nodes,
 * capped DPR, pauses off-screen/hidden, static frame under
 * prefers-reduced-motion, full disposal on unmount. If WebGL is
 * unavailable the CSS gradient behind it remains as the fallback.
 */
export default function NodeScene({ className = '' }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const mount = mountRef.current
    if (!mount) return
    let disposed = false
    let cleanup: (() => void) | undefined

    ;(async () => {
      const THREE = await import('three')
      if (disposed || !mountRef.current) return
      cleanup = initScene(THREE, mount)
    })().catch(() => {
      /* WebGL/three unavailable — gradient fallback stays */
    })

    return () => {
      disposed = true
      cleanup?.()
    }
  }, [])

  return <div ref={mountRef} className={`node-scene ${className}`} aria-hidden="true" />
}

type ThreeModule = typeof import('three')

function glowTexture(THREE: ThreeModule): import('three').Texture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.55)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const tex = new THREE.CanvasTexture(c)
  return tex
}

function initScene(THREE: ThreeModule, mount: HTMLDivElement): () => void {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  let renderer: import('three').WebGLRenderer
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' })
  } catch {
    return () => {}
  }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.15
  mount.appendChild(renderer.domElement)
  renderer.domElement.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;'

  const scene = new THREE.Scene()
  scene.fog = new THREE.Fog(0x060b16, 24, 54)

  const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 120)
  camera.position.set(0, 0.2, 25)
  camera.lookAt(0, 0.4, 0)

  const root = new THREE.Group()
  root.position.y = -2.4
  scene.add(root)

  // Lights (directional + ambient keep intensities predictable)
  scene.add(new THREE.AmbientLight(0x8fa5c8, 1.1))
  const key = new THREE.DirectionalLight(0xffffff, 1.6)
  key.position.set(6, 12, 8)
  scene.add(key)
  const fillA = new THREE.DirectionalLight(0x5ea2ff, 1.1)
  fillA.position.set(-12, 3, 6)
  scene.add(fillA)
  const fillB = new THREE.DirectionalLight(0x4ade80, 0.9)
  fillB.position.set(12, 3, 6)
  scene.add(fillB)

  const glowTex = glowTexture(THREE)

  // ---------- Decision core ----------
  const coreGroup = new THREE.Group()
  coreGroup.position.y = 0.35
  root.add(coreGroup)
  const coreSolid = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15, 1),
    new THREE.MeshStandardMaterial({
      color: 0x2f6bff, emissive: 0x1d4ed8, emissiveIntensity: 0.7,
      roughness: 0.22, metalness: 0.15, flatShading: true,
    }),
  )
  coreGroup.add(coreSolid)
  const coreWire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.62, 1),
    new THREE.MeshBasicMaterial({ color: 0x7db4ff, wireframe: true, transparent: true, opacity: 0.32 }),
  )
  coreGroup.add(coreWire)
  const coreRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.35, 0.028, 8, 90),
    new THREE.MeshBasicMaterial({ color: 0x9cc2ff, transparent: true, opacity: 0.55 }),
  )
  coreRing.rotation.x = Math.PI / 2.4
  coreGroup.add(coreRing)
  const coreGlow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color: 0x4f83ff, transparent: true, opacity: 0.5,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }))
  coreGlow.scale.set(7.5, 7.5, 1)
  coreGroup.add(coreGlow)

  const pulseRing = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.055, 8, 64),
    new THREE.MeshBasicMaterial({ color: 0x67e8a4, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  pulseRing.position.y = 0.35
  pulseRing.rotation.x = Math.PI / 2.3
  root.add(pulseRing)

  // ---------- Record clusters ----------
  type Cluster = {
    group: InstanceType<ThreeModule['Group']>
    mesh: InstanceType<ThreeModule['InstancedMesh']>
    base: Float32Array
    phase: Float32Array
    count: number
    side: 1 | -1
  }
  const clusters: Cluster[] = []

  function makeCluster(side: 1 | -1, color: number, count: number): Cluster {
    const group = new THREE.Group()
    root.add(group)
    const geo = new THREE.IcosahedronGeometry(0.3, 1)
    const mat = new THREE.MeshStandardMaterial({
      color, emissive: color, emissiveIntensity: 0.38, roughness: 0.32, metalness: 0.08, flatShading: true,
    })
    const mesh = new THREE.InstancedMesh(geo, mat, count)
    const base = new Float32Array(count * 3)
    const phase = new Float32Array(count)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const e = new THREE.Euler()
    for (let i = 0; i < count; i++) {
      // Flattened ellipsoid volume
      const u = Math.random() * Math.PI * 2
      const v = Math.acos(2 * Math.random() - 1)
      const r = Math.cbrt(Math.random())
      const x = r * Math.sin(v) * Math.cos(u) * 3.1
      const y = r * Math.sin(v) * Math.sin(u) * 2.1
      const z = r * Math.cos(v) * 1.6
      base[i * 3] = x; base[i * 3 + 1] = y; base[i * 3 + 2] = z
      phase[i] = Math.random() * Math.PI * 2
      e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3)
      q.setFromEuler(e)
      const s = 0.75 + Math.random() * 0.7
      m.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s))
      mesh.setMatrixAt(i, m)
    }
    mesh.instanceMatrix.needsUpdate = true
    group.add(mesh)

    // Intra-cluster links
    const pts: number[] = []
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const dx = base[i * 3] - base[j * 3]
        const dy = base[i * 3 + 1] - base[j * 3 + 1]
        const dz = base[i * 3 + 2] - base[j * 3 + 2]
        if (dx * dx + dy * dy + dz * dz < 4.6) {
          pts.push(base[i * 3], base[i * 3 + 1], base[i * 3 + 2], base[j * 3], base[j * 3 + 1], base[j * 3 + 2])
        }
      }
    }
    const linkGeo = new THREE.BufferGeometry()
    linkGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    const links = new THREE.LineSegments(linkGeo, new THREE.LineBasicMaterial({
      color, transparent: true, opacity: 0.3,
    }))
    group.add(links)

    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }))
    glow.scale.set(9, 6.5, 1)
    group.add(glow)

    const cluster: Cluster = { group, mesh, base, phase, count, side }
    clusters.push(cluster)
    return cluster
  }

  const NODE_COUNT = 26
  const clusterA = makeCluster(-1, 0x5ea2ff, NODE_COUNT)
  const clusterB = makeCluster(1, 0x4ade80, NODE_COUNT)

  // ---------- Starfield ----------
  {
    const n = 340
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const u = Math.random() * Math.PI * 2
      const v = Math.acos(2 * Math.random() - 1)
      const r = 30 + Math.random() * 16
      pos[i * 3] = r * Math.sin(v) * Math.cos(u)
      pos[i * 3 + 1] = r * Math.sin(v) * Math.sin(u) * 0.7
      pos[i * 3 + 2] = r * Math.cos(v) - 8
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const stars = new THREE.Points(g, new THREE.PointsMaterial({
      color: 0x9db8e8, size: 0.14, transparent: true, opacity: 0.75, sizeAttenuation: true, depthWrite: false,
    }))
    root.add(stars)
  }

  // ---------- Streams (curves + travelling packets) ----------
  type StreamCurve = { curve: import('three').QuadraticBezierCurve3 }
  const curves: StreamCurve[] = []
  const streamGroup = new THREE.Group()
  root.add(streamGroup)

  function buildStreams() {
    // Clear old
    while (streamGroup.children.length) {
      const child = streamGroup.children.pop()!
      streamGroup.remove(child)
      child.traverse((o: any) => {
        o.geometry?.dispose?.()
        if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((mm: any) => mm.dispose?.())
      })
    }
    curves.length = 0
    const spread = spreadX()
    const defs: Array<{ from: import('three').Vector3; color: number }> = []
    for (let i = 0; i < 3; i++) defs.push({ from: new THREE.Vector3(-spread, (i - 1) * 1.5, (i - 1) * 0.8), color: 0x5ea2ff })
    for (let i = 0; i < 3; i++) defs.push({ from: new THREE.Vector3(spread, (i - 1) * 1.5, (1 - i) * 0.8), color: 0x4ade80 })
    for (const d of defs) {
      const mid = d.from.clone().multiplyScalar(0.48)
      mid.y += d.from.y > 0 ? 1.6 : d.from.y < 0 ? -1.6 : 2.2
      mid.z += 1.2
      const curve = new THREE.QuadraticBezierCurve3(d.from.clone(), mid, new THREE.Vector3(0, 0.35, 0))
      curves.push({ curve })
      const pts = curve.getPoints(48)
      const g = new THREE.BufferGeometry().setFromPoints(pts)
      const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: d.color, transparent: true, opacity: 0.3 }))
      streamGroup.add(line)
    }
  }

  const PACKETS_PER_CURVE = 9
  const packetCount = PACKETS_PER_CURVE * 6
  const packetPos = new Float32Array(packetCount * 3)
  const packetCol = new Float32Array(packetCount * 3)
  const packetGeo = new THREE.BufferGeometry()
  packetGeo.setAttribute('position', new THREE.BufferAttribute(packetPos, 3))
  packetGeo.setAttribute('color', new THREE.BufferAttribute(packetCol, 3))
  const packets = new THREE.Points(packetGeo, new THREE.PointsMaterial({
    size: 0.85, map: glowTex, transparent: true, depthWrite: false,
    blending: THREE.AdditiveBlending, vertexColors: true, sizeAttenuation: true,
  }))
  root.add(packets)
  const packetT = new Float32Array(packetCount)
  const packetSpeed = new Float32Array(packetCount)
  for (let i = 0; i < packetCount; i++) {
    packetT[i] = Math.random()
    packetSpeed[i] = 0.10 + Math.random() * 0.14
  }

  // ---------- Match links ----------
  type MatchLink = { line: import('three').Line; life: number }
  const matchLinks: MatchLink[] = []
  for (let i = 0; i < 3; i++) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3))
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({
      color: 0x67e8a4, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    }))
    line.frustumCulled = false
    root.add(line)
    matchLinks.push({ line, life: 0 })
  }
  let corePulse = 0
  let nextMatchAt = 1.2

  function spreadX(): number {
    const w = mount.clientWidth || 1
    const h = mount.clientHeight || 1
    const aspect = w / h
    return aspect > 1.25 ? 11 : aspect > 0.85 ? 9 : 7.2
  }

  function layout() {
    const s = spreadX()
    clusterA.group.position.set(-s, 0.55, 0)
    clusterB.group.position.set(s, 0.55, 0)
    buildStreams()
  }

  function nodeWorldLocal(cluster: Cluster, index: number, t: number): import('three').Vector3 {
    // Current bobbed position in root(group)-local space (lines live in root space)
    const bx = cluster.base[index * 3] + Math.sin(t * 0.7 + cluster.phase[index]) * 0.09
    const by = cluster.base[index * 3 + 1] + Math.cos(t * 0.55 + cluster.phase[index] * 1.3) * 0.09
    const bz = cluster.base[index * 3 + 2] + Math.sin(t * 0.45 + cluster.phase[index] * 0.7) * 0.07
    return new THREE.Vector3(bx, by, bz).add(cluster.group.position)
  }

  function triggerMatch(t: number) {
    const link = matchLinks.find((l) => l.life <= 0) || matchLinks[0]
    const ia = Math.floor(Math.random() * clusterA.count)
    const ib = Math.floor(Math.random() * clusterB.count)
    const pa = nodeWorldLocal(clusterA, ia, t)
    const pb = nodeWorldLocal(clusterB, ib, t)
    const attr = link.line.geometry.getAttribute('position') as import('three').BufferAttribute
    attr.setXYZ(0, pa.x, pa.y, pa.z)
    attr.setXYZ(1, 0, 0.35, 0)
    attr.setXYZ(2, pb.x, pb.y, pb.z)
    attr.needsUpdate = true
    link.life = 1
    corePulse = 1
  }

  // ---------- Animation ----------
  const clock = new THREE.Clock(false)
  let raf = 0
  let running = false
  let inView = true
  let pointerX = 0
  let pointerY = 0
  let smoothX = 0
  let smoothY = 0
  const tmpM = new THREE.Matrix4()
  const tmpQ = new THREE.Quaternion()
  const tmpE = new THREE.Euler()
  const tmpS = new THREE.Vector3()
  const tmpV = new THREE.Vector3()

  function updateClusterInstances(t: number) {
    for (const c of clusters) {
      for (let i = 0; i < c.count; i++) {
        const p = nodeWorldLocal(c, i, t)
        const local = p.sub(c.group.position)
        tmpE.set(t * 0.15 + c.phase[i], c.phase[i] * 2, 0)
        tmpQ.setFromEuler(tmpE)
        const s = 0.9 + Math.sin(t * 0.8 + c.phase[i] * 3) * 0.12
        tmpS.set(s, s, s)
        tmpM.compose(local, tmpQ, tmpS)
        c.mesh.setMatrixAt(i, tmpM)
      }
      c.mesh.instanceMatrix.needsUpdate = true
    }
  }

  function updatePackets(t: number, dt: number) {
    let idx = 0
    for (let ci = 0; ci < curves.length; ci++) {
      const curve = curves[ci].curve
      const color = ci < 3 ? new THREE.Color(0x5ea2ff) : new THREE.Color(0x4ade80)
      for (let k = 0; k < PACKETS_PER_CURVE; k++, idx++) {
        packetT[idx] = (packetT[idx] + dt * packetSpeed[idx]) % 1
        curve.getPoint(packetT[idx], tmpV)
        packetPos[idx * 3] = tmpV.x
        packetPos[idx * 3 + 1] = tmpV.y
        packetPos[idx * 3 + 2] = tmpV.z
        const fade = Math.sin(packetT[idx] * Math.PI)
        packetCol[idx * 3] = color.r * fade
        packetCol[idx * 3 + 1] = color.g * fade
        packetCol[idx * 3 + 2] = color.b * fade
        void t
      }
    }
    ;(packetGeo.getAttribute('position') as import('three').BufferAttribute).needsUpdate = true
    ;(packetGeo.getAttribute('color') as import('three').BufferAttribute).needsUpdate = true
  }

  function frame(t: number, dt: number) {
    smoothX += (pointerX - smoothX) * 0.045
    smoothY += (pointerY - smoothY) * 0.045
    root.rotation.y = Math.sin(t * 0.06) * 0.07 + smoothX * 0.28
    root.rotation.x = smoothY * 0.16

    coreSolid.rotation.y += dt * 0.3
    coreSolid.rotation.x += dt * 0.11
    coreWire.rotation.y -= dt * 0.2
    coreWire.rotation.z += dt * 0.08
    coreRing.rotation.z += dt * 0.35
    coreRing.rotation.y += dt * 0.12

    corePulse *= Math.exp(-dt * 2.4)
    const cs = 1 + corePulse * 0.22
    coreGroup.scale.set(cs, cs, cs)
    ;(coreGlow.material as import('three').SpriteMaterial).opacity = 0.45 + corePulse * 0.35

    const ringMat = pulseRing.material as import('three').MeshBasicMaterial
    if (corePulse > 0.02) {
      const rp = 1 - corePulse
      pulseRing.scale.setScalar(1 + rp * 3.2)
      ringMat.opacity = corePulse * 0.55
      pulseRing.visible = true
    } else {
      ringMat.opacity = 0
      pulseRing.visible = false
    }

    if (t > nextMatchAt) {
      triggerMatch(t)
      nextMatchAt = t + 1.5 + Math.random() * 1.1
    }
    for (const link of matchLinks) {
      if (link.life > 0) {
        link.life = Math.max(0, link.life - dt / 1.35)
        ;(link.line.material as import('three').LineBasicMaterial).opacity = link.life * 0.9
      } else {
        ;(link.line.material as import('three').LineBasicMaterial).opacity = 0
      }
    }

    updateClusterInstances(t)
    updatePackets(t, dt)
    renderer.render(scene, camera)
  }

  function loop() {
    if (!running) return
    const dt = Math.min(clock.getDelta(), 0.05)
    frame(clock.elapsedTime, dt)
    raf = requestAnimationFrame(loop)
  }

  function start() {
    if (running || reducedMotion) return
    running = true
    clock.start()
    raf = requestAnimationFrame(loop)
  }

  function stop() {
    running = false
    cancelAnimationFrame(raf)
  }

  function resize() {
    const w = mount.clientWidth
    const h = mount.clientHeight
    if (w < 10 || h < 10) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    layout()
    if (reducedMotion) {
      updateClusterInstances(0.8)
      updatePackets(0.8, 0)
      renderer.render(scene, camera)
    }
  }

  const ro = new ResizeObserver(resize)
  ro.observe(mount)

  const io = new IntersectionObserver(
    (entries) => {
      inView = entries[0]?.isIntersecting ?? true
      if (inView && !document.hidden) start()
      else stop()
    },
    { threshold: 0.02 },
  )
  io.observe(mount)

  const onVisibility = () => {
    if (document.hidden) stop()
    else if (inView) start()
  }
  document.addEventListener('visibilitychange', onVisibility)

  const onPointer = (e: PointerEvent) => {
    pointerX = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1
    pointerY = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1
  }
  if (!reducedMotion) window.addEventListener('pointermove', onPointer, { passive: true })

  resize()
  if (reducedMotion) {
    updateClusterInstances(0.8)
    updatePackets(0.8, 0)
    renderer.render(scene, camera)
  } else {
    start()
  }

  return () => {
    stop()
    ro.disconnect()
    io.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pointermove', onPointer)
    scene.traverse((o: any) => {
      o.geometry?.dispose?.()
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((mm: any) => mm.dispose?.())
    })
    glowTex.dispose()
    renderer.dispose()
    if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement)
  }
}
