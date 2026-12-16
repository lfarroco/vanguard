import type {
  CampTier,
  Difficulty,
  Faction,
  FactionId,
  GameSettings,
  GameState,
  MapId,
  Province,
  Squad,
  TerrainType,
  UnitMember,
  Vec2,
} from './types'
import { DEFAULT_GAME_SETTINGS, normalizeGameSettings } from './settings'
import {
  CAMP_REWARDS,
  computeSquadStats,
  createUnitMember,
  NEUTRAL_CAMP_ROSTERS,
  pickGroupLeader,
  TERRAIN_MODIFIERS,
} from './units'

export const DEFAULT_TRUCE_TICKS = 90

const createSeededRandom = (seed: number): (() => number) => {
  let state = seed >>> 0
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0
    return state / 4294967296
  }
}

const clipPolygonByHalfPlane = (
  poly: Vec2[],
  px: number,
  pz: number,
  nx: number,
  nz: number,
): Vec2[] => {
  if (poly.length === 0) return []
  const output: Vec2[] = []
  const dot = (v: Vec2) => (v.x - px) * nx + (v.z - pz) * nz

  for (let i = 0; i < poly.length; i++) {
    const curr = poly[i]
    const prev = poly[(i + poly.length - 1) % poly.length]
    const currDist = dot(curr)
    const prevDist = dot(prev)
    const currInside = currDist <= 1e-6
    const prevInside = prevDist <= 1e-6

    if (currInside) {
      if (!prevInside) {
        const denom = prevDist - currDist
        const t = Math.abs(denom) > 1e-9 ? prevDist / denom : 0
        output.push({
          x: prev.x + t * (curr.x - prev.x),
          z: prev.z + t * (curr.z - prev.z),
        })
      }
      output.push(curr)
    } else if (prevInside) {
      const denom = prevDist - currDist
      const t = Math.abs(denom) > 1e-9 ? prevDist / denom : 0
      output.push({
        x: prev.x + t * (curr.x - prev.x),
        z: prev.z + t * (curr.z - prev.z),
      })
    }
  }
  return output
}

const createIslandBounds = (radiusX: number, radiusZ: number, sides: number, rng: () => number): Vec2[] => {
  const half = sides / 2
  const wobbles = new Array<number>(sides).fill(1)
  for (let i = 0; i < sides; i++) {
    const mirrorIdx = (half - i + sides) % sides
    if (i <= mirrorIdx) {
      const w = 0.92 + rng() * 0.14
      wobbles[i] = w
      wobbles[mirrorIdx] = w
    }
  }
  const pts: Vec2[] = []
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2
    const wobble = wobbles[i]
    pts.push({
      x: Math.cos(angle) * radiusX * wobble,
      z: Math.sin(angle) * radiusZ * wobble,
    })
  }
  return pts
}

const polygonCentroid = (poly: Vec2[]): Vec2 => {
  if (poly.length === 0) return { x: 0, z: 0 }
  let sx = 0
  let sz = 0
  for (const p of poly) {
    sx += p.x
    sz += p.z
  }
  return { x: sx / poly.length, z: sz / poly.length }
}

const shareEdge = (polyA: Vec2[], polyB: Vec2[]): boolean => {
  let sharedVertices = 0
  for (const a of polyA) {
    for (const b of polyB) {
      const dx = a.x - b.x
      const dz = a.z - b.z
      if (dx * dx + dz * dz < 0.09) {
        sharedVertices += 1
        if (sharedVertices >= 2) return true
        break
      }
    }
  }
  return false
}

type SiteSeed = {
  name: string
  x: number
  z: number
  ownerId: FactionId
  terrain: TerrainType
  isCapital: boolean
  isControlPoint: boolean
  camp: CampTier | null
}

type MirroredSideSeed = {
  leftName: string
  rightName: string
  x: number
  z: number
  terrain: TerrainType
  isCapital: boolean
  isControlPoint: boolean
  camp: CampTier | null
}

type MiddleSiteSeed = {
  name: string
  z: number
  terrain: TerrainType
  isControlPoint: boolean
  camp: CampTier | null
}

const MIRRORED_SIDE_SEEDS: MirroredSideSeed[] = [
  { leftName: 'Valenhold', rightName: 'Obsidian Gate', x: -22.2, z: 0.0, terrain: 'citadel', isCapital: true, isControlPoint: true, camp: null },
  { leftName: 'Greenhollow', rightName: 'Scorchfield', x: -21.8, z: 6.8, terrain: 'plains', isCapital: false, isControlPoint: false, camp: null },
  { leftName: 'Mistwood', rightName: 'Brimstone', x: -21.8, z: -6.8, terrain: 'forest', isCapital: false, isControlPoint: false, camp: 'bandits' },

  { leftName: 'Sunspire', rightName: 'Cinderplains', x: -17.4, z: 0.0, terrain: 'plains', isCapital: false, isControlPoint: false, camp: null },
  { leftName: 'Oakhaven', rightName: 'Starleaf', x: -16.8, z: 6.2, terrain: 'forest', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { leftName: 'Dreadmoor', rightName: 'Ashwatch', x: -16.8, z: -6.2, terrain: 'marsh', isCapital: false, isControlPoint: false, camp: null },
  { leftName: 'Stonereach', rightName: 'Goldshore', x: -16.4, z: 12.2, terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { leftName: 'Wolfcrag', rightName: 'Redcliff', x: -16.4, z: -12.2, terrain: 'mountains', isCapital: false, isControlPoint: false, camp: null },

  { leftName: 'Pinehaven', rightName: 'Saltmarsh', x: -11.4, z: 16.2, terrain: 'forest', isCapital: false, isControlPoint: false, camp: null },
  { leftName: 'Silverkeep', rightName: 'Thornwood', x: -11.4, z: 11.8, terrain: 'citadel', isCapital: false, isControlPoint: true, camp: 'golems' },
  { leftName: 'Silverbrook', rightName: 'Willowfen', x: -11.6, z: 6.0, terrain: 'plains', isCapital: false, isControlPoint: false, camp: null },
  { leftName: 'Amberfield', rightName: 'Ashfields', x: -11.8, z: 0.0, terrain: 'plains', isCapital: false, isControlPoint: false, camp: null },
  { leftName: 'Ashenford', rightName: 'Nighthollow', x: -11.6, z: -6.0, terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { leftName: 'Ironcrag', rightName: 'Dreadspire', x: -11.4, z: -11.8, terrain: 'citadel', isCapital: false, isControlPoint: true, camp: 'golems' },
  { leftName: 'Coldpeak', rightName: 'Blackcrag', x: -11.4, z: -16.0, terrain: 'mountains', isCapital: false, isControlPoint: false, camp: null },

  { leftName: 'Westmarch', rightName: 'Amberbay', x: -6.0, z: 13.0, terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { leftName: 'Gilded Vale', rightName: 'Emerald Glade', x: -6.0, z: 7.2, terrain: 'forest', isCapital: false, isControlPoint: false, camp: null },
  { leftName: 'Brightwater', rightName: 'Mossridge', x: -6.0, z: 1.8, terrain: 'plains', isCapital: false, isControlPoint: false, camp: null },
  { leftName: 'Hammerfall', rightName: 'Voidspire', x: -6.0, z: -3.8, terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { leftName: 'Northwatch', rightName: 'Stormpass', x: -6.0, z: -9.6, terrain: 'hills', isCapital: false, isControlPoint: false, camp: null },
  { leftName: 'Frostpeak', rightName: 'Shadowmere', x: -6.0, z: -15.2, terrain: 'peaks', isCapital: false, isControlPoint: false, camp: null },
]

const MIDDLE_SITE_SEEDS: MiddleSiteSeed[] = [
  { name: 'Southwatch', z: 16.4, terrain: 'hills', isControlPoint: false, camp: null },
  { name: 'Suncoast', z: 12.8, terrain: 'plains', isControlPoint: false, camp: null },
  { name: 'Titans Spine', z: 9.0, terrain: 'peaks', isControlPoint: false, camp: null },
  { name: 'Briarheart', z: 4.6, terrain: 'forest', isControlPoint: false, camp: 'golems' },
  { name: 'Crownreach', z: -0.8, terrain: 'citadel', isControlPoint: true, camp: 'dragon' },
  { name: 'Cinderfell', z: -6.8, terrain: 'hills', isControlPoint: false, camp: 'golems' },
  { name: 'Redwatch', z: -13.0, terrain: 'mountains', isControlPoint: false, camp: 'ogres' },
]

const TERRAIN_ELEVATION: Record<TerrainType, number> = {
  marsh: 0.48,
  plains: 0.65,
  forest: 0.72,
  hills: 0.96,
  citadel: 0.92,
  mountains: 1.25,
  peaks: 1.54,
}

const TERRAIN_ECONOMY: Record<
  TerrainType,
  { gold: number; mana: number; manpower: number }
> = {
  plains: { gold: 4, mana: 1, manpower: 2 },
  forest: { gold: 3, mana: 2, manpower: 1 },
  hills: { gold: 4, mana: 1, manpower: 2 },
  mountains: { gold: 3, mana: 2, manpower: 1 },
  peaks: { gold: 0, mana: 1, manpower: 0 },
  marsh: { gold: 3, mana: 2, manpower: 1 },
  citadel: { gold: 13, mana: 3, manpower: 4 },
}

export const createInitialFactions = (): Record<FactionId, Faction> => ({
  valoria: {
    id: 'valoria',
    name: 'Kingdom of Valoria',
    title: 'Crown of the West',
    color: '#3b82f6',
    secondaryColor: '#facc15',
    emblem: '♛',
    gold: 140,
    mana: 45,
    manpower: 180,
    stance: 'balanced',
    hasDragonbane: false,
    isPlayer: true,
  },
  ironhold: {
    id: 'ironhold',
    name: 'Ironhold Dominion',
    title: 'Eastern Legions',
    color: '#dc2626',
    secondaryColor: '#e2e8f0',
    emblem: '⚔',
    gold: 140,
    mana: 45,
    manpower: 180,
    stance: 'balanced',
    hasDragonbane: false,
    isPlayer: false,
  },
  neutral: {
    id: 'neutral',
    name: 'Untamed Wilds',
    title: 'Neutral Frontier',
    color: '#64748b',
    secondaryColor: '#cbd5e1',
    emblem: '☠',
    gold: 0,
    mana: 0,
    manpower: 0,
    stance: 'balanced',
    hasDragonbane: false,
    isPlayer: false,
  },
})

export type MapDefinition = {
  id: MapId
  name: string
  subtitle: string
  desc: string
  defaultSeed: number
}

export const MAP_DEFINITIONS: MapDefinition[] = [
  {
    id: 'crownreach',
    name: 'Crownreach Heartland',
    subtitle: 'Balanced · Classic',
    desc: 'Open plains and woodlands converging on the Dragon-guarded Citadel of Crownreach.',
    defaultSeed: 1042,
  },
  {
    id: 'twin_peaks',
    name: 'Twin Peaks Divide',
    subtitle: 'Mountain Passes · Chokepoints',
    desc: 'An alpine ridge splits the realm into northern & southern passes. Favors forts, defense, and Gryphon flanks.',
    defaultSeed: 3108,
  },
  {
    id: 'shattered_fen',
    name: 'Shattered Fenlands',
    subtitle: 'High Mana · Open Flanks',
    desc: 'Broad plains and arcane marshes with no central peaks. Fast cavalry raids, rich mana, and multi-front wars.',
    defaultSeed: 5274,
  },
]

const TWIN_PEAKS_MIDDLE_SEEDS: MiddleSiteSeed[] = [
  { name: 'Southgate', z: 15.8, terrain: 'citadel', isControlPoint: true, camp: 'golems' },
  { name: 'Ironspine South', z: 10.2, terrain: 'peaks', isControlPoint: false, camp: null },
  { name: 'Highpass', z: 4.8, terrain: 'mountains', isControlPoint: false, camp: 'ogres' },
  { name: 'Wyrmcrag', z: -0.4, terrain: 'citadel', isControlPoint: true, camp: 'dragon' },
  { name: 'Frostwall', z: -5.8, terrain: 'peaks', isControlPoint: false, camp: null },
  { name: 'Northgate', z: -11.4, terrain: 'citadel', isControlPoint: true, camp: 'golems' },
  { name: 'Glacier Crest', z: -16.2, terrain: 'peaks', isControlPoint: false, camp: null },
]

const SHATTERED_FEN_MIDDLE_SEEDS: MiddleSiteSeed[] = [
  { name: 'Sunhaven', z: 15.6, terrain: 'citadel', isControlPoint: true, camp: 'ogres' },
  { name: 'Reedmere', z: 10.4, terrain: 'marsh', isControlPoint: false, camp: null },
  { name: 'Mistfen', z: 5.0, terrain: 'marsh', isControlPoint: false, camp: 'golems' },
  { name: 'Sunken Spire', z: -0.4, terrain: 'citadel', isControlPoint: true, camp: 'dragon' },
  { name: 'Willowbog', z: -5.8, terrain: 'marsh', isControlPoint: false, camp: 'golems' },
  { name: 'Galeplain', z: -11.2, terrain: 'plains', isControlPoint: false, camp: null },
  { name: 'Mirekeep', z: -16.0, terrain: 'citadel', isControlPoint: true, camp: 'ogres' },
]

const adaptSideSeedsForMap = (mapId: MapId): MirroredSideSeed[] => {
  if (mapId === 'crownreach') return MIRRORED_SIDE_SEEDS
  if (mapId === 'twin_peaks') {
    return MIRRORED_SIDE_SEEDS.map((s) => {
      if (s.isCapital || s.isControlPoint) return s
      if (s.terrain === 'plains' && Math.abs(s.x) < 15) {
        return { ...s, terrain: 'hills' }
      }
      if (s.terrain === 'marsh') {
        return { ...s, terrain: 'mountains' }
      }
      return s
    })
  }
  return MIRRORED_SIDE_SEEDS.map((s) => {
    if (s.isCapital || s.isControlPoint) return s
    if (s.terrain === 'peaks') {
      return { ...s, terrain: 'marsh' }
    }
    if (s.terrain === 'mountains') {
      return { ...s, terrain: 'marsh' }
    }
    if (s.terrain === 'hills' && Math.abs(s.x) < 10) {
      return { ...s, terrain: 'plains' }
    }
    return s
  })
}

export const generateProvinces = (
  seed = 1042,
  mapId: MapId = 'crownreach',
): Record<string, Province> => {
  const rng = createSeededRandom(seed)
  const bounds =
    mapId === 'twin_peaks'
      ? createIslandBounds(27.5, 19.2, 20, rng)
      : mapId === 'shattered_fen'
        ? createIslandBounds(28.8, 18.4, 20, rng)
        : createIslandBounds(28.0, 18.6, 20, rng)

  const sideSeeds = adaptSideSeedsForMap(mapId)
  const midSeeds =
    mapId === 'twin_peaks'
      ? TWIN_PEAKS_MIDDLE_SEEDS
      : mapId === 'shattered_fen'
        ? SHATTERED_FEN_MIDDLE_SEEDS
        : MIDDLE_SITE_SEEDS

  const leftSites: SiteSeed[] = []
  const rightSites: SiteSeed[] = []
  for (const s of sideSeeds) {
    const jx = (rng() - 0.5) * 0.9
    const jz = (rng() - 0.5) * 0.8
    const lx = s.x + jx
    const lz = s.z + jz
    leftSites.push({
      name: s.leftName,
      x: lx,
      z: lz,
      ownerId: s.isCapital ? 'valoria' : 'neutral',
      terrain: s.terrain,
      isCapital: s.isCapital,
      isControlPoint: s.isControlPoint,
      camp: s.camp,
    })
    rightSites.push({
      name: s.rightName,
      x: -lx,
      z: lz,
      ownerId: s.isCapital ? 'ironhold' : 'neutral',
      terrain: s.terrain,
      isCapital: s.isCapital,
      isControlPoint: s.isControlPoint,
      camp: s.camp,
    })
  }

  const middleSites: SiteSeed[] = midSeeds.map((s) => ({
    name: s.name,
    x: 0,
    z: s.z + (rng() - 0.5) * 0.7,
    ownerId: 'neutral',
    terrain: s.terrain,
    isCapital: false,
    isControlPoint: s.isControlPoint,
    camp: s.camp,
  }))

  const jitteredSites: SiteSeed[] = [...leftSites, ...middleSites, ...rightSites]

  const polygons: Vec2[][] = jitteredSites.map((site, i) => {
    let poly = bounds
    for (let j = 0; j < jitteredSites.length; j++) {
      if (i === j) continue
      const other = jitteredSites[j]
      const midX = (site.x + other.x) * 0.5
      const midZ = (site.z + other.z) * 0.5
      const nx = other.x - site.x
      const nz = other.z - site.z
      poly = clipPolygonByHalfPlane(poly, midX, midZ, nx, nz)
    }
    return poly
  })

  const provinces: Record<string, Province> = {}

  for (let i = 0; i < jitteredSites.length; i++) {
    const id = `prov-${i}`
    const site = jitteredSites[i]
    const polygon = polygons[i]
    const center = polygonCentroid(polygon)
    const econ = TERRAIN_ECONOMY[site.terrain]
    const capitalMult = site.isCapital ? 1.8 : site.isControlPoint ? 1.35 : 1

    provinces[id] = {
      id,
      name: site.name,
      ownerId: site.ownerId,
      terrain: site.terrain,
      center,
      polygon,
      neighbors: [],
      goldIncome: Math.round(econ.gold * capitalMult),
      manaIncome: Math.round(econ.mana * capitalMult),
      manpowerIncome: Math.round(econ.manpower * capitalMult),
      elevation: TERRAIN_ELEVATION[site.terrain] + (site.isCapital ? 0.14 : 0),
      isCapital: site.isCapital,
      isControlPoint: site.isControlPoint,
      hasFort: false,
      hasMarket: false,
      hasSpire: false,
      siegeProgress: 0,
      campReward: site.camp ? { ...CAMP_REWARDS[site.camp] } : null,
    }
  }

  const ids = Object.keys(provinces)
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = provinces[ids[i]]
      const b = provinces[ids[j]]
      if (shareEdge(a.polygon, b.polygon)) {
        a.neighbors.push(b.id)
        b.neighbors.push(a.id)
      }
    }
  }

  return provinces
}

export const createSquadFromMembers = (
  id: string,
  name: string,
  factionId: FactionId,
  provinceId: string,
  members: UnitMember[],
  isGroup: boolean,
): Squad => {
  const stats = computeSquadStats(members)
  const leader = pickGroupLeader(members)
  const resolvedIsGroup = isGroup && (members.length >= 2 || leader !== null)
  return {
    id,
    name,
    factionId,
    provinceId,
    members,
    leaderId: resolvedIsGroup && leader ? leader.id : null,
    isGroup: resolvedIsGroup,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    org: stats.maxOrg,
    maxOrg: stats.maxOrg,
    status: 'idle',
    movement: null,
    battleId: null,
    entrenchProgress: 0,
    unitCounts: { ...stats.counts },
  }
}

const shortestRoadPath = (
  startId: string,
  goalId: string,
  provinces: Record<string, Province>,
  allowedIds?: Set<string>,
): { path: string[]; cost: number } | null => {
  const dist: Record<string, number> = { [startId]: 0 }
  const prev: Record<string, string | null> = { [startId]: null }
  const unvisited = new Set<string>(
    allowedIds ? Array.from(allowedIds) : Object.keys(provinces),
  )

  while (unvisited.size > 0) {
    let bestId: string | null = null
    let bestDist = Infinity
    for (const id of unvisited) {
      const d = dist[id] ?? Infinity
      if (d < bestDist) {
        bestDist = d
        bestId = id
      }
    }
    if (!bestId || bestDist === Infinity) break
    if (bestId === goalId) {
      const path: string[] = []
      let cur: string | null = goalId
      while (cur) {
        path.unshift(cur)
        cur = prev[cur] ?? null
      }
      return { path, cost: bestDist }
    }
    unvisited.delete(bestId)

    const current = provinces[bestId]
    for (const nId of current.neighbors) {
      if (!unvisited.has(nId)) continue
      const neighbor = provinces[nId]
      const mod = TERRAIN_MODIFIERS[neighbor.terrain]
      if (mod.isImpassable) continue
      const alt = bestDist + mod.roadBuildCost
      if (alt < (dist[nId] ?? Infinity)) {
        dist[nId] = alt
        prev[nId] = bestId
      }
    }
  }
  return null
}

const findMirrorProvinceMap = (
  provinces: Record<string, Province>,
): Record<string, string> => {
  const list = Object.values(provinces)
  const mirrorMap: Record<string, string> = {}
  for (const p of list) {
    let bestId = p.id
    let bestDistSq = Infinity
    for (const q of list) {
      const dx = q.center.x + p.center.x
      const dz = q.center.z - p.center.z
      const dSq = dx * dx + dz * dz
      if (dSq < bestDistSq) {
        bestDistSq = dSq
        bestId = q.id
      }
    }
    mirrorMap[p.id] = bestId
  }
  return mirrorMap
}

export const generateCityRoads = (
  provinces: Record<string, Province>,
): Array<[string, string]> => {
  const allCities = Object.values(provinces)
    .filter((p) => p.terrain === 'citadel' || p.isCapital || p.isControlPoint)
    .map((p) => p.id)

  if (allCities.length < 2) return []

  const mirrorMap = findMirrorProvinceMap(provinces)
  const leftAndMiddleIds = new Set<string>(
    Object.values(provinces)
      .filter((p) => p.center.x <= 0.05)
      .map((p) => p.id),
  )
  const leftAndMiddleCities = allCities.filter((id) => leftAndMiddleIds.has(id))
  const edgeSet = new Set<string>()
  const roadEdges: Array<[string, string]> = []

  const addSingleEdge = (a: string, b: string) => {
    if (a === b) return
    const key = a < b ? `${a}:${b}` : `${b}:${a}`
    if (!edgeSet.has(key)) {
      edgeSet.add(key)
      roadEdges.push(a < b ? [a, b] : [b, a])
    }
  }

  const addMirroredPathEdges = (path: string[]) => {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]
      const b = path[i + 1]
      addSingleEdge(a, b)
      const ma = mirrorMap[a]
      const mb = mirrorMap[b]
      if (ma && mb && provinces[ma]?.neighbors.includes(mb)) {
        addSingleEdge(ma, mb)
      }
    }
  }

  if (leftAndMiddleCities.length >= 2) {
    const connected = new Set<string>([leftAndMiddleCities[0]])
    const remaining = new Set<string>(leftAndMiddleCities.slice(1))

    while (remaining.size > 0) {
      let bestTarget: string | null = null
      let bestResult: { path: string[]; cost: number } | null = null

      for (const src of connected) {
        for (const dst of remaining) {
          const res = shortestRoadPath(src, dst, provinces, leftAndMiddleIds)
          if (res && (!bestResult || res.cost < bestResult.cost)) {
            bestResult = res
            bestTarget = dst
          }
        }
      }

      if (!bestTarget || !bestResult) break
      addMirroredPathEdges(bestResult.path)
      connected.add(bestTarget)
      remaining.delete(bestTarget)
    }
  }

  return roadEdges
}

export const createInitialGameState = (
  seed = 1042,
  difficulty: Difficulty = 'standard',
  truceEndTick?: number,
  settingsOverride?: Partial<GameSettings>,
  mapId: MapId = 'crownreach',
): GameState => {
  const settings = normalizeGameSettings(settingsOverride ?? DEFAULT_GAME_SETTINGS)
  const resolvedTruceEndTick = truceEndTick ?? settings.truceDays * 6
  const factions = createInitialFactions()
  const provinces = generateProvinces(seed, mapId)
  const roadEdges = generateCityRoads(provinces)
  const squads: Record<string, Squad> = {}
  let nextEntityId = 1

  const playableFactions: FactionId[] = ['valoria', 'ironhold']
  for (const factionId of playableFactions) {
    const capital = Object.values(provinces).find(
      (p) => p.ownerId === factionId && p.isCapital,
    )!
    const isIronhold = factionId === 'ironhold'
    const heroName = isIronhold ? 'Warlord Malakor' : 'Lord Roland'
    const groupName = isIronhold ? "Malakor's Host" : "Roland's Vanguard"

    const heroMembers: UnitMember[] = [
      createUnitMember(`unit-${nextEntityId++}`, 'paladins', 2, heroName, isIronhold ? 'Iron Sovereign' : 'Crown Champion'),
      createUnitMember(`unit-${nextEntityId++}`, 'footmen', 0),
      createUnitMember(`unit-${nextEntityId++}`, 'footmen', 0),
      createUnitMember(`unit-${nextEntityId++}`, 'archers', 0),
    ]
    const groupId = `sq-${nextEntityId++}`
    squads[groupId] = createSquadFromMembers(groupId, groupName, factionId, capital.id, heroMembers, true)

    const scoutMember = createUnitMember(`unit-${nextEntityId++}`, 'knights', 0)
    const scoutId = `sq-${nextEntityId++}`
    squads[scoutId] = createSquadFromMembers(scoutId, 'Knights', factionId, capital.id, [scoutMember], false)
  }

  for (const prov of Object.values(provinces)) {
    if (prov.ownerId !== 'neutral' || !prov.campReward) continue
    const roster = NEUTRAL_CAMP_ROSTERS[prov.campReward.tier]
    if (!roster) continue
    const members = roster.units.map((u) => createUnitMember(`unit-${nextEntityId++}`, u, 0))
    const sqId = `sq-${nextEntityId++}`
    squads[sqId] = createSquadFromMembers(sqId, roster.name, 'neutral', prov.id, members, false)
  }

  return {
    tick: 0,
    truceEndTick: resolvedTruceEndTick,
    paused: true,
    speed: 2,
    difficulty,
    mapId,
    seed,
    settings,
    playerFactionId: 'valoria',
    factions,
    provinces,
    roadEdges,
    squads,
    battles: {},
    recruitmentQueue: [],
    events: [
      {
        id: 'evt-0',
        tick: 0,
        text:
          resolvedTruceEndTick > 0
            ? `Truce active for ${Math.round((resolvedTruceEndTick * 4) / 24)} days! Lead Roland's Vanguard, recruit units, and earn ★–★★★ veterancy in combat.`
            : 'Full war from Day 1! Lead Roland’s Vanguard to victory!',
        kind: 'recruit',
      },
    ],
    stats: {
      battlesWon: { valoria: 0, ironhold: 0, neutral: 0 },
      provincesConquered: { valoria: 0, ironhold: 0, neutral: 0 },
      squadsRaised: { valoria: 0, ironhold: 0, neutral: 0 },
      squadsShattered: { valoria: 0, ironhold: 0, neutral: 0 },
    },
    nextEntityId,
    winnerFactionId: null,
  }
}

export const createDemoGameState = (seed = 2048, mapId: MapId = 'crownreach'): GameState => {
  const base = createInitialGameState(seed, 'standard', 0, undefined, mapId)
  return {
    ...base,
    paused: false,
    speed: 2,
    factions: {
      ...base.factions,
      valoria: { ...base.factions.valoria, isPlayer: false },
      ironhold: { ...base.factions.ironhold, isPlayer: false },
    },
  }
}
