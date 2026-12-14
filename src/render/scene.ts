import * as THREE from 'three'
import { computeVisibleProvinces, getSquadWorldPosition } from '../game/simulation'
import type { GameState, MapMode, Province, Squad, UnitTypeId, Vec2 } from '../game/types'
import { ALL_UNIT_TYPE_LIST, TERRAIN_MODIFIERS } from '../game/units'

export type SelectionBoxRect = {
  x1: number
  y1: number
  x2: number
  y2: number
}

export type OverlayAnchorTarget =
  | { kind: 'province'; id: string; el: HTMLElement }
  | { kind: 'squadGroup'; squadIds: string[]; el: HTMLElement }
  | { kind: 'battle'; id: string; el: HTMLElement }

export type OverlayRegistry = {
  setTarget: (key: string, target: OverlayAnchorTarget | null) => void
}

export type SceneCallbacks = {
  onSelectProvince: (provinceId: string | null) => void
  onSelectSquad: (squadId: string, additive: boolean) => void
  onSelectSquadsInBox: (squadIds: string[], additive: boolean) => void
  onSelectBattle: (battleId: string) => void
  onOrderMove: (targetProvinceId: string) => void
  onHoverProvince: (provinceId: string | null) => void
  onSelectionBoxChange: (rect: SelectionBoxRect | null) => void
}

export type SceneController = {
  syncState: (
    state: GameState,
    selectedProvinceId: string | null,
    selectedSquadIds: string[],
    selectedBattleId: string | null,
    mapMode: MapMode,
  ) => void
  overlayRegistry: OverlayRegistry
  focusPosition: (pos: Vec2) => void
  dispose: () => void
}

type ProvinceVisual = {
  group: THREE.Group
  mesh: THREE.Mesh
  material: THREE.MeshStandardMaterial
  borderMesh: THREE.Mesh
  borderMaterial: THREE.MeshBasicMaterial
  flagMaterial: THREE.MeshStandardMaterial | null
  fortMesh: THREE.Group | null
  marketMesh: THREE.Group | null
  spireMesh: THREE.Group | null
}

type SquadVisual = {
  group: THREE.Group
  ring: THREE.Mesh
  ringMaterial: THREE.MeshBasicMaterial
  bodyGroup: THREE.Group
  pennant: THREE.Mesh
  dominantUnit: UnitTypeId
  targetPosition: THREE.Vector3
  hasInitializedPos: boolean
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
  const priority: UnitTypeId[] = [
    'dragon',
    'golems',
    'ogres',
    'bandits',
    'gryphons',
    'knights',
    'mages',
    'paladins',
    'siege',
    'archers',
    'footmen',
  ]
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
    for (const u of ALL_UNIT_TYPE_LIST) {
      if ((sq.unitCounts[u] ?? 0) > 0) return u
    }
  }
  return best
}

const buildTree = (scale: number, rng: () => number, darkVolcanic = false): THREE.Group => {
  const tree = new THREE.Group()
  const trunkMat = new THREE.MeshStandardMaterial({ color: darkVolcanic ? '#3b2f2f' : '#6b4423', flatShading: true, roughness: 0.9 })
  const leafPalette = darkVolcanic
    ? ['#2e3a34', '#39423a', '#4a3d33']
    : ['#2d6a3e', '#3a7d44', '#4d8b31']
  const leafTone = leafPalette[Math.floor(rng() * leafPalette.length)]
  const leafMat = new THREE.MeshStandardMaterial({ color: leafTone, flatShading: true, roughness: 0.85 })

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

const buildMountain = (scale: number, volcanic = false): THREE.Group => {
  const peak = new THREE.Group()
  const rockMat = new THREE.MeshStandardMaterial({
    color: volcanic ? '#37353d' : '#64707d',
    flatShading: true,
    roughness: 0.92,
  })
  const base = new THREE.Mesh(new THREE.ConeGeometry(0.76 * scale, 1.5 * scale, 5), rockMat)
  base.position.y = 0.72 * scale
  base.castShadow = true
  base.receiveShadow = true
  peak.add(base)

  if (volcanic) {
    const lavaMat = new THREE.MeshBasicMaterial({ color: '#f97316' })
    const caldera = new THREE.Mesh(new THREE.ConeGeometry(0.24 * scale, 0.32 * scale, 5), lavaMat)
    caldera.position.y = 1.32 * scale
    peak.add(caldera)
  } else {
    const snowMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', flatShading: true, roughness: 0.7 })
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.3 * scale, 0.54 * scale, 5), snowMat)
    cap.position.y = 1.24 * scale
    peak.add(cap)
  }

  return peak
}

const buildHill = (scale: number, volcanic = false): THREE.Mesh => {
  const mat = new THREE.MeshStandardMaterial({
    color: volcanic ? '#52494d' : '#9c8f5e',
    flatShading: true,
    roughness: 0.88,
  })
  const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.58 * scale, 0), mat)
  mesh.scale.set(1.3, 0.45, 1.15)
  mesh.position.y = 0.12 * scale
  mesh.receiveShadow = true
  return mesh
}

const buildLavaFissure = (scale: number): THREE.Mesh => {
  const mat = new THREE.MeshBasicMaterial({ color: '#f97316' })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.55 * scale, 0.04, 0.1 * scale), mat)
  mesh.position.y = 0.02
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
  darkStyle: boolean,
): { group: THREE.Group; flagMaterial: THREE.MeshStandardMaterial } => {
  const group = new THREE.Group()
  const s = isCapital ? 1.24 : 0.9
  const stoneMat = new THREE.MeshStandardMaterial({
    color: darkStyle ? '#475569' : '#d8dee9',
    flatShading: true,
    roughness: 0.78,
  })
  const darkStoneMat = new THREE.MeshStandardMaterial({
    color: darkStyle ? '#1e293b' : '#64748b',
    flatShading: true,
    roughness: 0.85,
  })
  const roofMat = new THREE.MeshStandardMaterial({
    color: darkStyle ? '#7f1d1d' : '#334155',
    flatShading: true,
    roughness: 0.65,
  })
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
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.17 * s, 0.19 * s, 1.04 * s, 6), darkStoneMat)
    tower.position.set(ox * s, 0.52 * s, oz * s)
    tower.castShadow = true
    group.add(tower)

    const roof = new THREE.Mesh(new THREE.ConeGeometry(0.23 * s, 0.38 * s, 6), roofMat)
    roof.position.set(ox * s, 1.2 * s, oz * s)
    roof.castShadow = true
    group.add(roof)
  }

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025 * s, 0.025 * s, 1.02 * s, 5), darkStoneMat)
  pole.position.set(0, 1.22 * s, 0)
  group.add(pole)

  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.5 * s, 0.26 * s, 0.03 * s), flagMaterial)
  flag.position.set(0.26 * s, 1.56 * s, 0)
  group.add(flag)

  return { group, flagMaterial }
}

const buildCloud = (rng: () => number, darkSmoke = false): THREE.Group => {
  const cloud = new THREE.Group()
  const mat = new THREE.MeshStandardMaterial({
    color: darkSmoke ? '#475569' : '#f8fafc',
    flatShading: true,
    transparent: true,
    opacity: darkSmoke ? 0.45 : 0.72,
    roughness: 1,
  })
  const puffs = 3 + Math.floor(rng() * 3)
  for (let i = 0; i < puffs; i++) {
    const r = 0.7 + rng() * 0.65
    const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat)
    puff.position.set((i - puffs / 2) * 0.9, (rng() - 0.5) * 0.3, (rng() - 0.5) * 0.6)
    puff.scale.set(1.2, 0.58, 1.0)
    cloud.add(puff)
  }
  return cloud
}

const buildHorizonBackdrop = (scene: THREE.Scene) => {
  const rng = createSeededRng(9090)
  const backdropGroup = new THREE.Group()

  const northWestLandMat = new THREE.MeshStandardMaterial({
    color: '#4f6d4a',
    flatShading: true,
    roughness: 0.92,
  })
  const nwShelf = new THREE.Mesh(new THREE.CylinderGeometry(20, 24, 0.8, 9), northWestLandMat)
  nwShelf.position.set(-24, -0.1, -20)
  nwShelf.scale.set(1.3, 1, 0.8)
  backdropGroup.add(nwShelf)

  const northEastLandMat = new THREE.MeshStandardMaterial({
    color: '#3a3438',
    flatShading: true,
    roughness: 0.95,
  })
  const neShelf = new THREE.Mesh(new THREE.CylinderGeometry(20, 24, 0.9, 9), northEastLandMat)
  neShelf.position.set(24, -0.05, -20)
  neShelf.scale.set(1.3, 1, 0.85)
  backdropGroup.add(neShelf)

  for (let i = 0; i < 16; i++) {
    const x = -34 + i * 2.4 + (rng() - 0.5) * 1.4
    const z = -15.5 - rng() * 11
    const peak = buildMountain(1.6 + rng() * 1.8, false)
    peak.position.set(x, 0.25, z)
    backdropGroup.add(peak)
  }

  for (let i = 0; i < 24; i++) {
    const x = -32 + rng() * 30
    const z = -14.2 - rng() * 7
    const tree = buildTree(0.9 + rng() * 0.7, rng, false)
    tree.position.set(x, 0.28, z)
    backdropGroup.add(tree)
  }

  for (let i = 0; i < 14; i++) {
    const x = 4 + i * 2.4 + (rng() - 0.5) * 1.5
    const z = -15.0 - rng() * 11
    const isVolcano = i % 3 === 0
    const peak = buildMountain(1.5 + rng() * 2.0, isVolcano)
    peak.position.set(x, 0.3, z)
    backdropGroup.add(peak)
  }

  for (let i = 0; i < 6; i++) {
    const lava = buildLavaFissure(3.0 + rng() * 2.5)
    lava.position.set(12 + rng() * 20, 0.42, -16 - rng() * 7)
    lava.rotation.y = rng() * Math.PI
    backdropGroup.add(lava)
  }

  scene.add(backdropGroup)
}

const buildProvinceRoads = (
  provinces: Record<string, Province>,
  roadEdges: Array<[string, string]>,
): THREE.Group => {
  const group = new THREE.Group()
  const roadMat = new THREE.MeshStandardMaterial({
    color: '#b8a27a',
    flatShading: true,
    roughness: 0.92,
  })

  for (const [aId, bId] of roadEdges) {
    const prov = provinces[aId]
    const other = provinces[bId]
    if (!prov || !other) continue

    const yA = prov.elevation + 0.09
    const yB = other.elevation + 0.09
    const midX = (prov.center.x + other.center.x) * 0.5
    const midZ = (prov.center.z + other.center.z) * 0.5
    const perpX = -(other.center.z - prov.center.z) * 0.08
    const perpZ = (other.center.x - prov.center.x) * 0.08

    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(prov.center.x, yA, prov.center.z),
      new THREE.Vector3(midX + perpX, Math.max(yA, yB) + 0.04, midZ + perpZ),
      new THREE.Vector3(other.center.x, yB, other.center.z),
    )

    const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.11, 5, false)
    tubeGeo.scale(1, 0.22, 1)
    const roadMesh = new THREE.Mesh(tubeGeo, roadMat)
    roadMesh.position.y = Math.max(yA, yB) * 0.78
    roadMesh.receiveShadow = true
    group.add(roadMesh)
  }

  return group
}

const buildWatchtower = (): THREE.Group => {
  const g = new THREE.Group()
  const stone = new THREE.MeshStandardMaterial({ color: '#cbd5e1', flatShading: true, roughness: 0.8 })
  const dark = new THREE.MeshStandardMaterial({ color: '#475569', flatShading: true, roughness: 0.85 })
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.23, 0.72, 6), stone)
  tower.position.y = 0.36
  tower.castShadow = true
  g.add(tower)
  const battlement = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.16, 6), dark)
  battlement.position.y = 0.76
  g.add(battlement)
  return g
}

const buildGuildhall = (): THREE.Group => {
  const g = new THREE.Group()
  const wall = new THREE.MeshStandardMaterial({ color: '#e2d4b7', flatShading: true, roughness: 0.85 })
  const roof = new THREE.MeshStandardMaterial({ color: '#b45309', flatShading: true, roughness: 0.75 })
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.28, 0.34), wall)
  body.position.y = 0.14
  body.castShadow = true
  g.add(body)
  const top = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.26, 4), roof)
  top.position.y = 0.4
  top.rotation.y = Math.PI / 4
  g.add(top)
  return g
}

const buildArcaneSpire = (): THREE.Group => {
  const g = new THREE.Group()
  const stone = new THREE.MeshStandardMaterial({ color: '#3b2d54', flatShading: true, roughness: 0.75 })
  const crystalMat = new THREE.MeshBasicMaterial({ color: '#c084fc' })
  const shaft = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.88, 5), stone)
  shaft.position.y = 0.44
  shaft.castShadow = true
  g.add(shaft)
  const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.15, 0), crystalMat)
  crystal.position.y = 1.04
  g.add(crystal)
  return g
}

const buildMiniSoldier = (
  dominantUnit: UnitTypeId,
  armorMat: THREE.MeshStandardMaterial,
  bannerMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
  woodMat: THREE.MeshStandardMaterial,
): THREE.Group => {
  const fig = new THREE.Group()

  if (dominantUnit === 'dragon') {
    const scaleMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', flatShading: true, roughness: 0.6 })
    const wingMat = new THREE.MeshStandardMaterial({ color: '#7f1d1d', flatShading: true, roughness: 0.7 })
    const bellyMat = new THREE.MeshStandardMaterial({ color: '#f59e0b', flatShading: true, roughness: 0.6 })

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.68), scaleMat)
    body.position.set(0, 0.72, 0)
    body.castShadow = true
    fig.add(body)

    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.44), bellyMat)
    chest.position.set(0, 0.6, 0.04)
    fig.add(chest)

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.36, 5), scaleMat)
    head.position.set(0, 0.88, 0.46)
    head.rotation.x = Math.PI / 2.2
    fig.add(head)

    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 0.34), wingMat)
    wingL.position.set(-0.46, 0.86, 0.02)
    wingL.rotation.z = 0.25
    fig.add(wingL)

    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.74, 0.05, 0.34), wingMat)
    wingR.position.set(0.46, 0.86, 0.02)
    wingR.rotation.z = -0.25
    fig.add(wingR)
  } else if (dominantUnit === 'golems') {
    const stoneMat = new THREE.MeshStandardMaterial({ color: '#64748b', flatShading: true, roughness: 0.9 })
    const glowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' })
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.34, 0.22), stoneMat)
    torso.position.y = 0.32
    torso.castShadow = true
    fig.add(torso)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.16), stoneMat)
    head.position.y = 0.56
    fig.add(head)
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.03, 0.04), glowMat)
    eye.position.set(0, 0.56, 0.08)
    fig.add(eye)
  } else if (dominantUnit === 'ogres') {
    const skinMat = new THREE.MeshStandardMaterial({ color: '#b45309', flatShading: true, roughness: 0.85 })
    const torso = new THREE.Mesh(new THREE.DodecahedronGeometry(0.19, 0), skinMat)
    torso.position.y = 0.3
    torso.castShadow = true
    fig.add(torso)
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), skinMat)
    head.position.y = 0.52
    fig.add(head)
    const club = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.025, 0.45, 5), woodMat)
    club.position.set(0.18, 0.38, 0.08)
    club.rotation.z = -0.35
    fig.add(club)
  } else if (dominantUnit === 'bandits') {
    const cloakMat = new THREE.MeshStandardMaterial({ color: '#78350f', flatShading: true, roughness: 0.88 })
    const body = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.38, 5), cloakMat)
    body.position.y = 0.26
    body.castShadow = true
    fig.add(body)
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.085, 0), armorMat)
    head.position.y = 0.5
    fig.add(head)
  } else if (dominantUnit === 'gryphons') {
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#d97706', flatShading: true, roughness: 0.75 })
    const wingMat = new THREE.MeshStandardMaterial({ color: '#f8fafc', flatShading: true, roughness: 0.7 })
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.36), bodyMat)
    body.position.set(0, 0.65, 0)
    body.castShadow = true
    fig.add(body)

    const head = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 4), wingMat)
    head.position.set(0, 0.72, 0.24)
    head.rotation.x = Math.PI / 2
    fig.add(head)

    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.18), wingMat)
    wingL.position.set(-0.24, 0.74, 0.02)
    wingL.rotation.z = 0.28
    fig.add(wingL)

    const wingR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.04, 0.18), wingMat)
    wingR.position.set(0.24, 0.74, 0.02)
    wingR.rotation.z = -0.28
    fig.add(wingR)

    const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 0.2, 5), bannerMat)
    rider.position.set(0, 0.82, -0.02)
    fig.add(rider)
  } else if (dominantUnit === 'knights') {
    const horseMat = new THREE.MeshStandardMaterial({ color: '#6b4423', flatShading: true, roughness: 0.8 })
    const horseBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.18, 0.38), horseMat)
    horseBody.position.set(0, 0.24, 0)
    horseBody.castShadow = true
    fig.add(horseBody)

    const caparison = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.28), bannerMat)
    caparison.position.set(0, 0.24, -0.02)
    fig.add(caparison)

    const rider = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.24, 5), armorMat)
    rider.position.set(0, 0.44, -0.02)
    fig.add(rider)

    const helm = new THREE.Mesh(new THREE.DodecahedronGeometry(0.08, 0), armorMat)
    helm.position.set(0, 0.62, -0.02)
    fig.add(helm)

    const lance = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.72, 4), trimMat)
    lance.position.set(0.12, 0.52, 0.16)
    lance.rotation.x = Math.PI / 3
    fig.add(lance)
  } else if (dominantUnit === 'mages') {
    const robeMat = new THREE.MeshStandardMaterial({ color: '#581c87', flatShading: true, roughness: 0.7 })
    const robe = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.44, 6), robeMat)
    robe.position.y = 0.28
    robe.castShadow = true
    fig.add(robe)

    const hat = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.24, 6), robeMat)
    hat.position.y = 0.62
    fig.add(hat)

    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), new THREE.MeshBasicMaterial({ color: '#c084fc' }))
    crystal.position.set(0.14, 0.68, 0.06)
    fig.add(crystal)
  } else if (dominantUnit === 'paladins') {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.36, 6), armorMat)
    torso.position.y = 0.26
    torso.castShadow = true
    fig.add(torso)

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.1, 0), armorMat)
    head.position.y = 0.5
    fig.add(head)

    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 4, 10), trimMat)
    halo.position.y = 0.64
    halo.rotation.x = Math.PI / 2
    fig.add(halo)

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.05), bannerMat)
    shield.position.set(0.14, 0.3, 0.12)
    fig.add(shield)
  } else {
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.15, 0.32, 6), armorMat)
    torso.position.y = 0.24
    torso.castShadow = true
    fig.add(torso)

    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.095, 0), armorMat)
    head.position.y = 0.48
    fig.add(head)

    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.05), bannerMat)
    shield.position.set(0.13, 0.28, 0.1)
    shield.rotation.y = 0.35
    fig.add(shield)

    const spear = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.62, 4), woodMat)
    spear.position.set(-0.12, 0.4, 0.05)
    fig.add(spear)
  }

  return fig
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
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.66, 18), ringMaterial)
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.04
  group.add(ring)

  const baseMat = new THREE.MeshStandardMaterial({ color: '#1e293b', flatShading: true, roughness: 0.75 })
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.52, 0.1, 8), baseMat)
  pedestal.position.y = 0.05
  pedestal.castShadow = true
  bodyGroup.add(pedestal)

  const armorMat = new THREE.MeshStandardMaterial({ color: '#dbe4ee', flatShading: true, metalness: 0.38, roughness: 0.42 })
  const bannerMat = new THREE.MeshStandardMaterial({ color: factionColor, flatShading: true, roughness: 0.45, side: THREE.DoubleSide })
  const trimMat = new THREE.MeshStandardMaterial({ color: secondaryColor, flatShading: true, metalness: 0.45, roughness: 0.35 })
  const woodMat = new THREE.MeshStandardMaterial({ color: '#7c4a21', flatShading: true, roughness: 0.85 })

  if (dominantUnit === 'siege') {
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.5), woodMat)
    frameL.position.set(-0.18, 0.3, 0)
    bodyGroup.add(frameL)

    const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.46, 0.5), woodMat)
    frameR.position.set(0.18, 0.3, 0)
    bodyGroup.add(frameR)

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.84), woodMat)
    arm.position.set(0, 0.56, 0.04)
    arm.rotation.x = -0.45
    bodyGroup.add(arm)

    const crew = buildMiniSoldier('footmen', armorMat, bannerMat, trimMat, woodMat)
    crew.position.set(0.28, 0.06, -0.18)
    bodyGroup.add(crew)
  } else {
    const formationOffsets =
      dominantUnit === 'dragon'
        ? [[0, 0]]
        : dominantUnit === 'knights' || dominantUnit === 'gryphons' || dominantUnit === 'ogres'
          ? [
              [-0.22, 0.1],
              [0.22, 0.1],
            ]
          : [
              [-0.22, 0.12],
              [0.22, 0.12],
              [0, -0.16],
            ]

    for (const [ox, oz] of formationOffsets) {
      const soldier = buildMiniSoldier(dominantUnit, armorMat, bannerMat, trimMat, woodMat)
      soldier.position.set(ox, 0.06, oz)
      bodyGroup.add(soldier)
    }
  }

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.24, 5), woodMat)
  pole.position.set(0, 0.68, -0.22)
  bodyGroup.add(pole)

  const pennant = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.25, 0.025), bannerMat)
  pennant.position.set(0.23, 1.12, -0.22)
  bodyGroup.add(pennant)

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), trimMat)
  finial.position.set(0, 1.34, -0.22)
  bodyGroup.add(finial)

  return {
    group,
    ring,
    ringMaterial,
    bodyGroup,
    pennant,
    dominantUnit,
    targetPosition: new THREE.Vector3(),
    hasInitializedPos: false,
  }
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

const createBorderRibbon = (prov: Province): THREE.TubeGeometry => {
  const y = prov.elevation + 0.095
  const pts = prov.polygon.map((pt) => new THREE.Vector3(pt.x, y, pt.z))
  const path = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.02)
  return new THREE.TubeGeometry(path, Math.max(24, pts.length * 4), 0.055, 4, true)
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
  scene.background = new THREE.Color('#1a2c3e')
  scene.fog = new THREE.FogExp2('#1a2c3e', 0.0135)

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
  renderer.toneMappingExposure = 1.14
  container.appendChild(renderer.domElement)

  const hemiLight = new THREE.HemisphereLight('#e0f2fe', '#293548', 0.92)
  scene.add(hemiLight)

  const sunLight = new THREE.DirectionalLight('#fff1d0', 1.55)
  sunLight.position.set(19, 29, 17)
  sunLight.castShadow = true
  sunLight.shadow.mapSize.set(2048, 2048)
  sunLight.shadow.camera.left = -26
  sunLight.shadow.camera.right = 26
  sunLight.shadow.camera.top = 22
  sunLight.shadow.camera.bottom = -22
  sunLight.shadow.camera.near = 5
  sunLight.shadow.camera.far = 80
  sunLight.shadow.bias = -0.0005
  scene.add(sunLight)

  const rimLight = new THREE.DirectionalLight('#93c5fd', 0.48)
  rimLight.position.set(-18, 12, -16)
  scene.add(rimLight)

  const waterGeo = new THREE.PlaneGeometry(130, 95, 38, 28)
  waterGeo.rotateX(-Math.PI / 2)
  const waterBaseY = Float32Array.from(
    { length: waterGeo.attributes.position.count },
    (_, i) => waterGeo.attributes.position.getY(i),
  )
  const waterMat = new THREE.MeshStandardMaterial({
    color: '#1b4d6e',
    flatShading: true,
    roughness: 0.4,
    metalness: 0.16,
  })
  const waterMesh = new THREE.Mesh(waterGeo, waterMat)
  waterMesh.position.y = 0.06
  waterMesh.receiveShadow = true
  scene.add(waterMesh)

  buildHorizonBackdrop(scene)

  const cloudRng = createSeededRng(777)
  const clouds: Array<{ group: THREE.Group; speed: number }> = []
  for (let i = 0; i < 9; i++) {
    const isEastSmoke = i >= 6
    const c = buildCloud(cloudRng, isEastSmoke)
    c.position.set(
      isEastSmoke ? 8 + cloudRng() * 18 : (cloudRng() - 0.5) * 44,
      5.8 + cloudRng() * 2.4,
      isEastSmoke ? -12 + cloudRng() * 12 : (cloudRng() - 0.5) * 26,
    )
    scene.add(c)
    clouds.push({ group: c, speed: 0.22 + cloudRng() * 0.2 })
  }

  const provinceVisuals: Record<string, ProvinceVisual> = {}
  const provinceMeshes: THREE.Mesh[] = []

  const propRng = createSeededRng(4242)
  for (const prov of Object.values(initialState.provinces)) {
    const group = new THREE.Group()
    const geo = createProvinceExtrusion(prov)
    const ownerColor = initialState.factions[prov.ownerId].color
    const isEastern = prov.center.x > 0
    const mat = new THREE.MeshStandardMaterial({
      color: blendColors(ownerColor, '#1e293b', 0.18),
      flatShading: true,
      roughness: 0.84,
      metalness: 0.05,
    })
    const mesh = new THREE.Mesh(geo, mat)
    mesh.receiveShadow = true
    mesh.castShadow = true
    mesh.userData = { provinceId: prov.id }
    group.add(mesh)
    provinceMeshes.push(mesh)

    const borderGeo = createBorderRibbon(prov)
    const borderMat = new THREE.MeshBasicMaterial({
      color: prov.ownerId === 'valoria' ? '#38bdf8' : '#ef4444',
      transparent: true,
      opacity: 0.88,
    })
    const borderMesh = new THREE.Mesh(borderGeo, borderMat)
    group.add(borderMesh)

    let flagMaterial: THREE.MeshStandardMaterial | null = null
    const topY = prov.elevation + 0.06

    if (prov.terrain === 'citadel' || prov.isCapital) {
      const citadel = buildCitadel(ownerColor, prov.isCapital, isEastern)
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
          const tree = buildTree(0.75 + propRng() * 0.45, propRng, isEastern)
          tree.position.set(candidate.x, topY, candidate.z)
          group.add(tree)
        }
      }
    } else if (prov.terrain === 'peaks') {
      const centerPeak = buildMountain(1.55, isEastern)
      centerPeak.position.set(prov.center.x, topY - 0.08, prov.center.z)
      group.add(centerPeak)
      for (let m = 0; m < 5; m++) {
        const angle = (m / 5) * Math.PI * 2 + 0.2
        const dist = 0.72 + propRng() * 0.75
        const candidate = {
          x: prov.center.x + Math.cos(angle) * dist,
          z: prov.center.z + Math.sin(angle) * dist,
        }
        if (pointInsidePolygon(candidate, prov.polygon)) {
          const peak = buildMountain(1.0 + propRng() * 0.45, isEastern && m % 2 === 0)
          peak.position.set(candidate.x, topY - 0.06, candidate.z)
          group.add(peak)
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
          const peak = buildMountain(0.78 + propRng() * 0.45, isEastern && m === 0)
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
          const hill = buildHill(0.88 + propRng() * 0.35, isEastern)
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
          if (isEastern && p === 0) {
            const lava = buildLavaFissure(1.1)
            lava.position.set(candidate.x, topY, candidate.z)
            lava.rotation.y = propRng() * Math.PI
            group.add(lava)
          } else {
            const pool = buildMarshPool(0.85 + propRng() * 0.35)
            pool.position.set(candidate.x, topY, candidate.z)
            group.add(pool)
          }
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
          const tree = buildTree(0.68, propRng, isEastern)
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
      borderMesh,
      borderMaterial: borderMat,
      flagMaterial,
      fortMesh: null,
      marketMesh: null,
      spireMesh: null,
    }
  }

  scene.add(buildProvinceRoads(initialState.provinces, initialState.roadEdges))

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

  const cameraTarget = new THREE.Vector3(-17, 0, 1)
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
  let isBoxSelecting = false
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
    if (e.button === 0 && e.target === renderer.domElement) {
      isBoxSelecting = true
      dragStartX = e.clientX
      dragStartY = e.clientY
      movedDuringDrag = false
      return
    }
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
    if (isBoxSelecting) {
      const dist = Math.hypot(e.clientX - dragStartX, e.clientY - dragStartY)
      if (dist > 8) {
        movedDuringDrag = true
        callbacks.onSelectionBoxChange({
          x1: dragStartX,
          y1: dragStartY,
          x2: e.clientX,
          y2: e.clientY,
        })
      }
      return
    }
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
          -30,
          30,
        )
        cameraTarget.z = THREE.MathUtils.clamp(
          cameraTarget.z - (rightZ * dx - forwardZ * dy) * panSpeed,
          -20,
          20,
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
      const wasBox = isBoxSelecting && movedDuringDrag
      isBoxSelecting = false
      callbacks.onSelectionBoxChange(null)

      if (wasBox) {
        const minX = Math.min(dragStartX, e.clientX)
        const maxX = Math.max(dragStartX, e.clientX)
        const minY = Math.min(dragStartY, e.clientY)
        const maxY = Math.max(dragStartY, e.clientY)
        const rect = renderer.domElement.getBoundingClientRect()
        const pickedIds: string[] = []
        for (const [id, vis] of Object.entries(squadVisuals)) {
          const sq = currentState.squads[id]
          if (!sq || sq.factionId !== currentState.playerFactionId) continue
          const screen = projectPoint(
            new THREE.Vector3(vis.group.position.x, vis.group.position.y + 0.5, vis.group.position.z),
            rect.width,
            rect.height,
          )
          const sx = screen.x + rect.left
          const sy = screen.y + rect.top
          if (screen.visible && sx >= minX && sx <= maxX && sy >= minY && sy <= maxY) {
            pickedIds.push(id)
          }
        }
        if (pickedIds.length > 0) {
          callbacks.onSelectSquadsInBox(pickedIds, e.shiftKey)
        }
        return
      }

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
    cameraDistance = THREE.MathUtils.clamp(cameraDistance + e.deltaY * 0.018, 10, 52)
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
    const visibleProvs = computeVisibleProvinces(
      currentState.playerFactionId,
      currentState.provinces,
      currentState.squads,
    )
    for (const prov of Object.values(currentState.provinces)) {
      const vis = provinceVisuals[prov.id]
      if (!vis) continue
      const isVisible = visibleProvs.has(prov.id)
      const ownerColor = currentState.factions[prov.ownerId].color
      const glowBorderColor =
        prov.ownerId === 'valoria'
          ? '#38bdf8'
          : prov.ownerId === 'ironhold'
            ? '#ef4444'
            : '#475569'
      const terrainColor = TERRAIN_MODIFIERS[prov.terrain].color
      const isFrontline =
        prov.ownerId !== 'neutral' &&
        prov.neighbors.some(
          (nId) => currentState.provinces[nId]?.ownerId !== prov.ownerId,
        )
      const isEastern = prov.center.x > 4

      const terrainRegional = isEastern
        ? blendColors(terrainColor, '#4a3d3f', 0.35)
        : new THREE.Color(terrainColor)

      const base = TERRAIN_MODIFIERS[prov.terrain].isImpassable
        ? new THREE.Color('#475569')
        : currentMapMode === 'political'
          ? prov.ownerId === 'neutral' || !isVisible
            ? blendColors('#4e5d52', terrainColor, 0.22)
            : blendColors(ownerColor, '#1e293b', 0.2)
          : terrainRegional

      if (!isVisible) {
        base.lerp(new THREE.Color('#0b1320'), 0.68)
      }

      if (prov.id === currentSelectedProv) {
        base.lerp(new THREE.Color('#fef08a'), 0.24)
        vis.borderMaterial.color.set('#facc15')
        vis.borderMaterial.opacity = 1
      } else if (prov.id === hoveredProvId) {
        base.lerp(new THREE.Color('#ffffff'), 0.16)
        if (canOrder && isVisible) {
          vis.borderMaterial.color.set(
            prov.ownerId === currentState.playerFactionId ? '#4ade80' : '#f87171',
          )
        } else {
          vis.borderMaterial.color.set('#f8fafc')
        }
        vis.borderMaterial.opacity = 1
      } else if (!isVisible) {
        vis.borderMaterial.color.set('#1e293b')
        vis.borderMaterial.opacity = 0.28
      } else {
        vis.borderMaterial.color.set(glowBorderColor)
        vis.borderMaterial.opacity = isFrontline ? 0.92 : 0.45
      }

      vis.material.color.copy(base)
      if (vis.flagMaterial) {
        vis.flagMaterial.color.set(isVisible ? ownerColor : '#475569')
      }

      const topY = prov.elevation + 0.06
      if (prov.hasFort && !vis.fortMesh) {
        const fort = buildWatchtower()
        fort.position.set(prov.center.x - 0.72, topY, prov.center.z - 0.52)
        vis.group.add(fort)
        vis.fortMesh = fort
      }
      if (prov.hasMarket && !vis.marketMesh) {
        const market = buildGuildhall()
        market.position.set(prov.center.x + 0.68, topY, prov.center.z - 0.48)
        vis.group.add(market)
        vis.marketMesh = market
      }
      if (prov.hasSpire && !vis.spireMesh) {
        const spire = buildArcaneSpire()
        spire.position.set(prov.center.x - 0.55, topY, prov.center.z + 0.68)
        vis.group.add(spire)
        vis.spireMesh = spire
      }
    }
  }

  const addRouteSegment = (
    fromProv: Province,
    toProv: Province,
    color: string,
    dashed: boolean,
    showClashDiamond: boolean,
  ) => {
    const yFrom = fromProv.elevation + 0.25
    const yTo = toProv.elevation + 0.25
    const midX = (fromProv.center.x + toProv.center.x) * 0.5
    const midZ = (fromProv.center.z + toProv.center.z) * 0.5
    const midY = Math.max(yFrom, yTo) + 0.52

    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(fromProv.center.x, yFrom, fromProv.center.z),
      new THREE.Vector3(midX, midY, midZ),
      new THREE.Vector3(toProv.center.x, yTo, toProv.center.z),
    )

    if (dashed) {
      const mat = new THREE.MeshBasicMaterial({ color })
      const dashCount = 7
      for (let i = 0; i < dashCount; i++) {
        const t0 = i / dashCount
        const t1 = Math.min(0.88, t0 + 0.085)
        const p0 = curve.getPoint(t0)
        const p1 = curve.getPoint(t1)
        const seg = new THREE.LineCurve3(p0, p1)
        const tube = new THREE.Mesh(new THREE.TubeGeometry(seg, 2, 0.042, 4, false), mat)
        movementLinesGroup.add(tube)
      }
    } else {
      const tubeGeo = new THREE.TubeGeometry(curve, 18, 0.048, 5, false)
      const tubeMat = new THREE.MeshBasicMaterial({ color })
      movementLinesGroup.add(new THREE.Mesh(tubeGeo, tubeMat))
    }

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

    const visibleProvs = computeVisibleProvinces(
      currentState.playerFactionId,
      currentState.provinces,
      currentState.squads,
    )

    for (const sq of Object.values(currentState.squads)) {
      if (!sq.movement) continue
      const fromProv = currentState.provinces[sq.movement.fromProvinceId]
      const toProv = currentState.provinces[sq.movement.toProvinceId]
      if (!fromProv || !toProv) continue
      if (
        sq.factionId !== currentState.playerFactionId &&
        !visibleProvs.has(fromProv.id) &&
        !visibleProvs.has(toProv.id)
      ) {
        continue
      }

      const isAttack = toProv.ownerId !== sq.factionId && !sq.movement.isRetreat
      const lineColor = sq.movement.isRetreat
        ? '#94a3b8'
        : isAttack
          ? '#f97316'
          : '#38bdf8'

      addRouteSegment(fromProv, toProv, lineColor, !isAttack, isAttack && sq.status === 'moving')

      if (sq.factionId === currentState.playerFactionId) {
        let cursor = toProv
        for (const nextId of sq.movement.queuedPath) {
          const nextProv = currentState.provinces[nextId]
          if (!nextProv) break
          const segAttack = nextProv.ownerId !== sq.factionId
          const segColor = segAttack ? '#fb923c' : '#7dd3fc'
          addRouteSegment(cursor, nextProv, segColor, !segAttack, false)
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
    const visibleProvs = computeVisibleProvinces(
      currentState.playerFactionId,
      currentState.provinces,
      currentState.squads,
    )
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

      const targetX = pos.x + offset.x
      const targetZ = pos.z + offset.z
      vis.targetPosition.set(targetX, elev, targetZ)
      if (!vis.hasInitializedPos) {
        vis.group.position.set(targetX, elev, targetZ)
        vis.hasInitializedPos = true
      }

      if (sq.movement && fromProv && toProv) {
        const dx = toProv.center.x - fromProv.center.x
        const dz = toProv.center.z - fromProv.center.z
        const dir = sq.movement.isReversing ? -1 : 1
        vis.bodyGroup.rotation.y = Math.atan2(dx * dir, dz * dir)
      }

      const isSquadVisible =
        sq.factionId === currentState.playerFactionId ||
        visibleProvs.has(sq.provinceId) ||
        Boolean(sq.movement && visibleProvs.has(sq.movement.toProvinceId))
      vis.group.visible = isSquadVisible

      const isSelected = currentSelectedSquads.includes(sq.id)
      vis.ringMaterial.opacity = isSelected && isSquadVisible ? 0.95 : 0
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
      vis.group.visible =
        visibleProvs.has(bat.targetProvinceId) ||
        bat.originProvinceIds.some((oId) => visibleProvs.has(oId))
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
  const overlayTargets = new Map<string, OverlayAnchorTarget>()

  const updateOverlayDomPositions = () => {
    const w = container.clientWidth
    const h = container.clientHeight
    for (const target of overlayTargets.values()) {
      if (target.kind === 'province') {
        const prov = currentState.provinces[target.id]
        if (!prov) {
          target.el.style.display = 'none'
          continue
        }
        projVec.set(prov.center.x, prov.elevation + 0.18, prov.center.z)
        const p = projectPoint(projVec, w, h)
        if (!p.visible) {
          target.el.style.display = 'none'
        } else {
          target.el.style.display = ''
          target.el.style.transform = `translate3d(${p.x}px, ${p.y + 18}px, 0)`
        }
      } else if (target.kind === 'squadGroup') {
        let sumX = 0
        let sumY = 0
        let sumZ = 0
        let count = 0
        for (const sqId of target.squadIds) {
          const vis = squadVisuals[sqId]
          if (!vis) continue
          sumX += vis.group.position.x
          sumY += vis.group.position.y + 1.48
          sumZ += vis.group.position.z
          count += 1
        }
        if (count === 0) {
          target.el.style.display = 'none'
          continue
        }
        projVec.set(sumX / count, sumY / count, sumZ / count)
        const p = projectPoint(projVec, w, h)
        if (!p.visible) {
          target.el.style.display = 'none'
        } else {
          target.el.style.display = ''
          target.el.style.transform = `translate3d(${p.x}px, ${p.y - 6}px, 0)`
        }
      } else if (target.kind === 'battle') {
        const vis = battleVisuals[target.id]
        if (!vis) {
          target.el.style.display = 'none'
          continue
        }
        projVec.set(vis.group.position.x, vis.group.position.y + 1.0, vis.group.position.z)
        const p = projectPoint(projVec, w, h)
        if (!p.visible) {
          target.el.style.display = 'none'
        } else {
          target.el.style.display = ''
          target.el.style.transform = `translate3d(${p.x}px, ${p.y}px, 0)`
        }
      }
    }
  }

  let rafId = 0
  let lastTime = performance.now()
  let elapsed = 0

  const animate = (now: number) => {
    rafId = requestAnimationFrame(animate)
    const dt = Math.min(0.05, (now - lastTime) / 1000)
    lastTime = now
    elapsed += dt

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

    cameraTarget.x = THREE.MathUtils.clamp(cameraTarget.x, -30, 30)
    cameraTarget.z = THREE.MathUtils.clamp(cameraTarget.z, -20, 20)
    updateCameraTransform()

    for (const c of clouds) {
      c.group.position.x += c.speed * dt
      if (c.group.position.x > 30) c.group.position.x = -30
    }

    const posAttr = waterGeo.attributes.position
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i)
      const z = posAttr.getZ(i)
      posAttr.setY(i, waterBaseY[i] + Math.sin(x * 0.25 + elapsed * 1.4) * 0.08 + Math.cos(z * 0.3 + elapsed * 1.1) * 0.07)
    }
    posAttr.needsUpdate = true

    const lerpAlpha = 1 - Math.exp(-10 * dt)
    for (const [id, vis] of Object.entries(squadVisuals)) {
      const sq = currentState.squads[id]
      if (!sq) continue
      vis.group.position.lerp(vis.targetPosition, lerpAlpha)
      vis.pennant.rotation.y = Math.sin(elapsed * 4.5 + id.length) * 0.24
      if (sq.status === 'moving' || sq.status === 'retreating') {
        vis.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 8 + id.length)) * 0.13
      } else if (sq.status === 'fighting') {
        vis.bodyGroup.position.y = Math.abs(Math.sin(elapsed * 15 + id.length)) * 0.11
        vis.bodyGroup.position.z = Math.sin(elapsed * 12 + id.length) * 0.11
      } else {
        vis.bodyGroup.position.y = Math.sin(elapsed * 2 + id.length) * 0.02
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
    updateOverlayDomPositions()
  }

  syncVisualEntities()
  rafId = requestAnimationFrame(animate)

  const overlayRegistry: OverlayRegistry = {
    setTarget: (key, target) => {
      if (target) {
        overlayTargets.set(key, target)
        updateOverlayDomPositions()
      } else {
        overlayTargets.delete(key)
      }
    },
  }

  return {
    syncState: (state, selectedProvinceId, selectedSquadIds, selectedBattleId, mapMode) => {
      currentState = state
      currentSelectedProv = selectedProvinceId
      currentSelectedSquads = selectedSquadIds
      currentSelectedBattle = selectedBattleId
      currentMapMode = mapMode
      syncVisualEntities()
      updateOverlayDomPositions()
    },
    overlayRegistry,
    focusPosition: (pos) => {
      cameraTarget.x = THREE.MathUtils.clamp(pos.x, -30, 30)
      cameraTarget.z = THREE.MathUtils.clamp(pos.z, -20, 20)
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
