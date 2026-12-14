import { HALFWAY_THRESHOLD } from '../game/simulation'
import type { GameState } from '../game/types'
import { computeTemplateStats, UNIT_TYPE_LIST, UNIT_TYPES } from '../game/units'
import { Tooltip } from './Tooltip'

type SquadPanelProps = {
  state: GameState
  selectedSquadIds: string[]
  onCancelMove: (squadId: string) => void
  onSelectBattle: (battleId: string) => void
  onClearSelection: () => void
}

export const SquadPanel = ({
  state,
  selectedSquadIds,
  onCancelMove,
  onSelectBattle,
  onClearSelection,
}: SquadPanelProps) => {
  const squads = selectedSquadIds.map((id) => state.squads[id]).filter(Boolean)
  if (squads.length === 0) return null

  const primary = squads[0]
  const faction = state.factions[primary.factionId]
  const tpl = state.templates[primary.templateId]
  const stats = tpl ? computeTemplateStats(tpl) : null
  const isPlayer = primary.factionId === state.playerFactionId
  const currentProv = state.provinces[primary.provinceId]
  const targetProv = primary.movement ? state.provinces[primary.movement.toProvinceId] : null

  return (
    <div
      className="panel"
      style={{
        position: 'absolute',
        bottom: 72,
        left: 12,
        width: 318,
        zIndex: 25,
      }}
    >
      <div className="panel-header">
        <div>
          <div className="font-display" style={{ fontSize: 14, fontWeight: 700, color: '#fef08a' }}>
            {squads.length > 1 ? `${squads.length} Squads Selected` : primary.name}
          </div>
          <div style={{ fontSize: 11, color: faction.color, fontWeight: 600 }}>
            {faction.emblem} {faction.name} · {currentProv?.name}
          </div>
        </div>
        <button className="btn" style={{ padding: '3px 8px' }} onClick={onClearSelection}>
          ✕
        </button>
      </div>

      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
              <span style={{ color: '#86efac' }}>Organization</span>
              <span>
                {Math.round(primary.org)} / {primary.maxOrg}
              </span>
            </div>
            <div className="bar-track" style={{ height: 8 }}>
              <div
                className="bar-fill"
                style={{
                  width: `${(primary.org / Math.max(1, primary.maxOrg)) * 100}%`,
                  background: 'linear-gradient(90deg, #16a34a, #4ade80)',
                }}
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
              <span style={{ color: '#fcd34d' }}>Strength (HP)</span>
              <span>
                {Math.round(primary.hp)} / {primary.maxHp}
              </span>
            </div>
            <div className="bar-track" style={{ height: 8 }}>
              <div
                className="bar-fill"
                style={{
                  width: `${(primary.hp / Math.max(1, primary.maxHp)) * 100}%`,
                  background: 'linear-gradient(90deg, #d97706, #facc15)',
                }}
              />
            </div>
          </div>
        </div>

        {primary.movement && targetProv && (
          <div
            style={{
              padding: '8px 10px',
              borderRadius: 6,
              background: 'rgba(15,23,42,0.8)',
              border: '1px solid rgba(250,204,21,0.28)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 5 }}>
              <span style={{ fontWeight: 600, color: '#fef08a' }}>
                {primary.status === 'retreating'
                  ? primary.movement.isReversing
                    ? `Retreating back to ${currentProv?.name}`
                    : `Retreating to ${targetProv.name}`
                  : primary.status === 'fighting'
                    ? `Clashing halfway to ${targetProv.name}!`
                    : `Marching to ${targetProv.name}`}
              </span>
              <span>{Math.round(primary.movement.progress * 100)}%</span>
            </div>

            <div style={{ position: 'relative', height: 10, background: '#0f172a', borderRadius: 999 }}>
              <div
                style={{
                  width: `${Math.round(primary.movement.progress * 100)}%`,
                  height: '100%',
                  borderRadius: 999,
                  background:
                    primary.status === 'fighting'
                      ? '#ef4444'
                      : primary.status === 'retreating'
                        ? '#94a3b8'
                        : '#38bdf8',
                  transition: 'width 0.15s ease',
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  left: `${HALFWAY_THRESHOLD * 100}%`,
                  top: -2,
                  bottom: -2,
                  width: 2,
                  background: '#facc15',
                }}
                title="50% Halfway Combat Trigger"
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#94a3b8', marginTop: 3 }}>
              <span>0% Origin</span>
              <span style={{ color: '#facc15' }}>50% Clash Point</span>
              <span>100% Capture</span>
            </div>
          </div>
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
          {UNIT_TYPE_LIST.filter((u) => primary.unitCounts[u] > 0).map((u) => {
            const def = UNIT_TYPES[u]
            return (
              <span
                key={u}
                style={{
                  padding: '3px 7px',
                  borderRadius: 5,
                  fontSize: 11,
                  background: 'rgba(30,41,59,0.85)',
                  border: `1px solid ${def.color}66`,
                  color: '#f8fafc',
                }}
              >
                {def.icon} {def.name} ×{primary.unitCounts[u]}
              </span>
            )
          })}
        </div>

        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, fontSize: 11, color: '#cbd5e1' }}>
            <Tooltip placement="top" title="Melee Attack" body="Physical damage dealt each combat tick. Strongest in Charge and Melee phases.">
              <div className="resource-pill" style={{ justifyContent: 'center', padding: '3px 4px', width: '100%' }}>
                ⚔ {stats.meleeAttack}
              </div>
            </Tooltip>
            <Tooltip placement="top" title="Arcane Attack" body="Magical damage dealt each combat tick. Spikes during Skirmish and Arcane Volley phases.">
              <div className="resource-pill" style={{ justifyContent: 'center', padding: '3px 4px', width: '100%' }}>
                ✦ {stats.arcaneAttack}
              </div>
            </Tooltip>
            <Tooltip placement="top" title="Defense" body="Mitigates incoming enemy attacks while defending a province (boosted by terrain).">
              <div className="resource-pill" style={{ justifyContent: 'center', padding: '3px 4px', width: '100%' }}>
                🛡 {stats.defense}
              </div>
            </Tooltip>
            <Tooltip placement="top" title="Breakthrough" body="Mitigates incoming defender damage while attacking into hostile territory.">
              <div className="resource-pill" style={{ justifyContent: 'center', padding: '3px 4px', width: '100%' }}>
                ⚡ {stats.breakthrough}
              </div>
            </Tooltip>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8 }}>
          {primary.battleId && (
            <button
              className="btn btn-danger"
              style={{ flex: 1 }}
              onClick={() => onSelectBattle(primary.battleId!)}
            >
              ⚔ Inspect Battle
            </button>
          )}
          {isPlayer && primary.status === 'moving' && (
            <button
              className="btn"
              style={{ flex: 1 }}
              onClick={() => squads.forEach((s) => onCancelMove(s.id))}
            >
              ■ Halt March
            </button>
          )}
        </div>

        {isPlayer && (
          <div style={{ fontSize: 11, color: '#94a3b8' }}>
            Right-click any province to plot a march or attack. Combat triggers at 50% progress; attack from 2+ borders for a Flanking bonus!
          </div>
        )}
      </div>
    </div>
  )
}
