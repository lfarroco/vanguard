import * as THREE from 'three'
import type { Province, Squad, UnitTypeId, Vec2 } from '../game/types'
import { ALL_UNIT_TYPE_LIST } from '../game/units'

export type ProvinceVisual = {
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

export type SquadVisual = {
  group: THREE.Group
  ring: THREE.Mesh
  ringMaterial: THREE.MeshBasicMaterial
  bodyGroup: THREE.Group
  pennant: THREE.Mesh
  dominantUnit: UnitTypeId
  targetPosition: THREE.Vector3
  hasInitializedPos: boolean
}

export type BattleVisual = {
  group: THREE.Group
  ring: THREE.Mesh
  innerRing: THREE.Mesh
  projectiles: THREE.Mesh[]
  sparks: THREE.Mesh[]
}

export const createSeededRng = (seed: number): (() => number) => {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export const blendColors = (hexA: string, hexB: string, weightB: number): THREE.Color => {
  const cA = new THREE.Color(hexA)
  const cB = new THREE.Color(hexB)
  return cA.lerp(cB, weightB)
}

export const getDominantUnit = (sq: Squad): UnitTypeId => {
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

export const buildTree = (scale: number, rng: () => number, darkVolcanic = false): THREE.Group => {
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

export const buildCottage = (scale: number): THREE.Group => {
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

export const buildMountain = (scale: number, volcanic = false): THREE.Group => {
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

export const buildHill = (scale: number, volcanic = false): THREE.Mesh => {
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

export const buildLavaFissure = (scale: number): THREE.Mesh => {
  const mat = new THREE.MeshBasicMaterial({ color: '#f97316' })
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.55 * scale, 0.04, 0.1 * scale), mat)
  mesh.position.y = 0.02
  return mesh
}

export const buildMarshPool = (scale: number): THREE.Group => {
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

export const buildCitadel = (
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

export const buildCloud = (rng: () => number, darkSmoke = false): THREE.Group => {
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

export const buildHorizonBackdrop = (scene: THREE.Scene) => {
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

export const buildProvinceRoads = (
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

export const buildWatchtower = (): THREE.Group => {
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

export const buildGuildhall = (): THREE.Group => {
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

export const buildArcaneSpire = (): THREE.Group => {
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

export const buildMiniSoldier = (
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

export const buildSquadMesh = (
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

export const buildBattleMesh = (): BattleVisual => {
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

export const createProvinceExtrusion = (prov: Province): THREE.ExtrudeGeometry => {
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

export const createBorderRibbon = (prov: Province): THREE.TubeGeometry => {
  const y = prov.elevation + 0.095
  const pts = prov.polygon.map((pt) => new THREE.Vector3(pt.x, y, pt.z))
  const path = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.02)
  return new THREE.TubeGeometry(path, Math.max(24, pts.length * 4), 0.055, 4, true)
}

export const pointInsidePolygon = (pt: Vec2, poly: Vec2[]): boolean => {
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
