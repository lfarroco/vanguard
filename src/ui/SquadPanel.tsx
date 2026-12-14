import { estimateCombatOutcome } from '../game/combat'
import { computeSuppliedProvinces, HALFWAY_THRESHOLD } from '../game/simulation'
import type { CombatForecast, FactionId, GameState } from '../game/types'
import { ALL_UNIT_TYPE_LIST, computeTemplateStats, isTemplateFlying, UNIT_TYPES } from '../game/units'
import { FactionFlag } from './FactionFlag'
import { Tooltip } from './Tooltip'

type SquadPanelProps = {
  state: GameState
  selectedSquadIds: string[]
  leftOffset?: number
  onSelectSingleSquad: (squadId: string) => void
  onCancelMove: (squadId: string) => void
  onSelectBattle: (battleId: string) => void
  onClearSelection: () => void
}

export const SquadPanel = ({
  state,
  selectedSquadIds,
  leftOffset = 12,
  onSelectSingleSquad,
  onCancelMove,
  onSelectBattle,
  onClearSelection,
}: SquadPanelProps) => {
  const squads = selectedSquadIds.map((id) => state.squads[id]).filter(Boolean)
  if (squads.length === 0) return null

  const primary = squads[0]
  const isGroup = squads.length > 1
  const faction = state.factions[primary.factionId]
  const isPlayer = primary.factionId === state.playerFactionId
  const currentProv = state.provinces[primary.provinceId]
  const targetProv = primary.movement ? state.provinces[primary.movement.toProvinceId] : null

  const avgOrgPct = Math.round(
    squads.reduce((sum, s) => sum + (s.org / Math.max(1, s.maxOrg)) * 100, 0) / squads.length,
  )
  const avgHpPct = Math.round(
    squads.reduce((sum, s) => sum + (s.hp / Math.max(1, s.maxHp)) * 100, 0) / squads.length,
  )

  const combinedStats = squads.reduce(
    (acc, sq) => {
      const tpl = state.templates[sq.templateId]
      if (!tpl) return acc
      const st = computeTemplateStats(tpl)
      return {
        meleeAttack: acc.meleeAttack + st.meleeAttack,
        arcaneAttack: acc.arcaneAttack + st.arcaneAttack,
        defense: acc.defense + st.defense,
        breakthrough: acc.breakthrough + st.breakthrough,
      }
    },
    { meleeAttack: 0, arcaneAttack: 0, defense: 0, breakthrough: 0 },
  )

  const anyMoving = squads.some((s) => s.status === 'moving')
  const activeBattleId = squads.find((s) => s.battleId)?.battleId ?? null
  const suppliedByFaction: Record<FactionId, Set<string>> = {
    valoria: computeSuppliedProvinces('valoria', state.provinces),
    ironhold: computeSuppliedProvinces('ironhold', state.provinces),
    neutral: new Set<string>(Object.keys(state.provinces)),
  }
  const supplied = suppliedByFaction[primary.factionId]
  const anyUnsupplied = squads.some((s) => !supplied.has(s.provinceId))
  const isFlying = !isGroup && isTemplateFlying(state.templates[primary.templateId])
  const movingSquads = squads.filter((s) => s.status === 'moving' && s.movement)
  const marchTargetId = movingSquads[0]?.movement?.toProvinceId ?? null
  const marchForecast =
    marchTargetId && movingSquads.length > 0
      ? estimateCombatOutcome(
          movingSquads.map((s) => s.id),
          marchTargetId,
          state,
          suppliedByFaction,
        )
      : null

  const forecastBadge: Record<CombatForecast, { label: string; color: string }> = {
    victory: { label: '✓ Likely Victory', color: '#4ade80' },
    risky: { label: '⚠ Risky Clash', color: '#facc15' },
    defeat: { label: '✕ Likely Defeat', color: '#f87171' },
  }

  return (
    <div
      className="panel"
      style={{
        position: 'absolute',
        bottom: 72,
        left: leftOffset,
        width: 330,
        maxHeight: 'calc(100vh - 170px)',
        display: 'flex',
        flexDirection: 'column',
        zIndex: 25,
        transition: 'left 0.18s ease-out',
      }}
    >
      <div className="panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <FactionFlag factionId={primary.factionId} width={26} height={17} />
          <div>
            <div className="font-display" style={{ fontSize: 14, fontWeight: 700, color: '#fef08a' }}>
              {isGroup ? `${squads.length} Squads Selected` : primary.name}
            </div>
            <div style={{ fontSize: 11, color: faction.color, fontWeight: 600 }}>
              {faction.name} · {currentProv?.name}
              {isFlying && <span style={{ color: '#38bdf8', marginLeft: 6 }}>🦅 Flying</span>}
              {anyUnsupplied && <span style={{ color: '#f87171', marginLeft: 6 }}>⚠ Unsupplied</span>}
            </div>
          </div>
        </div>
        <button className="btn" style={{ padding: '3px 8px' }} onClick={onClearSelection}>
          ✕
        </button>
      </div>

      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, overflowY: 'auto' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
              <span style={{ color: '#86efac' }}>{isGroup ? 'Avg Morale' : 'Morale'}</span>
              <span>
                {isGroup ? `${avgOrgPct}%` : `${Math.round(primary.org)} / ${primary.maxOrg}`}
              </span>
            </div>
            <div className="bar-track" style={{ height: 8 }}>
              <div
                className="bar-fill"
                style={{
                  width: `${avgOrgPct}%`,
                  background: 'linear-gradient(90deg, #16a34a, #4ade80)',
                }}
              />
            </div>
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 3 }}>
              <span style={{ color: '#fcd34d' }}>{isGroup ? 'Avg Strength' : 'Strength (HP)'}</span>
              <span>
                {isGroup ? `${avgHpPct}%` : `${Math.round(primary.hp)} / ${primary.maxHp}`}
              </span>
            </div>
            <div className="bar-track" style={{ height: 8 }}>
              <div
                className="bar-fill"
                style={{
                  width: `${avgHpPct}%`,
                  background: 'linear-gradient(90deg, #d97706, #facc15)',
                }}
              />
            </div>
          </div>
        </div>

        {!isGroup && primary.movement && targetProv && (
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
              />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#94a3b8', marginTop: 3 }}>
              <span>0% Origin</span>
              <span style={{ color: '#facc15' }}>50% Clash Point</span>
              <span>100% Capture</span>
            </div>
            {marchForecast && (
              <div
                style={{
                  marginTop: 6,
                  paddingTop: 5,
                  borderTop: '1px solid rgba(148,163,184,0.18)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 11,
                }}
              >
                <span style={{ color: '#94a3b8' }}>Expected Clash:</span>
                <strong style={{ color: forecastBadge[marchForecast.forecast].color }}>
                  {forecastBadge[marchForecast.forecast].label}
                </strong>
              </div>
            )}
          </div>
        )}

        {isGroup && marchForecast && marchTargetId && (
          <div
            style={{
              padding: '6px 10px',
              borderRadius: 6,
              background: 'rgba(15,23,42,0.8)',
              border: '1px solid rgba(250,204,21,0.28)',
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 11,
            }}
          >
            <span style={{ color: '#cbd5e1' }}>
              Marching on {state.provinces[marchTargetId]?.name}:
            </span>
            <strong style={{ color: forecastBadge[marchForecast.forecast].color }}>
              {forecastBadge[marchForecast.forecast].label}
            </strong>
          </div>
        )}

        {isGroup ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>
              Squads in Stack (click one to isolate):
            </div>
            {squads.map((sq) => {
              const tpl = state.templates[sq.templateId]
              const sqOrgPct = Math.round((sq.org / Math.max(1, sq.maxOrg)) * 100)
              const sqHpPct = Math.round((sq.hp / Math.max(1, sq.maxHp)) * 100)
              return (
                <button
                  key={sq.id}
                  className="btn"
                  style={{
                    flexDirection: 'column',
                    alignItems: 'stretch',
                    gap: 4,
                    padding: '6px 8px',
                    textAlign: 'left',
                    borderLeft: `3px solid ${faction.color}`,
                  }}
                  onClick={() => onSelectSingleSquad(sq.id)}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontWeight: 700, fontSize: 11.5 }}>
                      {tpl?.icon ?? '⚔'} {sq.name}
                    </span>
                    <span style={{ fontSize: 10, color: '#94a3b8' }}>
                      {sq.status === 'moving' && sq.movement
                        ? `March ${Math.round(sq.movement.progress * 100)}%`
                        : sq.status}
                    </span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
                    <div className="bar-track" style={{ height: 4 }}>
                      <div className="bar-fill" style={{ width: `${sqOrgPct}%`, background: '#22c55e' }} />
                    </div>
                    <div className="bar-track" style={{ height: 4 }}>
                      <div className="bar-fill" style={{ width: `${sqHpPct}%`, background: '#f59e0b' }} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, fontSize: 10, color: '#cbd5e1' }}>
                    {ALL_UNIT_TYPE_LIST.filter((u) => sq.unitCounts[u] > 0).map((u) => (
                      <span key={u}>
                        {UNIT_TYPES[u].icon}×{sq.unitCounts[u]}
                      </span>
                    ))}
                  </div>
                </button>
              )
            })}
          </div>
        ) : (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {ALL_UNIT_TYPE_LIST.filter((u) => primary.unitCounts[u] > 0).map((u) => {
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
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, fontSize: 11, color: '#cbd5e1' }}>
          <Tooltip placement="top" title="Melee Attack" body="Combined physical attack dealt each combat tick. Strongest in Charge and Melee phases.">
            <div className="resource-pill" style={{ justifyContent: 'center', padding: '3px 4px', width: '100%' }}>
              ⚔ {combinedStats.meleeAttack}
            </div>
          </Tooltip>
          <Tooltip placement="top" title="Arcane Attack" body="Combined magical attack dealt each combat tick. Spikes during Skirmish and Arcane Volley phases.">
            <div className="resource-pill" style={{ justifyContent: 'center', padding: '3px 4px', width: '100%' }}>
              ✦ {combinedStats.arcaneAttack}
            </div>
          </Tooltip>
          <Tooltip placement="top" title="Defense" body="Combined defense mitigating enemy attacks while defending a province (boosted by terrain).">
            <div className="resource-pill" style={{ justifyContent: 'center', padding: '3px 4px', width: '100%' }}>
              🛡 {combinedStats.defense}
            </div>
          </Tooltip>
          <Tooltip placement="top" title="Breakthrough" body="Combined breakthrough mitigating defender damage while attacking into hostile territory.">
            <div className="resource-pill" style={{ justifyContent: 'center', padding: '3px 4px', width: '100%' }}>
              ⚡ {combinedStats.breakthrough}
            </div>
          </Tooltip>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {activeBattleId && (
            <button
              className="btn btn-danger"
              style={{ flex: 1 }}
              onClick={() => onSelectBattle(activeBattleId)}
            >
              ⚔ Inspect Battle
            </button>
          )}
          {isPlayer && anyMoving && (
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
