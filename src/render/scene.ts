import * as THREE from 'three'
import { getSquadWorldPosition } from '../game/simulation'
import type { Battle, GameState, MapMode, Province, Squad, UnitTypeId, Vec2 } from '../game/types'
import { TERRAIN_MODIFIERS, UNIT_TYPE_LIST } from '../game/units'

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
    mapMode: MapMode,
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
  bodyGroup: THREE.Group
  dominantUnit: UnitTypeId
}

type BattleVisual = {
  group: THREE.Group
  ring: THREE.Mesh
  innerRing: THREE.Mesh
  projectiles: THREE.Mesh[]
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

const getDominantUnit = (sq: Squad): UnitTypeId => {
  const priority: UnitTypeId[] = ['knights', 'mages', 'paladins', 'siege', 'archers', 'footmen']
  let best: UnitTypeId = 'footmen'
  let bestCount = -1
  for (const u of priority) {
    const c = sq.unitCounts[u] ?? 0
    if (c > bestCount) {
      bestCount = c
      best = u
    }
  }
  if (bestCount <= 0) {
    for (const u of UNIT_TYPE_LIST) {
      if ((sq.unitCounts[u] ?? 0) > 0) return u
    }
  }
  return best
}

const buildTree = (scale: number, rng: () => number): THREE.Group => {
  const tree = new THREE.Group()
  const trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4423', flatShading: true, roughness: 0.9 })
  const leafPalette = ['#2d6a3e', '#3a7d44', '#4d8b31']
  const leafTone = leafPalette[Math.floor(rng() * leafPalette.length)]
  const leafMat = new THREE.MeshStandardMaterial({ color: leafTone, flatShading: true, roughness: 0.82 })

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05 * scale, 0.08 * scale, 0.3 * scale, 5), trunkMat)
  trunk.position.y = 0.15 * scale
  trunk.castShadow = true
  tree.add(trunk)

  const cone1 = new THREE.Mesh(new THREE.ConeGeometry(0.3 * scale, 0.56 * scale, 6), leafMat)
  cone1.position.y = 0.46 * scale
  cone1.castShadow = true
  tree.add(cone1)

  const cone2 = new THREE.Mesh(new THREE.ConeGeometry(0.21 * scale, 0.44 * scale, 6), leafMat)
  cone2.position.y = 0.74 * scale
  cone2.castShadow = true
  tree.add(cone2)

  return tree
}

const buildCottage = (scale: number): THREE.Group => {
  const group = new THREE.Group()
  const wallMat = new THREE.MeshStandardMaterial({ color: '#e7dec8', flatShading: true, roughness: 0.88 })
  const roofMat = new THREE.MeshStandardMaterial({ color: '#a84a2d', flatShading: true, roughness: 0.8 })

  const walls = new THREE.Mesh(new THREE.BoxGeometry(0.34 * scale, 0.24 * scale, 0.28 * scale), wallMat)
  walls.position.y = 0.12 * scale
  walls.castShadow = true
  group.add(walls)

  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.28 * scale, 0.24 * scale, 4), roofMat)
  roof.position.y = 0.34 * scale
  roof.rotation.y = Math.PI / 4
  roof.castShadow = true
  group.add(roof)

  return group
}

const buildMountain = (scale: number): THREE.Group => {
  const peak = new THREE.Group()
  const rockMat = new THREE.MeshStandardMaterial({ color: '#6b7280', flatShading: true, roughness: 0.92 })
  const snowMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', flatShading: true, roughness: 0.7 })

  const base = new THREE.Mesh(new THREE.ConeGeometry(0.72 * scale, 1.45 * scale, 5), rockMat)
  base.position.y = 0.7 * scale
  base.castShadow = true
  base.receiveShadow = true
  peak.add(base)

  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.29 * scale, 0.52 * scale, 5), snowMat)
  cap.position.y = 1.2 * scale
  peak.add(cap)

  return peak
}

const buildHill = (scale: number): THREE.Mesh => {
  const mat = new THREE.MeshStandardMaterial({ color: '#9c8f5e', flatShading: true, roughness: 0.88 })
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58 * scale, 0), mat)
  mesh.scale.set(1.3, 0.45, 1.15)
  mesh.position.y = 0.12 * scale
  mesh.receiveShadow = true
  return mesh
}

const buildMarshPool = (scale: number): THREE.Group => {
  const group = new THREE.Group()
  const poolMat = new THREE.MeshStandardMaterial({
    color: '#2c5e58',
    flatShading: true,
    roughness: 0.25,
    metalness: 0.2,
  })
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(0.45 * scale, 0.48 * scale, 0.04, 7), poolMat)
  pool.position.y = 0.02
  group.add(pool)

  const rockMat = new THREE.MeshStandardMaterial({ color: '#5b6469', flatShading: true })
  const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14 * scale, 0), rockMat)
  rock.position.set(0.25 * scale, 0.08 * scale, 0.1 * scale)
  group.add(rock)

  return group
}

const buildCitadel = (
  factionColor: string,
  isCapital: boolean,
): { group: THREE.Group; flagMaterial: THREE.MeshStandardMaterial } => {
  const group = new THREE.Group()
  const s = isCapital ? 1.2 : 0.88
  const stoneMat = new THREE.MeshStandardMaterial({ color: '#d8dee9', flatShading: true, roughness: 0.78 })
  const darkStoneMat = new THREE.MeshStandardMaterial({ color: '#64748b', flatShading: true, roughness: 0.85 })
  const roofMat = new THREE.MeshStandardMaterial({ color: '#334155', flatShading: true, roughness: 0.65 })
  const flagMaterial = new THREE.MeshStandardMaterial({
    color: factionColor,
    flatShading: true,
    roughness: 0.45,
    side: THREE.DoubleSide,
  })

  const keep = new THREE.Mesh(new THREE.BoxGeometry(0.78 * s, 0.78 * s, 0.78 * s), stoneMat)
  keep.position.y = 0.39 * s
  keep.castShadow = true
  keep.receiveShadow = true
  group.add(keep)

  const offsets = [
    [-0.38, -0.38],
    [0.38, -0.38],
    [-0.38, 0.38],
    [0.38, 0.38],
  ]
  for (const [ox, oz] of offsets) {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * s, 0.19 * s, 1.02 * s, 6), darkStoneMat)
    tower.position.set(ox * s, 0.51 * s, oz * s)
    tower.castShadow = true
    group.add(tower)

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.23 * s, 0.38 * s, 6), roofMat)
    roof.position.set(ox * s, 1.18 * s, oz * s)
    roof.castShadow = true
    group.add(roof)
  }

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 0.98 * s, 5), darkStoneMat)
  pole.position.set(0, 1.2 * s, 0)
  group.add(pole)

  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.48 * s, 0.25 * s, 0.03 * s), flagMaterial)
  flag.position.set(0.25 * s, 1.54 * s, 0)
  group.add(flag)

  return { group, flagMaterial }
}

const buildCloud = (rng: () => number): THREE.Group => {
  const cloud = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    flatShading: true,
    transparent: true,
    opacity: 0.78,
    roughness: 1,
  })
  const puffs = 3 + Math.floor(rng() * 3)
  for (let i = 0; i < puffs; i++) {
    const r = 0.7 + rng() * 0.65
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat)
    puff.position.set((i - puffs / 2) * 0.9, (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.6)
    puff.scale.set(1.2, 0.62, 1.0)
    cloud.add(puff)
  }
  return cloud
}

const buildSquadMesh = (
  factionColor: string,
  secondaryColor: string,
  dominantUnit: UnitTypeId,
): SquadVisual => {
  const group = new THREE.Group()
  const bodyGroup = new THREE.Group()
  group.add(bodyGroup)

  const ringMaterial = new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
  })
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.46, 0.62, 18), ringMaterial)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.04
  group.add(ring)

  const baseMat = new THREE.MeshStandardMaterial({ color: '#1e293b', flatShading: true, roughness: 0.7 })
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.42, 0.14, 7), baseMat)
  pedestal.position.y = 0.07
  pedestal.castShadow = true
  bodyGroup.add(pedestal)

  const armorMat = new THREE.MeshStandardMaterial({ color: '#dbe4ee', flatShading: true, metalness: 0.38, roughness: 0.42 })
  const bannerMat = new THREE.MeshStandardMaterial({ color: factionColor, flatShading: true, roughness: 0.45 })
  const trimMat = new THREE.MeshStandardMaterial({ color: secondaryColor, flatShading: true, metalness: 0.45, roughness: 0.35 })
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7c4a21', flatShading: true, roughness: 0.85 })

  if (dominantUnit === 'knights') {
    const horseMat = new THREE.MeshStandardMaterial({ color: '#6b4423', flatShading: true, roughness: 0.8 })
    const horseBody = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.24, 0.54), horseMat)
    horseBody.position.set(0, 0.34, 0)
    horseBody.castShadow = true
    bodyGroup.add(horseBody)

    const horseNeck = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.28, 0.16), horseMat)
    horseNeck.position.set(0, 0.5, 0.24)
    horseNeck.rotation.x = 0.35
    bodyGroup.add(horseNeck)

    const caparison = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, 0.42), bannerMat)
    caparison.position.set(0, 0.33, -0.02)
    bodyGroup.add(caparison)

    const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.34, 6), armorMat)
    rider.position.set(0, 0.62, -0.02)
    rider.castShadow = true
    bodyGroup.add(rider)

    const helm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), armorMat)
    helm.position.set(0, 0.86, -0.02)
    bodyGroup.add(helm)

    const lance = new THREE.Mesh(new THREE.ConeGeometry(0.04, 1.05, 5), trimMat)
    lance.position.set(0.18, 0.72, 0.24)
    lance.rotation.x = Math.PI / 3
    bodyGroup.add(lance)
  } else if (dominantUnit === 'mages') {
    const robeMat = new THREE.MeshStandardMaterial({ color: '#581c87', flatShading: true, roughness: 0.7 })
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.62, 6), robeMat)
    robe.position.y = 0.44
    robe.castShadow = true
    bodyGroup.add(robe)

    const cloakTrim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.19, 0.22, 6), bannerMat)
    cloakTrim.position.y = 0.42
    bodyGroup.add(cloakTrim)

    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 6), robeMat)
    hat.position.y = 0.92
    hat.rotation.z = -0.15
    bodyGroup.add(hat)

    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.95, 5), woodMat)
    staff.position.set(0.22, 0.6, 0.08)
    bodyGroup.add(staff)

    const crystalMat = new THREE.MeshBasicMaterial({ color: '#c084fc' })
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), crystalMat)
    crystal.position.set(0.22, 1.12, 0.08)
    bodyGroup.add(crystal)
  } else if (dominantUnit === 'paladins') {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.48, 6), armorMat)
    torso.position.y = 0.38
    torso.castShadow = true
    bodyGroup.add(torso)

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), armorMat)
    head.position.y = 0.72
    bodyGroup.add(head)

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.025, 5, 12), trimMat)
    halo.position.set(0, 0.92, 0)
    halo.rotation.x = Math.PI / 2
    bodyGroup.add(halo)

    const towerShield = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 0.07), bannerMat)
    towerShield.position.set(0.2, 0.44, 0.16)
    towerShield.rotation.y = 0.35
    bodyGroup.add(towerShield)
  } else if (dominantUnit === 'siege') {
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.56), woodMat)
    frameL.position.set(-0.2, 0.36, 0)
    bodyGroup.add(frameL)

    const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.52, 0.56), woodMat)
    frameR.position.set(0.2, 0.36, 0)
    bodyGroup.add(frameR)

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.92), woodMat)
    arm.position.set(0, 0.64, 0.05)
    arm.rotation.x = -0.45
    bodyGroup.add(arm)

    const banner = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.04), bannerMat)
    banner.position.set(0, 0.34, 0.28)
    bodyGroup.add(banner)
  } else {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.44, 6), armorMat)
    torso.position.y = 0.35
    torso.castShadow = true
    bodyGroup.add(torso)

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.14, 0), armorMat)
    head.position.y = 0.68
    head.castShadow = true
    bodyGroup.add(head)

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.07), bannerMat)
    shield.position.set(0.19, 0.4, 0.14)
    shield.rotation.y = 0.4
    bodyGroup.add(shield)
  }

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.12, 5), woodMat)
  pole.position.set(-0.22, 0.64, -0.1)
  bodyGroup.add(pole)

  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.24, 0.03), bannerMat)
  pennant.position.set(0.0, 1.04, -0.1)
  bodyGroup.add(pennant)

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), trimMat)
  finial.position.set(-0.22, 1.24, -0.1)
  bodyGroup.add(finial)

  return { group, ring, ringMaterial, bodyGroup, dominantUnit }
}

const buildBattleMesh = (): BattleVisual => {
  const group = new THREE.Group()

  const ringMat = new THREE.MeshBasicMaterial({
    color: '#ef4444',
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
  })
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.52, 0.72, 6), ringMat)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.08
  group.add(ring)

  const innerRingMat = new THREE.MeshBasicMaterial({
    color: '#facc15',
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
  })
  const innerRing = new THREE.Mesh(new THREE.RingGeometry(0.24, 0.34, 6), innerRingMat)
  innerRing.rotation.x = -Math.PI / 2
  innerRing.position.y = 0.1
  group.add(innerRing)

  const projectiles: THREE.Mesh[] = []
  const projColors = ['#38bdf8', '#c084fc', '#f97316', '#facc15']
  for (let i = 0; i < 4; i++) {
    const pMat = new THREE.MeshBasicMaterial({ color: projColors[i % projColors.length] })
    const bolt = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), pMat)
    group.add(bolt)
    projectiles.push(bolt)
  }

  const sparks: THREE.Mesh[] = []
  const sparkColors = ['#f97316', '#facc15', '#ef4444', '#a855f7']
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({ color: sparkColors[i % sparkColors.length] })
    const spark = new THREE.Mesh(new THREE.TetrahedronGeometry(0.1, 0), mat)
    group.add(spark)
    sparks.push(spark)
  }

  return { group, ring, innerRing, projectiles, sparks }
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
    bevelThickness: 0.07,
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
  scene.background = new THREE.Color('#132c47')
  scene.fog = new THREE.FogExp2('#132c47', 0.0115)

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
  renderer.toneMappingExposure = 1.15
  container.appendChild(renderer.domElement)

  const hemiLight = new THREE.HemisphereLight('#dbeafe', '#2c3e50', 0.95)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight('#fff0cc', 1.55)
  sunLight.position.set(19, 29, 17)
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

  const rimLight = new THREE.DirectionalLight('#93c5fd', 0.45)
  rimLight.position.set(-18, 12, -16)
  scene.add(rimLight)

  const waterGeo = new THREE.PlaneGeometry(120, 90, 38, 28)
  waterGeo.rotateX(-Math.PI / 2)
  const waterBaseY = Float32Array.from(
    { length: waterGeo.attributes.position.count },
    (_, i) => waterGeo.attributes.position.getY(i),
  )
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#1b557a',
    flatShading: true,
    roughness: 0.38,
    metalness: 0.18,
  })
  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.position.y = 0.08
  waterMesh.receiveShadow = true
  scene.add(waterMesh)

  const cloudRng = createSeededRng(777)
  const clouds: Array<{ group: THREE.Group; speed: number }> = []
  for (let i = 0; i < 8; i++) {
    const c = buildCloud(cloudRng)
    c.position.set((cloudRng() - 0.5) * 44, 6.2 + cloudRng() * 2.5, (cloudRng() - 0.5) * 28)
    scene.add(c)
    clouds.push({ group: c, speed: 0.25 + cloudRng() * 0.22 })
  }

  const provinceVisuals: Record<string, ProvinceVisual> = {}
  const provinceMeshes: THREE.Mesh[] = []

  const propRng = createSeededRng(4242)
  for (const prov of Object.values(initialState.provinces)) {
    const group = new THREE.Group()
    const geo = createProvinceExtrusion(prov)
    const ownerColor = initialState.factions[prov.ownerId].color
    const terrainColor = TERRAIN_MODIFIERS[prov.terrain].color
    const mat = new THREE.MeshStandardMaterial({
      color: blendColors(terrainColor, ownerColor, 0.28),
      flatShading: true,
      roughness: 0.82,
      metalness: 0.05,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.castShadow = true
    mesh.userData = { provinceId: prov.id }
    group.add(mesh)
    provinceMeshes.push(mesh)

    const borderPts = prov.polygon.map(
      (pt) => new THREE.Vector3(pt.x, prov.elevation + 0.085, pt.z),
    )
    const borderGeo = new THREE.BufferGeometry().setFromPoints(borderPts)
    const borderMat = new THREE.LineBasicMaterial({
      color: ownerColor,
      transparent: true,
      opacity: 0.85,
    })
    const borderLine = new THREE.LineLoop(borderGeo, borderMat)
    group.add(borderLine)

    let flagMaterial: THREE.MeshStandardMaterial | null = null
    const topY = prov.elevation + 0.06

    if (prov.terrain === 'citadel' || prov.isCapital) {
      const citadel = buildCitadel(ownerColor, prov.isCapital)
      citadel.group.position.set(prov.center.x, topY, prov.center.z)
      group.add(citadel.group)
      flagMaterial = citadel.flagMaterial
    } else if (prov.terrain === 'forest') {
      for (let t = 0; t < 8; t++) {
        const angle = (t / 8) * Math.PI * 2 + propRng() * 0.6
        const dist = 0.55 + propRng() * 1.35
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
          const peak = buildMountain(0.78 + propRng() * 0.45)
          peak.position.set(candidate.x, topY - 0.05, candidate.z)
          group.add(peak)
        }
      }
    } else if (prov.terrain === 'hills') {
      for (let h = 0; h < 3; h++) {
        const angle = (h / 3) * Math.PI * 2
        const dist = 0.78
        const candidate = {
          x: prov.center.x + Math.cos(angle) * dist,
          z: prov.center.z + Math.sin(angle) * dist,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const hill = buildHill(0.88 + propRng() * 0.35)
          hill.position.set(candidate.x, topY, candidate.z)
          group.add(hill)
        }
      }
    } else if (prov.terrain === 'marsh') {
      for (let p = 0; p < 3; p++) {
        const angle = p * 2.1 + propRng()
        const candidate = {
          x: prov.center.x + Math.cos(angle) * 0.9,
          z: prov.center.z + Math.sin(angle) * 0.9,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const pool = buildMarshPool(0.85 + propRng() * 0.35)
          pool.position.set(candidate.x, topY, candidate.z)
          group.add(pool)
        }
      }
    } else if (prov.terrain === 'plains') {
      for (let c = 0; c < 2; c++) {
        const angle = c * 2.8 + 0.4
        const candidate = {
          x: prov.center.x + Math.cos(angle) * 0.85,
          z: prov.center.z + Math.sin(angle) * 0.85,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const cottage = buildCottage(0.95)
          cottage.position.set(candidate.x, topY, candidate.z)
          cottage.rotation.y = propRng() * Math.PI
          group.add(cottage)
        }
      }
      for (let t = 0; t < 2; t++) {
        const angle = t * 3.1 + 1.5
        const candidate = {
          x: prov.center.x + Math.cos(angle) * 1.2,
          z: prov.center.z + Math.sin(angle) * 1.2,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const tree = buildTree(0.68, propRng)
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
  let currentMapMode: MapMode = 'political'
  let hoveredProvId: string | null = null

  const cameraTarget = new THREE.Vector3(0, 0, 0)
  let cameraDistance = 26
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
      if (e.target !== renderer.domElement) return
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

  const hasMovableSelection = (): boolean =>
    currentSelectedSquads.some((id) => {
      const sq = currentState.squads[id]
      return sq && sq.factionId === currentState.playerFactionId && sq.status !== 'fighting' && sq.status !== 'retreating'
    })

  const updateProvinceHighlights = () => {
    const canOrder = hasMovableSelection()
    for (const prov of Object.values(currentState.provinces)) {
      const vis = provinceVisuals[prov.id]
      if (!vis) continue
      const ownerColor = currentState.factions[prov.ownerId].color
      const terrainColor = TERRAIN_MODIFIERS[prov.terrain].color
      const base =
        currentMapMode === 'political'
          ? blendColors(ownerColor, '#1e293b', 0.14)
          : new THREE.Color(terrainColor)

      if (prov.id === currentSelectedProv) {
        base.lerp(new THREE.Color('#fef08a'), 0.24)
        vis.borderMaterial.color.set('#facc15')
        vis.borderMaterial.opacity = 1
      } else if (prov.id === hoveredProvId) {
        base.lerp(new THREE.Color('#ffffff'), 0.18)
        if (canOrder) {
          vis.borderMaterial.color.set(
            prov.ownerId === currentState.playerFactionId ? '#4ade80' : '#f87171',
          )
        } else {
          vis.borderMaterial.color.set('#f8fafc')
        }
        vis.borderMaterial.opacity = 1
      } else if (currentMapMode === 'political') {
        vis.borderMaterial.color.set('#0f172a')
        vis.borderMaterial.opacity = 0.72
      } else {
        vis.borderMaterial.color.set(ownerColor)
        vis.borderMaterial.opacity = 0.92
      }

      vis.material.color.copy(base)
      if (vis.flagMaterial) {
        vis.flagMaterial.color.set(ownerColor)
      }
    }
  }

  const addRouteSegment = (
    fromProv: Province,
    toProv: Province,
    color: string,
    showClashDiamond: boolean,
  ) => {
    const yFrom = fromProv.elevation + 0.24
    const yTo = toProv.elevation + 0.24
    const midX = (fromProv.center.x + toProv.center.x) * 0.5
    const midZ = (fromProv.center.z + toProv.center.z) * 0.5
    const midY = Math.max(yFrom, yTo) + 0.55

    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(fromProv.center.x, yFrom, fromProv.center.z),
      new THREE.Vector3(midX, midY, midZ),
      new THREE.Vector3(toProv.center.x, yTo, toProv.center.z),
    )

    const pts = curve.getPoints(20)
    const lineGeo = new THREE.BufferGeometry().setFromPoints(pts)
    const lineMat = new THREE.LineBasicMaterial({ color })
    movementLinesGroup.add(new THREE.Line(lineGeo, lineMat))

    const tipPos = curve.getPoint(0.9)
    const tipDir = curve.getTangent(0.9)
    const arrowCone = new THREE.Mesh(
      new THREE.ConeGeometry(0.18, 0.42, 5),
      new THREE.MeshBasicMaterial({ color }),
    )
    arrowCone.position.copy(tipPos)
    arrowCone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), tipDir.normalize())
    movementLinesGroup.add(arrowCone)

    if (showClashDiamond) {
      const halfwayPos = curve.getPoint(0.5)
      const clashMarker = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.22, 0),
        new THREE.MeshBasicMaterial({ color: '#facc15' }),
      )
      clashMarker.position.copy(halfwayPos)
      movementLinesGroup.add(clashMarker)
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

      const isAttack = toProv.ownerId !== sq.factionId && !sq.movement.isRetreat
      const lineColor = sq.movement.isRetreat
        ? '#94a3b8'
        : isAttack
          ? '#f97316'
          : '#38bdf8'

      addRouteSegment(fromProv, toProv, lineColor, isAttack && sq.status === 'moving')

      if (sq.factionId === currentState.playerFactionId) {
        let cursor = toProv
        for (const nextId of sq.movement.queuedPath) {
          const nextProv = currentState.provinces[nextId]
          if (!nextProv) break
          const segColor = nextProv.ownerId !== sq.factionId ? '#fb923c' : '#7dd3fc'
          addRouteSegment(cursor, nextProv, segColor, false)
          cursor = nextProv
        }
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
      const dom = getDominantUnit(sq)
      if (!vis || vis.dominantUnit !== dom) {
        if (vis) scene.remove(vis.group)
        vis = buildSquadMesh(faction.color, faction.secondaryColor, dom)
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

      if (sq.movement && fromProv && toProv) {
        const dx = toProv.center.x - fromProv.center.x
        const dz = toProv.center.z - fromProv.center.z
        const dir = sq.movement.isReversing ? -1 : 1
        vis.bodyGroup.rotation.y = Math.atan2(dx * dir, dz * dir)
      }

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

    for (const c of clouds) {
      c.group.position.x += c.speed * dt
      if (c.group.position.x > 28) c.group.position.x = -28
    }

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
        vis.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 15 + id.length)) * 0.12
        vis.bodyGroup.position.z = Math.sin(elapsed * 12 + id.length) * 0.12
      } else {
        vis.bodyGroup.position.y = Math.sin(elapsed * 2 + id.length) * 0.025
        vis.bodyGroup.position.z = 0
      }
    }

    for (const [id, vis] of Object.entries(battleVisuals)) {
      vis.ring.rotation.z = elapsed * 2.2
      vis.innerRing.rotation.z = -elapsed * 3.4
      const scale = id === currentSelectedBattle ? 1.25 : 1 + Math.sin(elapsed * 6) * 0.1
      vis.ring.scale.set(scale, scale, 1)

      vis.projectiles.forEach((bolt, idx) => {
        const cycle = (elapsed * 1.6 + idx * 0.25) % 1
        const dir = idx % 2 === 0 ? 1 : -1
        const x = (cycle - 0.5) * 1.6 * dir
        const y = 0.25 + Math.sin(cycle * Math.PI) * 0.95
        const z = (idx - 1.5) * 0.18
        bolt.position.set(x, y, z)
        bolt.rotation.x = elapsed * 8
        bolt.rotation.y = elapsed * 6
      })

      vis.sparks.forEach((sp, idx) => {
        const angle = elapsed * 3.8 + (idx / vis.sparks.length) * Math.PI * 2
        const r = 0.32 + Math.sin(elapsed * 5 + idx) * 0.16
        sp.position.set(Math.cos(angle) * r, 0.35 + ((elapsed * 1.4 + idx * 0.27) % 0.95), Math.sin(angle) * r)
        sp.rotation.y = elapsed * 5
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
        projVec.set(vis.group.position.x, vis.group.position.y + 1.42, vis.group.position.z)
        const p = projectPoint(projVec, w, h)
        projectedSquads[id] = { id, ...p }
      }

      for (const bat of Object.values(currentState.battles) as Battle[]) {
        const vis = battleVisuals[bat.id]
        if (!vis) continue
        projVec.set(vis.group.position.x, vis.group.position.y + 1.0, vis.group.position.z)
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
    syncState: (state, selectedProvinceId, selectedSquadIds, selectedBattleId, mapMode) => {
      currentState = state
      currentSelectedProv = selectedProvinceId
      currentSelectedSquads = selectedSquadIds
      currentSelectedBattle = selectedBattleId
      currentMapMode = mapMode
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
