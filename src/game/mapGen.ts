import type {
  Faction,
  FactionId,
  FormationTemplate,
  GameState,
  Province,
  Squad,
  TerrainType,
  Vec2,
} from './types'
import { computeTemplateStats, createDefaultTemplates } from './units'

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
    const wobble = 0.88 + rng() * 0.22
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
      if (dx * dx + dz * dz < 0.08) {
        sharedVertices += 1
        if (sharedVertices >= 2) return true
        break
      }
    }
  }
  return false
}

const PROVINCE_NAMES: string[] = [
  'Valenhold',
  'Sunspire',
  'Westmarch',
  'Oakhaven',
  'Silverbrook',
  'Gilded Vale',
  'Ironcrag',
  'Frostpeak',
  'Ashenford',
  'Redwatch',
  'Hammerfall',
  'Dreadmoor',
  'Thornwood',
  'Emerald Glade',
  'Willowfen',
  'Briarheart',
  'Starleaf',
  'Mossridge',
  'Obsidian Gate',
  'Shadowmere',
  'Voidspire',
  'Nighthollow',
  'Cinderfell',
  'Crownreach',
]

type SiteSeed = {
  x: number
  z: number
  ownerId: FactionId
  terrain: TerrainType
  isCapital: boolean
}

const SITE_SEEDS: SiteSeed[] = [
  { x: -13.5, z: 7.2, ownerId: 'valoria', terrain: 'citadel', isCapital: true },
  { x: -12.8, z: 1.5, ownerId: 'valoria', terrain: 'plains', isCapital: false },
  { x: -7.5, z: 8.8, ownerId: 'valoria', terrain: 'hills', isCapital: false },
  { x: -7.2, z: 3.4, ownerId: 'valoria', terrain: 'plains', isCapital: false },
  { x: -2.2, z: 7.4, ownerId: 'valoria', terrain: 'forest', isCapital: false },
  { x: -2.4, z: 1.8, ownerId: 'valoria', terrain: 'hills', isCapital: false },

  { x: -12.5, z: -7.0, ownerId: 'ironhold', terrain: 'citadel', isCapital: true },
  { x: -7.0, z: -8.5, ownerId: 'ironhold', terrain: 'mountains', isCapital: false },
  { x: -7.4, z: -2.8, ownerId: 'ironhold', terrain: 'hills', isCapital: false },
  { x: -2.0, z: -7.5, ownerId: 'ironhold', terrain: 'mountains', isCapital: false },
  { x: -2.2, z: -2.5, ownerId: 'ironhold', terrain: 'plains', isCapital: false },
  { x: -13.2, z: -2.6, ownerId: 'ironhold', terrain: 'marsh', isCapital: false },

  { x: 13.0, z: 7.0, ownerId: 'sylvan', terrain: 'citadel', isCapital: true },
  { x: 7.5, z: 8.4, ownerId: 'sylvan', terrain: 'forest', isCapital: false },
  { x: 7.2, z: 3.0, ownerId: 'sylvan', terrain: 'forest', isCapital: false },
  { x: 2.6, z: 7.6, ownerId: 'sylvan', terrain: 'marsh', isCapital: false },
  { x: 13.2, z: 1.8, ownerId: 'sylvan', terrain: 'plains', isCapital: false },
  { x: 2.5, z: 2.2, ownerId: 'sylvan', terrain: 'plains', isCapital: false },

  { x: 13.0, z: -7.0, ownerId: 'obsidian', terrain: 'citadel', isCapital: true },
  { x: 7.4, z: -8.2, ownerId: 'obsidian', terrain: 'mountains', isCapital: false },
  { x: 7.2, z: -2.8, ownerId: 'obsidian', terrain: 'hills', isCapital: false },
  { x: 13.0, z: -2.4, ownerId: 'obsidian', terrain: 'marsh', isCapital: false },
  { x: 2.6, z: -7.2, ownerId: 'obsidian', terrain: 'hills', isCapital: false },
  { x: 2.4, z: -2.2, ownerId: 'obsidian', terrain: 'citadel', isCapital: false },
]

const TERRAIN_ELEVATION: Record<TerrainType, number> = {
  marsh: 0.48,
  plains: 0.65,
  forest: 0.72,
  hills: 0.96,
  citadel: 0.88,
  mountains: 1.25,
}

const TERRAIN_ECONOMY: Record<
  TerrainType,
  { gold: number; mana: number; manpower: number }
> = {
  plains: { gold: 5, mana: 1, manpower: 8 },
  forest: { gold: 4, mana: 3, manpower: 6 },
  hills: { gold: 6, mana: 2, manpower: 5 },
  mountains: { gold: 4, mana: 4, manpower: 3 },
  marsh: { gold: 3, mana: 5, manpower: 4 },
  citadel: { gold: 10, mana: 5, manpower: 12 },
}

export const createInitialFactions = (): Record<FactionId, Faction> => ({
  valoria: {
    id: 'valoria',
    name: 'Kingdom of Valoria',
    title: 'Crown of the West',
    color: '#3b82f6',
    secondaryColor: '#facc15',
    emblem: '♛',
    gold: 320,
    mana: 110,
    manpower: 650,
    isPlayer: true,
  },
  ironhold: {
    id: 'ironhold',
    name: 'Ironhold Dominion',
    title: 'Northern Legions',
    color: '#dc2626',
    secondaryColor: '#e2e8f0',
    emblem: '⚔',
    gold: 300,
    mana: 90,
    manpower: 620,
    isPlayer: false,
  },
  sylvan: {
    id: 'sylvan',
    name: 'Sylvan Covenant',
    title: 'Wardens of the Glade',
    color: '#10b981',
    secondaryColor: '#fde047',
    emblem: '❖',
    gold: 300,
    mana: 130,
    manpower: 580,
    isPlayer: false,
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian Spire',
    title: 'Arcane Conclave',
    color: '#9333ea',
    secondaryColor: '#67e8f9',
    emblem: '✧',
    gold: 300,
    mana: 160,
    manpower: 540,
    isPlayer: false,
  },
})

export const generateProvinces = (seed = 1042): Record<string, Province> => {
  const rng = createSeededRandom(seed)
  const bounds = createIslandBounds(18.5, 12.6, 16, rng)

  const jitteredSites = SITE_SEEDS.map((s) => ({
    ...s,
    x: s.x + (rng() - 0.5) * 1.1,
    z: s.z + (rng() - 0.5) * 0.9,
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
    const capitalMult = site.isCapital ? 1.5 : 1

    provinces[id] = {
      id,
      name: PROVINCE_NAMES[i] ?? `March ${i + 1}`,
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

export const createInitialGameState = (seed = 1042): GameState => {
  const factions = createInitialFactions()
  const provinces = generateProvinces(seed)
  const templates: Record<string, FormationTemplate> = {}
  const squads: Record<string, Squad> = {}
  let nextEntityId = 1

  const factionIds: FactionId[] = ['valoria', 'ironhold', 'sylvan', 'obsidian']
  for (const factionId of factionIds) {
    const defaults = createDefaultTemplates(factionId)
    for (const tpl of defaults) {
      templates[tpl.id] = tpl
    }

    const ownedProvinces = Object.values(provinces).filter((p) => p.ownerId === factionId)
    const borderProvinces = ownedProvinces.filter((p) =>
      p.neighbors.some((nId) => provinces[nId].ownerId !== factionId),
    )
    const spawnTargets = borderProvinces.length >= 3 ? borderProvinces : ownedProvinces

    const initialTemplates = [defaults[0], defaults[1], defaults[2]]
    initialTemplates.forEach((tpl, idx) => {
      const prov = spawnTargets[idx % spawnTargets.length]
      const squadId = `sq-${nextEntityId++}`
      const squadName = `${idx + 1}${idx === 0 ? 'st' : idx === 1 ? 'nd' : 'rd'} ${tpl.name}`
      squads[squadId] = createSquadFromTemplate(squadId, squadName, tpl, prov.id)
    })
  }

  return {
    tick: 0,
    paused: true,
    speed: 2,
    playerFactionId: 'valoria',
    factions,
    provinces,
    templates,
    squads,
    battles: {},
    recruitmentQueue: [],
    events: [
      {
        id: 'evt-0',
        tick: 0,
        text: 'The banners are raised. Select a squad and right-click an adjacent province to march!',
        kind: 'recruit',
      },
    ],
    nextEntityId,
    winnerFactionId: null,
  }
}
