import * as THREE from 'three'
import { getSquadWorldPosition } from '../game/simulation'
import type { Battle, GameState, Province, Squad, Vec2 } from '../game/types'
import { TERRAIN_MODIFIERS } from '../game/units'

export type ScreenMarker = {
  id: string
  x: number
  y: number
  visible: boolean
}

export type ProjectedOverlayData = {
  provinces: Record<string, ScreenMarker>
  squads: Record<string, ScreenMarker>
  battles: Record<string, ScreenMarker>
}

export type SceneCallbacks = {
  onSelectProvince: (provinceId: string | null) => void
  onSelectSquad: (squadId: string, additive: boolean) => void
  onSelectBattle: (battleId: string) => void
  onOrderMove: (targetProvinceId: string) => void
  onHoverProvince: (provinceId: string | null) => void
  onProjectedUpdate: (data: ProjectedOverlayData) => void
}

export type SceneController = {
  syncState: (
    state: GameState,
    selectedProvinceId: string | null,
    selectedSquadIds: string[],
    selectedBattleId: string | null,
  ) => void
  focusPosition: (pos: Vec2) => void
  dispose: () => void
}

type ProvinceVisual = {
  group: THREE.Group
  mesh: THREE.Mesh
  material: THREE.MeshStandardMaterial
  borderLine: THREE.LineLoop
  borderMaterial: THREE.LineBasicMaterial
  flagMaterial: THREE.MeshStandardMaterial | null
}

type SquadVisual = {
  group: THREE.Group
  ring: THREE.Mesh
  ringMaterial: THREE.MeshBasicMaterial
  bannerMaterial: THREE.MeshStandardMaterial
  bodyGroup: THREE.Group
}

type BattleVisual = {
  group: THREE.Group
  ring: THREE.Mesh
  sparks: THREE.Mesh[]
}

const createSeededRng = (seed: number): (() => number) => {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

const blendColors = (hexA: string, hexB: string, weightB: number): THREE.Color => {
  const cA = new THREE.Color(hexA)
  const cB = new THREE.Color(hexB)
  return cA.lerp(cB, weightB)
}

const buildTree = (scale: number, rng: () => number): THREE.Group => {
  const tree = new THREE.Group()
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#5c4033', flatShading: true, roughness: 0.9 })
  const leafTone = rng() > 0.5 ? '#2d6a3e' : '#3d7c47'
  const leafMat = new THREE.MeshStandardMaterial({ color: leafTone, flatShading: true, roughness: 0.85 })

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.08 * scale, 0.28 * scale, 5), trunkMat)
  trunk.position.y = 0.14 * scale
  trunk.castShadow = true
  tree.add(trunk)

  const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.28 * scale, 0.55 * scale, 6), leafMat)
  cone1.position.y = 0.45 * scale
  cone1.castShadow = true
  tree.add(cone1)

  const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.2 * scale, 0.42 * scale, 6), leafMat)
  cone2.position.y = 0.72 * scale
  cone2.castShadow = true
  tree.add(cone2)

  return tree
}

const buildMountain = (scale: number): THREE.Group => {
  const peak = new THREE.Group()
  const rockMat = new THREE.MeshStandardMaterial({ color: '#6b7280', flatShading: true, roughness: 0.92 })
  const snowMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', flatShading: true, roughness: 0.75 })

  const base = new THREE.Mesh(new THREE.ConeGeometry(0.68 * scale, 1.35 * scale, 5), rockMat)
  base.position.y = 0.65 * scale
  base.castShadow = true
  base.receiveShadow = true
  peak.add(base)

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.26 * scale, 0.48 * scale, 5), snowMat)
  cap.position.y = 1.12 * scale
  peak.add(cap)

  return peak
}

const buildHill = (scale: number): THREE.Mesh => {
  const mat = new THREE.MeshStandardMaterial({ color: '#8f8459', flatShading: true, roughness: 0.9 })
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.55 * scale, 0), mat)
  mesh.scale.set(1.25, 0.48, 1.15)
  mesh.position.y = 0.12 * scale
  mesh.receiveShadow = true
  return mesh
}

const buildCitadel = (
  factionColor: string,
  isCapital: boolean,
): { group: THREE.Group; flagMaterial: THREE.MeshStandardMaterial } => {
  const group = new THREE.Group()
  const s = isCapital ? 1.15 : 0.85
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', flatShading: true, roughness: 0.8 })
  const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#64748b', flatShading: true, roughness: 0.85 })
  const roofMat = new THREE.MeshStandardMaterial({ color: '#475569', flatShading: true, roughness: 0.7 })
  const flagMaterial = new THREE.MeshStandardMaterial({
    color: factionColor,
    flatShading: true,
    roughness: 0.5,
    side: THREE.DoubleSide,
  })

  const keep = new THREE.Mesh(new THREE.BoxGeometry(0.75 * s, 0.75 * s, 0.75 * s), stoneMat)
  keep.position.y = 0.375 * s
  keep.castShadow = true
  keep.receiveShadow = true
  group.add(keep)

  const offsets = [
    [-0.36, -0.36],
    [0.36, -0.36],
    [-0.36, 0.36],
    [0.36, 0.36],
  ]
  for (const [ox, oz] of offsets) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.16 * s, 0.18 * s, 0.98 * s, 6), darkStoneMat)
    tower.position.set(ox * s, 0.49 * s, oz * s)
    tower.castShadow = true
    group.add(tower)

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.22 * s, 0.36 * s, 6), roofMat)
    roof.position.set(ox * s, 1.14 * s, oz * s)
    roof.castShadow = true
    group.add(roof)
  }

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 0.9 * s, 5), darkStoneMat)
  pole.position.set(0, 1.15 * s, 0)
  group.add(pole)

  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.45 * s, 0.24 * s, 0.03 * s), flagMaterial)
  flag.position.set(0.24 * s, 1.46 * s, 0)
  group.add(flag)

  return { group, flagMaterial }
}

const buildSquadMesh = (factionColor: string, secondaryColor: string): SquadVisual => {
  const group = new THREE.Group()
  const bodyGroup = new THREE.Group()
  group.add(bodyGroup)

  const ringMaterial = new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  })
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.56, 16), ringMaterial)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.04
  group.add(ring)

  const baseMat = new THREE.MeshStandardMaterial({ color: '#334155', flatShading: true, roughness: 0.7 })
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.14, 7), baseMat)
  pedestal.position.y = 0.07
  pedestal.castShadow = true
  bodyGroup.add(pedestal)

  const armorMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', flatShading: true, metalness: 0.35, roughness: 0.45 })
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.42, 6), armorMat)
  torso.position.y = 0.34
  torso.castShadow = true
  bodyGroup.add(torso)

  const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), armorMat)
  head.position.y = 0.66
  head.castShadow = true
  bodyGroup.add(head)

  const bannerMaterial = new THREE.MeshStandardMaterial({
    color: factionColor,
    flatShading: true,
    roughness: 0.45,
  })
  const shield = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.07), bannerMaterial)
  shield.position.set(0.18, 0.38, 0.14)
  shield.rotation.y = 0.4
  bodyGroup.add(shield)

  const poleMat = new THREE.MeshStandardMaterial({ color: '#78350f', flatShading: true })
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 5), poleMat)
  pole.position.set(-0.18, 0.62, -0.08)
  bodyGroup.add(pole)

  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.24, 0.03), bannerMaterial)
  pennant.position.set(0.04, 1.0, -0.08)
  bodyGroup.add(pennant)

  const trimMat = new THREE.MeshStandardMaterial({ color: secondaryColor, flatShading: true, metalness: 0.4 })
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), trimMat)
  finial.position.set(-0.18, 1.18, -0.08)
  bodyGroup.add(finial)

  return { group, ring, ringMaterial, bannerMaterial, bodyGroup }
}

const buildBattleMesh = (): BattleVisual => {
  const group = new THREE.Group()

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  })
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.45, 0.65, 6), ringMat)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.08
  group.add(ring)

  const sparks: THREE.Mesh[] = []
  const sparkColors = ['#f97316', '#facc15', '#ef4444', '#a855f7']
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: sparkColors[i % sparkColors.length] })
    const spark = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), mat)
    group.add(spark)
    sparks.push(spark)
  }

  return { group, ring, sparks }
}

const createProvinceExtrusion = (prov: Province): THREE.ExtrudeGeometry => {
  const shape = new THREE.Shape()
  prov.polygon.forEach((pt, idx) => {
    if (idx === 0) {
      shape.moveTo(pt.x, -pt.z)
    } else {
      shape.lineTo(pt.x, -pt.z)
    }
  })
  shape.closePath()

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: prov.elevation,
    bevelEnabled: true,
    bevelThickness: 0.06,
    bevelSize: 0.06,
    bevelSegments: 1,
  })
  geo.rotateX(-Math.PI / 2)
  return geo
}

const pointInsidePolygon = (pt: Vec2, poly: Vec2[]): boolean => {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x
    const zi = poly[i].z
    const xj = poly[j].x
    const zj = poly[j].z
    const intersect =
      zi > pt.z !== zj > pt.z && pt.x < ((xj - xi) * (pt.z - zi)) / (zj - zi + 1e-9) + xi
    if (intersect) inside = !inside
  }
  return inside
}

export const createSceneController = (
  container: HTMLElement,
  initialState: GameState,
  callbacks: SceneCallbacks,
): SceneController => {
  const scene = new THREE.Scene()
  scene.background = new THREE.Color('#0f2338')
  scene.fog = new THREE.FogExp2('#0f2338', 0.014)

  const camera = new THREE.PerspectiveCamera(
    44,
    Math.max(1, container.clientWidth) / Math.max(1, container.clientHeight),
    0.5,
    180,
  )

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setSize(container.clientWidth, container.clientHeight)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.12
  container.appendChild(renderer.domElement)

  const hemiLight = new THREE.HemisphereLight('#c7e2ff', '#2c3e50', 0.9)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight('#fff5dc', 1.45)
  sunLight.position.set(18, 28, 16)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.left = -24
  sunLight.shadow.camera.right = 24
  sunLight.shadow.camera.top = 20
  sunLight.shadow.camera.bottom = -20
  sunLight.shadow.camera.near = 5
  sunLight.shadow.camera.far = 75
  sunLight.shadow.bias = -0.0005
  scene.add(sunLight)

  const waterGeo = new THREE.PlaneGeometry(110, 85, 34, 26)
  waterGeo.rotateX(-Math.PI / 2)
  const waterBaseY = Float32Array.from(
    { length: waterGeo.attributes.position.count },
    (_, i) => waterGeo.attributes.position.getY(i),
  )
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#174263',
    flatShading: true,
    roughness: 0.45,
    metalness: 0.15,
  })
  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.position.y = 0.08
  waterMesh.receiveShadow = true
  scene.add(waterMesh)

  const provinceVisuals: Record<string, ProvinceVisual> = {}
  const provinceMeshes: THREE.Mesh[] = []

  const propRng = createSeededRng(4242)
  for (const prov of Object.values(initialState.provinces)) {
    const group = new THREE.Group()
    const geo = createProvinceExtrusion(prov)
    const ownerColor = initialState.factions[prov.ownerId].color
    const terrainColor = TERRAIN_MODIFIERS[prov.terrain].color
    const mat = new THREE.MeshStandardMaterial({
      color: blendColors(terrainColor, ownerColor, 0.44),
      flatShading: true,
      roughness: 0.82,
      metalness: 0.06,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.castShadow = true
    mesh.userData = { provinceId: prov.id }
    group.add(mesh)
    provinceMeshes.push(mesh)

    const borderPts = prov.polygon.map(
      (pt) => new THREE.Vector3(pt.x, prov.elevation + 0.075, pt.z),
    )
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts)
    const borderMat = new THREE.LineBasicMaterial({ color: '#1e293b', transparent: true, opacity: 0.72 })
    const borderLine = new THREE.LineLoop(borderGeo, borderMat)
    group.add(borderLine)

    let flagMaterial: THREE.MeshStandardMaterial | null = null
    const topY = prov.elevation + 0.05

    if (prov.terrain === 'citadel' || prov.isCapital) {
      const citadel = buildCitadel(ownerColor, prov.isCapital)
      citadel.group.position.set(prov.center.x, topY, prov.center.z)
      group.add(citadel.group)
      flagMaterial = citadel.flagMaterial
    } else if (prov.terrain === 'forest') {
      for (let t = 0; t < 7; t++) {
        const angle = (t / 7) * Math.PI * 2 + propRng() * 0.6
        const dist = 0.55 + propRng() * 1.3
        const candidate = {
          x: prov.center.x + Math.cos(angle) * dist,
          z: prov.center.z + Math.sin(angle) * dist,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const tree = buildTree(0.75 + propRng() * 0.45, propRng)
          tree.position.set(candidate.x, topY, candidate.z)
          group.add(tree)
        }
      }
    } else if (prov.terrain === 'mountains') {
      for (let m = 0; m < 4; m++) {
        const angle = (m / 4) * Math.PI * 2 + 0.3
        const dist = 0.45 + propRng() * 0.9
        const candidate = {
          x: prov.center.x + Math.cos(angle) * dist,
          z: prov.center.z + Math.sin(angle) * dist,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const peak = buildMountain(0.75 + propRng() * 0.45)
          peak.position.set(candidate.x, topY - 0.05, candidate.z)
          group.add(peak)
        }
      }
    } else if (prov.terrain === 'hills') {
      for (let h = 0; h < 3; h++) {
        const angle = (h / 3) * Math.PI * 2
        const dist = 0.75
        const candidate = {
          x: prov.center.x + Math.cos(angle) * dist,
          z: prov.center.z + Math.sin(angle) * dist,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const hill = buildHill(0.85 + propRng() * 0.35)
          hill.position.set(candidate.x, topY, candidate.z)
          group.add(hill)
        }
      }
    } else if (prov.terrain === 'plains') {
      for (let t = 0; t < 3; t++) {
        const angle = t * 2.1 + propRng()
        const candidate = {
          x: prov.center.x + Math.cos(angle) * 1.1,
          z: prov.center.z + Math.sin(angle) * 1.1,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const tree = buildTree(0.65, propRng)
          tree.position.set(candidate.x, topY, candidate.z)
          group.add(tree)
        }
      }
    }

    scene.add(group)
    provinceVisuals[prov.id] = {
      group,
      mesh,
      material: mat,
      borderLine,
      borderMaterial: borderMat,
      flagMaterial,
    }
  }

  const squadVisuals: Record<string, SquadVisual> = {}
  const battleVisuals: Record<string, BattleVisual> = {}
  const movementLinesGroup = new THREE.Group()
  scene.add(movementLinesGroup)

  let currentState = initialState
  let currentSelectedProv: string | null = null
  let currentSelectedSquads: string[] = []
  let currentSelectedBattle: string | null = null
  let hoveredProvId: string | null = null

  const cameraTarget = new THREE.Vector3(-4, 0, 2)
  let cameraDistance = 24
  let cameraAzimuth = 0
  const cameraPolar = 0.88

  const updateCameraTransform = () => {
    const x = cameraTarget.x + Math.sin(cameraAzimuth) * Math.sin(cameraPolar) * cameraDistance
    const y = Math.cos(cameraPolar) * cameraDistance
    const z = cameraTarget.z + Math.cos(cameraAzimuth) * Math.sin(cameraPolar) * cameraDistance
    camera.position.set(x, y, z)
    camera.lookAt(cameraTarget)
  }
  updateCameraTransform()

  const pressedKeys = new Set<string>()
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return
    pressedKeys.add(e.key.toLowerCase())
  }
  const onKeyUp = (e: KeyboardEvent) => {
    pressedKeys.delete(e.key.toLowerCase())
  }
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('keyup', onKeyUp)

  let isDragging = false
  let dragButton = -1
  let dragStartX = 0
  let dragStartY = 0
  let lastPointerX = 0
  let lastPointerY = 0
  let movedDuringDrag = false

  const raycaster = new THREE.Raycaster()
  const pointerNdc = new THREE.Vector2()

  const getPointerNdc = (clientX: number, clientY: number) => {
    const rect = renderer.domElement.getBoundingClientRect()
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1
  }

  const pickProvince = (clientX: number, clientY: number): string | null => {
    getPointerNdc(clientX, clientY)
    raycaster.setFromCamera(pointerNdc, camera)
    const hits = raycaster.intersectObjects(provinceMeshes, false)
    if (hits.length === 0) return null
    return (hits[0].object.userData.provinceId as string) ?? null
  }

  const pickSquad = (clientX: number, clientY: number): string | null => {
    getPointerNdc(clientX, clientY)
    raycaster.setFromCamera(pointerNdc, camera)
    const groups = Object.entries(squadVisuals).map(([id, v]) => {
      v.group.userData.squadId = id
      return v.group
    })
    const hits = raycaster.intersectObjects(groups, true)
    if (hits.length === 0) return null
    let obj: THREE.Object3D | null = hits[0].object
    while (obj) {
      if (typeof obj.userData.squadId === 'string') return obj.userData.squadId
      obj = obj.parent
    }
    return null
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.button === 1 || e.button === 2) {
      isDragging = true
      dragButton = e.button
      dragStartX = e.clientX
      dragStartY = e.clientY
      lastPointerX = e.clientX
      lastPointerY = e.clientY
      movedDuringDrag = false
    }
  }

  const onPointerMove = (e: PointerEvent) => {
    if (isDragging) {
      const dx = e.clientX - lastPointerX
      const dy = e.clientY - lastPointerY
      lastPointerX = e.clientX
      lastPointerY = e.clientY

      const totalDist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY)
      if (totalDist > 6) movedDuringDrag = true

      if (movedDuringDrag) {
        const panSpeed = cameraDistance * 0.00145
        const forwardX = -Math.sin(cameraAzimuth)
        const forwardZ = -Math.cos(cameraAzimuth)
        const rightX = Math.cos(cameraAzimuth)
        const rightZ = -Math.sin(cameraAzimuth)

        cameraTarget.x = THREE.MathUtils.clamp(
          cameraTarget.x - (rightX * dx - forwardX * dy) * panSpeed,
          -20,
          20,
        )
        cameraTarget.z = THREE.MathUtils.clamp(
          cameraTarget.z - (rightZ * dx - forwardZ * dy) * panSpeed,
          -14,
          14,
        )
      }
      return
    }

    const provId = pickProvince(e.clientX, e.clientY)
    if (provId !== hoveredProvId) {
      hoveredProvId = provId
      callbacks.onHoverProvince(provId)
      updateProvinceHighlights()
    }
  }

  const onPointerUp = (e: PointerEvent) => {
    if (e.button === 0) {
      const sqId = pickSquad(e.clientX, e.clientY)
      if (sqId) {
        callbacks.onSelectSquad(sqId, e.shiftKey)
        return
      }
      const provId = pickProvince(e.clientX, e.clientY)
      callbacks.onSelectProvince(provId)
      return
    }

    if (isDragging && e.button === dragButton) {
      isDragging = false
      if (e.button === 2 && !movedDuringDrag) {
        const provId = pickProvince(e.clientX, e.clientY)
        if (provId) {
          callbacks.onOrderMove(provId)
        }
      }
    }
  }

  const onContextMenu = (e: MouseEvent) => {
    e.preventDefault()
  }

  const onWheel = (e: WheelEvent) => {
    e.preventDefault()
    cameraDistance = THREE.MathUtils.clamp(cameraDistance + e.deltaY * 0.018, 10, 42)
  }

  renderer.domElement.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  renderer.domElement.addEventListener('contextmenu', onContextMenu)
  renderer.domElement.addEventListener('wheel', onWheel, { passive: false })

  const onResize = () => {
    const w = Math.max(1, container.clientWidth)
    const h = Math.max(1, container.clientHeight)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
    renderer.setSize(w, h)
  }
  window.addEventListener('resize', onResize)

  const getValidMoveTargets = (): Set<string> => {
    const valid = new Set<string>()
    for (const sqId of currentSelectedSquads) {
      const sq = currentState.squads[sqId]
      if (!sq || sq.factionId !== currentState.playerFactionId) continue
      if (sq.status === 'fighting' || sq.status === 'retreating') continue
      const prov = currentState.provinces[sq.provinceId]
      if (!prov) continue
      for (const nId of prov.neighbors) valid.add(nId)
    }
    return valid
  }

  const updateProvinceHighlights = () => {
    const validTargets = getValidMoveTargets()
    for (const prov of Object.values(currentState.provinces)) {
      const vis = provinceVisuals[prov.id]
      if (!vis) continue
      const ownerColor = currentState.factions[prov.ownerId].color
      const terrainColor = TERRAIN_MODIFIERS[prov.terrain].color
      const base = blendColors(terrainColor, ownerColor, 0.44)

      if (prov.id === currentSelectedProv) {
        base.lerp(new THREE.Color('#fef08a'), 0.25)
        vis.borderMaterial.color.set('#facc15')
        vis.borderMaterial.opacity = 1
      } else if (prov.id === hoveredProvId) {
        base.lerp(new THREE.Color('#ffffff'), 0.16)
        if (validTargets.has(prov.id)) {
          vis.borderMaterial.color.set(
            prov.ownerId === currentState.playerFactionId ? '#4ade80' : '#f87171',
          )
        } else {
          vis.borderMaterial.color.set('#e2e8f0')
        }
        vis.borderMaterial.opacity = 0.95
      } else if (validTargets.has(prov.id)) {
        base.lerp(
          new THREE.Color(prov.ownerId === currentState.playerFactionId ? '#22c55e' : '#ef4444'),
          0.16,
        )
        vis.borderMaterial.color.set(
          prov.ownerId === currentState.playerFactionId ? '#4ade80' : '#f87171',
        )
        vis.borderMaterial.opacity = 0.85
      } else {
        vis.borderMaterial.color.set('#1e293b')
        vis.borderMaterial.opacity = 0.65
      }

      vis.material.color.copy(base)
      if (vis.flagMaterial) {
        vis.flagMaterial.color.set(ownerColor)
      }
    }
  }

  const rebuildMovementArrows = () => {
    while (movementLinesGroup.children.length > 0) {
      const child = movementLinesGroup.children[0]
      movementLinesGroup.remove(child)
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose()
      }
    }

    for (const sq of Object.values(currentState.squads)) {
      if (!sq.movement) continue
      const fromProv = currentState.provinces[sq.movement.fromProvinceId]
      const toProv = currentState.provinces[sq.movement.toProvinceId]
      if (!fromProv || !toProv) continue

      const yFrom = fromProv.elevation + 0.22
      const yTo = toProv.elevation + 0.22
      const midX = (fromProv.center.x + toProv.center.x) * 0.5
      const midZ = (fromProv.center.z + toProv.center.z) * 0.5
      const midY = Math.max(yFrom, yTo) + 0.55

      const curve = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(fromProv.center.x, yFrom, fromProv.center.z),
        new THREE.Vector3(midX, midY, midZ),
        new THREE.Vector3(toProv.center.x, yTo, toProv.center.z),
      )

      const isAttack = toProv.ownerId !== sq.factionId && !sq.movement.isRetreat
      const lineColor = sq.movement.isRetreat
        ? '#94a3b8'
        : isAttack
          ? '#f97316'
          : '#38bdf8'

      const pts = curve.getPoints(20)
      const lineGeo = new THREE.BufferGeometry().setFromPoints(pts)
      const lineMat = new THREE.LineBasicMaterial({ color: lineColor })
      movementLinesGroup.add(new THREE.Line(lineGeo, lineMat))

      const tipPos = curve.getPoint(0.92)
      const tipDir = curve.getTangent(0.92)
      const arrowCone = new THREE.Mesh(
        new THREE.ConeGeometry(0.18, 0.42, 5),
        new THREE.MeshBasicMaterial({ color: lineColor }),
      )
      arrowCone.position.copy(tipPos)
      arrowCone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir.normalize())
      movementLinesGroup.add(arrowCone)

      if (isAttack && sq.status === 'moving') {
        const halfwayPos = curve.getPoint(0.5)
        const clashMarker = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.2, 0),
          new THREE.MeshBasicMaterial({ color: '#facc15' }),
        )
        clashMarker.position.copy(halfwayPos)
        movementLinesGroup.add(clashMarker)
      }
    }
  }

  const computeSquadOffset = (sq: Squad, allSquads: Squad[]): Vec2 => {
    if (sq.movement) return { x: 0, z: 0 }
    const sameProv = allSquads.filter((s) => !s.movement && s.provinceId === sq.provinceId)
    if (sameProv.length <= 1) return { x: 0.42, z: 0.42 }
    const idx = sameProv.findIndex((s) => s.id === sq.id)
    const angle = (idx / sameProv.length) * Math.PI * 2 + 0.5
    return { x: Math.cos(angle) * 0.78, z: Math.sin(angle) * 0.78 }
  }

  const syncVisualEntities = () => {
    const squadList = Object.values(currentState.squads)
    const activeSquadIds = new Set(squadList.map((s) => s.id))

    for (const id of Object.keys(squadVisuals)) {
      if (!activeSquadIds.has(id)) {
        scene.remove(squadVisuals[id].group)
        delete squadVisuals[id]
      }
    }

    for (const sq of squadList) {
      let vis = squadVisuals[sq.id]
      const faction = currentState.factions[sq.factionId]
      if (!vis) {
        vis = buildSquadMesh(faction.color, faction.secondaryColor)
        scene.add(vis.group)
        squadVisuals[sq.id] = vis
      }

      const pos = getSquadWorldPosition(sq, currentState.provinces)
      const offset = computeSquadOffset(sq, squadList)
      const fromProv = currentState.provinces[sq.movement?.fromProvinceId ?? sq.provinceId]
      const toProv = sq.movement ? currentState.provinces[sq.movement.toProvinceId] : fromProv
      const t = sq.movement ? sq.movement.progress : 0
      const elev =
        (fromProv?.elevation ?? 0.65) * (1 - t) + (toProv?.elevation ?? 0.65) * t + 0.08

      vis.group.position.set(pos.x + offset.x, elev, pos.z + offset.z)

      const isSelected = currentSelectedSquads.includes(sq.id)
      vis.ringMaterial.opacity = isSelected ? 0.95 : 0
      vis.ringMaterial.color.set(sq.factionId === currentState.playerFactionId ? '#facc15' : '#f87171')
    }

    const battleList = Object.values(currentState.battles)
    const activeBattleIds = new Set(battleList.map((b) => b.id))
    for (const id of Object.keys(battleVisuals)) {
      if (!activeBattleIds.has(id)) {
        scene.remove(battleVisuals[id].group)
        delete battleVisuals[id]
      }
    }

    for (const bat of battleList) {
      let vis = battleVisuals[bat.id]
      if (!vis) {
        vis = buildBattleMesh()
        scene.add(vis.group)
        battleVisuals[bat.id] = vis
      }
      const targetProv = currentState.provinces[bat.targetProvinceId]
      const y = (targetProv?.elevation ?? 0.8) + 0.16
      vis.group.position.set(bat.position.x, y, bat.position.z)
    }

    updateProvinceHighlights()
    rebuildMovementArrows()
  }

  const projectPoint = (worldVec: THREE.Vector3, width: number, height: number): { x: number; y: number; visible: boolean } => {
    const v = worldVec.clone().project(camera)
    const visible = v.z >= -1 && v.z <= 1
    return {
      x: (v.x * 0.5 + 0.5) * width,
      y: (-v.y * 0.5 + 0.5) * height,
      visible,
    }
  }

  const projVec = new THREE.Vector3()
  let rafId = 0
  let lastTime = performance.now()
  let elapsed = 0
  let frameCount = 0

  const animate = (now: number) => {
    rafId = requestAnimationFrame(animate)
    const dt = Math.min(0.05, (now - lastTime) / 1000)
    lastTime = now
    elapsed += dt
    frameCount += 1

    const panStep = cameraDistance * 0.72 * dt
    const forwardX = -Math.sin(cameraAzimuth)
    const forwardZ = -Math.cos(cameraAzimuth)
    const rightX = Math.cos(cameraAzimuth)
    const rightZ = -Math.sin(cameraAzimuth)

    if (pressedKeys.has('w') || pressedKeys.has('arrowup')) {
      cameraTarget.x += forwardX * panStep
      cameraTarget.z += forwardZ * panStep
    }
    if (pressedKeys.has('s') || pressedKeys.has('arrowdown')) {
      cameraTarget.x -= forwardX * panStep
      cameraTarget.z -= forwardZ * panStep
    }
    if (pressedKeys.has('a') || pressedKeys.has('arrowleft')) {
      cameraTarget.x -= rightX * panStep
      cameraTarget.z -= rightZ * panStep
    }
    if (pressedKeys.has('d') || pressedKeys.has('arrowright')) {
      cameraTarget.x += rightX * panStep
      cameraTarget.z += rightZ * panStep
    }
    if (pressedKeys.has('q')) cameraAzimuth -= 1.3 * dt
    if (pressedKeys.has('e')) cameraAzimuth += 1.3 * dt

    cameraTarget.x = THREE.MathUtils.clamp(cameraTarget.x, -20, 20)
    cameraTarget.z = THREE.MathUtils.clamp(cameraTarget.z, -14, 14)
    updateCameraTransform()

    const posAttr = waterGeo.attributes.position
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i)
      const z = posAttr.getZ(i)
      posAttr.setY(i, waterBaseY[i] + Math.sin(x * 0.25 + elapsed * 1.4) * 0.08 + Math.cos(z * 0.3 + elapsed * 1.1) * 0.07)
    }
    posAttr.needsUpdate = true

    for (const [id, vis] of Object.entries(squadVisuals)) {
      const sq = currentState.squads[id]
      if (!sq) continue
      if (sq.status === 'moving' || sq.status === 'retreating') {
        vis.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 8 + id.length)) * 0.14
      } else if (sq.status === 'fighting') {
        vis.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 14 + id.length)) * 0.1
        vis.bodyGroup.rotation.y = Math.sin(elapsed * 12) * 0.35
      } else {
        vis.bodyGroup.position.y = Math.sin(elapsed * 2 + id.length) * 0.02
        vis.bodyGroup.rotation.y = 0
      }
    }

    for (const [id, vis] of Object.entries(battleVisuals)) {
      vis.ring.rotation.z = elapsed * 2.2
      const scale = id === currentSelectedBattle ? 1.25 : 1 + Math.sin(elapsed * 6) * 0.1
      vis.ring.scale.set(scale, scale, 1)
      vis.sparks.forEach((sp, idx) => {
        const angle = elapsed * 3.5 + (idx / vis.sparks.length) * Math.PI * 2
        const r = 0.28 + Math.sin(elapsed * 5 + idx) * 0.14
        sp.position.set(Math.cos(angle) * r, 0.35 + ((elapsed * 1.2 + idx * 0.27) % 0.9), Math.sin(angle) * r)
        sp.rotation.y = elapsed * 4
      })
    }

    renderer.render(scene, camera)

    if (frameCount % 2 === 0) {
      const w = container.clientWidth
      const h = container.clientHeight
      const projectedProvs: Record<string, ScreenMarker> = {}
      const projectedSquads: Record<string, ScreenMarker> = {}
      const projectedBattles: Record<string, ScreenMarker> = {}

      for (const prov of Object.values(currentState.provinces)) {
        projVec.set(prov.center.x, prov.elevation + 0.18, prov.center.z)
        const p = projectPoint(projVec, w, h)
        projectedProvs[prov.id] = { id: prov.id, ...p }
      }

      for (const [id, vis] of Object.entries(squadVisuals)) {
        projVec.set(vis.group.position.x, vis.group.position.y + 1.35, vis.group.position.z)
        const p = projectPoint(projVec, w, h)
        projectedSquads[id] = { id, ...p }
      }

      for (const bat of Object.values(currentState.battles) as Battle[]) {
        const vis = battleVisuals[bat.id]
        if (!vis) continue
        projVec.set(vis.group.position.x, vis.group.position.y + 0.95, vis.group.position.z)
        const p = projectPoint(projVec, w, h)
        projectedBattles[bat.id] = { id: bat.id, ...p }
      }

      callbacks.onProjectedUpdate({
        provinces: projectedProvs,
        squads: projectedSquads,
        battles: projectedBattles,
      })
    }
  }

  syncVisualEntities()
  rafId = requestAnimationFrame(animate)

  return {
    syncState: (state, selectedProvinceId, selectedSquadIds, selectedBattleId) => {
      currentState = state
      currentSelectedProv = selectedProvinceId
      currentSelectedSquads = selectedSquadIds
      currentSelectedBattle = selectedBattleId
      syncVisualEntities()
    },
    focusPosition: (pos) => {
      cameraTarget.x = THREE.MathUtils.clamp(pos.x, -20, 20)
      cameraTarget.z = THREE.MathUtils.clamp(pos.z, -14, 14)
    },
    dispose: () => {
      cancelAnimationFrame(rafId)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('resize', onResize)
      renderer.domElement.removeEventListener('pointerdown', onPointerDown)
      renderer.domElement.removeEventListener('contextmenu', onContextMenu)
      renderer.domElement.removeEventListener('wheel', onWheel)
      renderer.dispose()
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement)
      }
    },
  }
}
