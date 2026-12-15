import { countFactionHeroes, getSquadWorldPosition } from '../game/simulation'
import type { GameState, Vec2 } from '../game/types'
import { MAX_GROUP_SIZE, MAX_HEROES } from '../game/units'
import { GameIcon, squadIconId } from './GameIcon'

type GroupsBarProps = {
  state: GameState
  selectedSquadIds: string[]
  onSelectSquad: (squadId: string, additive: boolean) => void
  onFocusPosition: (pos: Vec2) => void
}

export const GroupsBar = ({
  state,
  selectedSquadIds,
  onSelectSquad,
  onFocusPosition,
}: GroupsBarProps) => {
  const groups = Object.values(state.squads).filter(
    (s) => s.factionId === state.playerFactionId && s.isGroup,
  )
  const heroCount = countFactionHeroes(state, state.playerFactionId)
  if (groups.length === 0) return null

  return (
    <div className="groups-bar">
      <div
        className="resource-pill"
        style={{
          padding: '4px 8px',
          fontSize: 10.5,
          fontWeight: 700,
          color: '#fef08a',
          borderColor: '#8a6d3b',
          alignSelf: 'center',
          flexShrink: 0,
        }}
        title="Active Heroes / Hero Cap"
      >
        ♛ {heroCount}/{MAX_HEROES}
      </div>
      {groups.map((grp) => {
        const isSelected = selectedSquadIds.includes(grp.id)
        const hero = grp.members.find((m) => m.isHero)
        const orgPct = Math.round((grp.org / Math.max(1, grp.maxOrg)) * 100)
        const hpPct = Math.round((grp.hp / Math.max(1, grp.maxHp)) * 100)
        const hasPromotable =
          heroCount < MAX_HEROES && grp.members.some((m) => !m.isHero && m.xp >= m.maxXp)

        return (
          <button
            key={grp.id}
            className={`group-card ${isSelected ? 'selected' : ''}`}
            onClick={(e) => {
              onSelectSquad(grp.id, e.shiftKey)
              onFocusPosition(getSquadWorldPosition(grp, state.provinces))
            }}
          >
            <div style={{ position: 'relative', flexShrink: 0 }}>
              <GameIcon id={squadIconId(grp)} size={32} rounded={4} />
              <span className="group-hero-crown">♛</span>
            </div>
            <div style={{ flex: 1, minWidth: 0, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 2 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
                <span
                  className="font-display"
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: '#fef08a',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {grp.name}
                </span>
                <span style={{ fontSize: 9.5, color: '#94a3b8', flexShrink: 0 }}>
                  {grp.members.length}/{MAX_GROUP_SIZE}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9.5, color: '#cbd5e1' }}>
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {hero ? hero.name : grp.name}
                </span>
                {hasPromotable && <span style={{ color: '#facc15', fontWeight: 800 }}>★</span>}
                {!hasPromotable && grp.status === 'fighting' && <span style={{ color: '#f87171' }}>⚔</span>}
                {!hasPromotable && grp.status === 'fortifying' && (
                  <span style={{ color: '#38bdf8' }}>
                    {(grp.entrenchProgress ?? 0) >= 100 ? '🛡' : `${Math.round(grp.entrenchProgress ?? 0)}%`}
                  </span>
                )}
              </div>
              <div className="bar-track" style={{ height: 3 }}>
                <div className="bar-fill" style={{ width: `${orgPct}%`, background: '#22c55e' }} />
              </div>
              <div className="bar-track" style={{ height: 3 }}>
                <div className="bar-fill" style={{ width: `${hpPct}%`, background: '#f59e0b' }} />
              </div>
            </div>
          </button>
        )
      })}
    </div>
  )
}
