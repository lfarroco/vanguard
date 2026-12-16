import type { GameSettings, GameState, MapId } from './types'

const SETTINGS_KEY = 'vanguard_settings_v1'
const SAVE_KEY = 'vanguard_autosave_v1'
const COMPLETED_MAPS_KEY = 'vanguard_completed_maps_v1'

export const DEFAULT_GAME_SETTINGS: GameSettings = {
  recruitTimeMult: 1.0,
  resourceIncomeMult: 1.0,
  manpowerIncomeMult: 1.0,
  upkeepMult: 1.0,
  moraleRecoveryMult: 1.0,
  truceDays: 15,
  tiltShift: true,
  musicEnabled: true,
}

export const normalizeGameSettings = (partial?: Partial<GameSettings>): GameSettings => ({
  recruitTimeMult: clamp(partial?.recruitTimeMult ?? DEFAULT_GAME_SETTINGS.recruitTimeMult, 0.5, 2.5),
  resourceIncomeMult: clamp(partial?.resourceIncomeMult ?? DEFAULT_GAME_SETTINGS.resourceIncomeMult, 0.5, 2.0),
  manpowerIncomeMult: clamp(partial?.manpowerIncomeMult ?? DEFAULT_GAME_SETTINGS.manpowerIncomeMult, 0.5, 2.0),
  upkeepMult: clamp(partial?.upkeepMult ?? DEFAULT_GAME_SETTINGS.upkeepMult, 0.5, 2.0),
  moraleRecoveryMult: clamp(partial?.moraleRecoveryMult ?? DEFAULT_GAME_SETTINGS.moraleRecoveryMult, 0.5, 2.0),
  truceDays: Math.round(clamp(partial?.truceDays ?? DEFAULT_GAME_SETTINGS.truceDays, 0, 30)),
  tiltShift: partial?.tiltShift ?? DEFAULT_GAME_SETTINGS.tiltShift,
  musicEnabled: partial?.musicEnabled ?? DEFAULT_GAME_SETTINGS.musicEnabled,
})

const clamp = (v: number, min: number, max: number): number =>
  Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min

export const loadGameSettings = (): GameSettings => {
  if (typeof window === 'undefined') return { ...DEFAULT_GAME_SETTINGS }
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY)
    if (!raw) return { ...DEFAULT_GAME_SETTINGS }
    return normalizeGameSettings(JSON.parse(raw) as Partial<GameSettings>)
  } catch {
    return { ...DEFAULT_GAME_SETTINGS }
  }
}

export const saveGameSettings = (settings: GameSettings): void => {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(normalizeGameSettings(settings)))
  } catch {
    return
  }
}

export const saveCampaign = (state: GameState): void => {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify({ ...state, paused: true }))
  } catch {
    return
  }
}

export const loadSavedCampaign = (): GameState | null => {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.localStorage.getItem(SAVE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<GameState>
    if (!parsed || typeof parsed.tick !== 'number' || !parsed.provinces || !parsed.factions || !parsed.squads) {
      return null
    }
    return {
      ...(parsed as GameState),
      mapId: parsed.mapId ?? 'crownreach',
      paused: true,
      settings: normalizeGameSettings(parsed.settings),
    }
  } catch {
    return null
  }
}

export const clearSavedCampaign = (): void => {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.removeItem(SAVE_KEY)
  } catch {
    return
  }
}

export const loadCompletedMaps = (): MapId[] => {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(COMPLETED_MAPS_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as MapId[]) : []
  } catch {
    return []
  }
}

export const markMapCompleted = (mapId: MapId): MapId[] => {
  const existing = loadCompletedMaps()
  if (existing.includes(mapId)) return existing
  const next = [...existing, mapId]
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(COMPLETED_MAPS_KEY, JSON.stringify(next))
    } catch {
      return next
    }
  }
  return next
}
