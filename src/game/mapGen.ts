import type {
  CampTier,
  Difficulty,
  Faction,
  FactionId,
  FormationTemplate,
  GameState,
  Province,
  Squad,
  TerrainType,
  Vec2,
} from './types'
import {
  CAMP_REWARDS,
  computeTemplateStats,
  createDefaultTemplates,
  createNeutralTemplates,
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
  const pts: Vec2[] = []
  for (let i = 0; i < sides; i++) {
    const angle = (i / sides) * Math.PI * 2
    const wobble = 0.9 + rng() * 0.18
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

const SITE_SEEDS: SiteSeed[] = [
  { name: 'Valenhold', x: -22.2, z: 0.4, ownerId: 'valoria', terrain: 'citadel', isCapital: true, isControlPoint: true, camp: null },
  { name: 'Sunspire', x: -17.4, z: 0.5, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: null },
  { name: 'Greenhollow', x: -21.8, z: 7.0, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: null },
  { name: 'Mistwood', x: -21.6, z: -6.4, ownerId: 'neutral', terrain: 'forest', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Oakhaven', x: -16.8, z: 6.4, ownerId: 'neutral', terrain: 'forest', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Dreadmoor', x: -16.8, z: -5.8, ownerId: 'neutral', terrain: 'marsh', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Stonereach', x: -16.4, z: 12.2, ownerId: 'neutral', terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Wolfcrag', x: -16.2, z: -12.0, ownerId: 'neutral', terrain: 'mountains', isCapital: false, isControlPoint: false, camp: 'ogres' },

  { name: 'Westmarch', x: -11.4, z: 12.4, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Silverbrook', x: -11.6, z: 6.0, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Amberfield', x: -11.8, z: 0.2, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Ashenford', x: -11.6, z: -5.6, ownerId: 'neutral', terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Ironcrag', x: -11.4, z: -11.8, ownerId: 'neutral', terrain: 'citadel', isCapital: false, isControlPoint: true, camp: 'golems' },

  { name: 'Silverkeep', x: -6.0, z: 12.6, ownerId: 'neutral', terrain: 'citadel', isCapital: false, isControlPoint: true, camp: 'golems' },
  { name: 'Gilded Vale', x: -6.0, z: 6.6, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Brightwater', x: -6.2, z: 1.2, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Hammerfall', x: -6.0, z: -4.4, ownerId: 'neutral', terrain: 'forest', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Northwatch', x: -6.0, z: -10.2, ownerId: 'neutral', terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Frostpeak', x: -6.2, z: -15.2, ownerId: 'neutral', terrain: 'peaks', isCapital: false, isControlPoint: false, camp: null },

  { name: 'Suncoast', x: -0.4, z: 13.8, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Briarheart', x: -0.2, z: 7.4, ownerId: 'neutral', terrain: 'forest', isCapital: false, isControlPoint: false, camp: 'golems' },
  { name: 'Highroad', x: -0.4, z: 3.0, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Crownreach', x: 0.0, z: -1.6, ownerId: 'neutral', terrain: 'citadel', isCapital: false, isControlPoint: true, camp: 'dragon' },
  { name: 'Cinderfell', x: -0.2, z: -7.2, ownerId: 'neutral', terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'golems' },
  { name: 'Redwatch', x: 0.0, z: -13.0, ownerId: 'neutral', terrain: 'mountains', isCapital: false, isControlPoint: false, camp: 'ogres' },

  { name: 'Amberbay', x: 5.6, z: 13.4, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Emerald Glade', x: 5.8, z: 7.6, ownerId: 'neutral', terrain: 'forest', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Mossridge', x: 5.8, z: 2.2, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Voidspire', x: 5.8, z: -3.6, ownerId: 'neutral', terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Stormpass', x: 5.8, z: -9.4, ownerId: 'neutral', terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Shadowmere', x: 6.0, z: -15.0, ownerId: 'neutral', terrain: 'peaks', isCapital: false, isControlPoint: false, camp: null },

  { name: 'Thornwood', x: 11.4, z: 12.2, ownerId: 'neutral', terrain: 'citadel', isCapital: false, isControlPoint: true, camp: 'golems' },
  { name: 'Willowfen', x: 11.6, z: 6.2, ownerId: 'neutral', terrain: 'marsh', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Ashfields', x: 11.8, z: 0.2, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Nighthollow', x: 11.6, z: -5.8, ownerId: 'neutral', terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Dreadspire', x: 11.4, z: -11.8, ownerId: 'neutral', terrain: 'citadel', isCapital: false, isControlPoint: true, camp: 'golems' },

  { name: 'Goldshore', x: 16.4, z: 12.0, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Starleaf', x: 16.8, z: 6.0, ownerId: 'neutral', terrain: 'forest', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Cinderplains', x: 17.4, z: -0.4, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: null },
  { name: 'Ashwatch', x: 16.8, z: -6.2, ownerId: 'neutral', terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Redcliff', x: 16.4, z: -12.0, ownerId: 'neutral', terrain: 'mountains', isCapital: false, isControlPoint: false, camp: 'ogres' },

  { name: 'Scorchfield', x: 21.8, z: 6.6, ownerId: 'neutral', terrain: 'plains', isCapital: false, isControlPoint: false, camp: null },
  { name: 'Obsidian Gate', x: 22.2, z: -0.4, ownerId: 'ironhold', terrain: 'citadel', isCapital: true, isControlPoint: true, camp: null },
  { name: 'Brimstone', x: 21.8, z: -6.8, ownerId: 'neutral', terrain: 'marsh', isCapital: false, isControlPoint: false, camp: 'bandits' },

  { name: 'Pinehaven', x: -11.2, z: 16.2, ownerId: 'neutral', terrain: 'forest', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Southwatch', x: 0.2, z: 16.6, ownerId: 'neutral', terrain: 'hills', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Saltmarsh', x: 11.2, z: 16.0, ownerId: 'neutral', terrain: 'marsh', isCapital: false, isControlPoint: false, camp: 'bandits' },
  { name: 'Coldpeak', x: -11.2, z: -15.8, ownerId: 'neutral', terrain: 'mountains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Blackcrag', x: 11.4, z: -15.8, ownerId: 'neutral', terrain: 'mountains', isCapital: false, isControlPoint: false, camp: 'ogres' },
  { name: 'Titans Spine', x: -0.4, z: 10.6, ownerId: 'neutral', terrain: 'peaks', isCapital: false, isControlPoint: false, camp: null },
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
  plains: { gold: 6, mana: 2, manpower: 5 },
  forest: { gold: 5, mana: 4, manpower: 4 },
  hills: { gold: 7, mana: 3, manpower: 4 },
  mountains: { gold: 5, mana: 5, manpower: 2 },
  peaks: { gold: 0, mana: 2, manpower: 0 },
  marsh: { gold: 4, mana: 6, manpower: 3 },
  citadel: { gold: 14, mana: 8, manpower: 10 },
}

export const createInitialFactions = (): Record<FactionId, Faction> => ({
  valoria: {
    id: 'valoria',
    name: 'Kingdom of Valoria',
    title: 'Crown of the West',
    color: '#3b82f6',
    secondaryColor: '#facc15',
    emblem: '♛',
    gold: 260,
    mana: 95,
    manpower: 520,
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
    gold: 260,
    mana: 95,
    manpower: 520,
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

export const generateProvinces = (seed = 1042): Record<string, Province> => {
  const rng = createSeededRandom(seed)
  const bounds = createIslandBounds(28.0, 18.6, 20, rng)

  const jitteredSites = SITE_SEEDS.map((s) => ({
    ...s,
    x: s.x + (rng() - 0.5) * 0.9,
    z: s.z + (rng() - 0.5) * 0.8,
  }))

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

export const createSquadFromTemplate = (
  id: string,
  name: string,
  template: FormationTemplate,
  provinceId: string,
): Squad => {
  const stats = computeTemplateStats(template)
  return {
    id,
    name,
    factionId: template.factionId,
    templateId: template.id,
    provinceId,
    hp: stats.maxHp,
    maxHp: stats.maxHp,
    org: stats.maxOrg,
    maxOrg: stats.maxOrg,
    status: 'idle',
    movement: null,
    battleId: null,
    unitCounts: { ...stats.counts },
  }
}

const shortestRoadPath = (
  startId: string,
  goalId: string,
  provinces: Record<string, Province>,
): { path: string[]; cost: number } | null => {
  const dist: Record<string, number> = { [startId]: 0 }
  const prev: Record<string, string | null> = { [startId]: null }
  const unvisited = new Set<string>(Object.keys(provinces))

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

export const generateCityRoads = (
  provinces: Record<string, Province>,
): Array<[string, string]> => {
  const cities = Object.values(provinces)
    .filter((p) => p.terrain === 'citadel' || p.isCapital || p.isControlPoint)
    .map((p) => p.id)

  if (cities.length < 2) return []

  const connected = new Set<string>([cities[0]])
  const remaining = new Set<string>(cities.slice(1))
  const edgeSet = new Set<string>()
  const roadEdges: Array<[string, string]> = []

  const addPathEdges = (path: string[]) => {
    for (let i = 0; i < path.length - 1; i++) {
      const a = path[i]
      const b = path[i + 1]
      const key = a < b ? `${a}:${b}` : `${b}:${a}`
      if (!edgeSet.has(key)) {
        edgeSet.add(key)
        roadEdges.push(a < b ? [a, b] : [b, a])
      }
    }
  }

  while (remaining.size > 0) {
    let bestTarget: string | null = null
    let bestResult: { path: string[]; cost: number } | null = null

    for (const src of connected) {
      for (const dst of remaining) {
        const res = shortestRoadPath(src, dst, provinces)
        if (res && (!bestResult || res.cost < bestResult.cost)) {
          bestResult = res
          bestTarget = dst
        }
      }
    }

    if (!bestTarget || !bestResult) break
    addPathEdges(bestResult.path)
    connected.add(bestTarget)
    remaining.delete(bestTarget)
  }

  return roadEdges
}

export const createInitialGameState = (
  seed = 1042,
  difficulty: Difficulty = 'standard',
  truceEndTick = DEFAULT_TRUCE_TICKS,
): GameState => {
  const factions = createInitialFactions()
  const provinces = generateProvinces(seed)
  const roadEdges = generateCityRoads(provinces)
  const templates: Record<string, FormationTemplate> = {}
  const squads: Record<string, Squad> = {}
  let nextEntityId = 1

  for (const tpl of createNeutralTemplates()) {
    templates[tpl.id] = tpl
  }

  const playableFactions: FactionId[] = ['valoria', 'ironhold']
  for (const factionId of playableFactions) {
    const defaults = createDefaultTemplates(factionId)
    for (const tpl of defaults) {
      templates[tpl.id] = tpl
    }

    const capital = Object.values(provinces).find(
      (p) => p.ownerId === factionId && p.isCapital,
    )!

    const starterTemplates = [defaults[0], defaults[1]]
    starterTemplates.forEach((tpl, idx) => {
      const squadId = `sq-${nextEntityId++}`
      const suffix = idx === 0 ? 'st' : 'nd'
      const squadName = `${idx + 1}${suffix} ${tpl.name}`
      squads[squadId] = createSquadFromTemplate(squadId, squadName, tpl, capital.id)
    })
  }

  for (const prov of Object.values(provinces)) {
    if (prov.ownerId !== 'neutral' || !prov.campReward) continue
    const tplId = `neutral-${prov.campReward.tier}`
    const tpl = templates[tplId]
    if (!tpl) continue
    const sqId = `sq-${nextEntityId++}`
    squads[sqId] = createSquadFromTemplate(sqId, tpl.name, tpl, prov.id)
  }

  return {
    tick: 0,
    truceEndTick,
    paused: true,
    speed: 2,
    difficulty,
    seed,
    playerFactionId: 'valoria',
    factions,
    provinces,
    roadEdges,
    templates,
    squads,
    battles: {},
    recruitmentQueue: [],
    events: [
      {
        id: 'evt-0',
        tick: 0,
        text: `Truce active for ${Math.round((truceEndTick * 4) / 24)} days! Expand from Valenhold, clear neutral Bandit camps for loot, and prepare for war.`,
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
