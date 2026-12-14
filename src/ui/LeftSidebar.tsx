import { estimateCombatOutcome } from '../game/combat'
import { computeSuppliedProvinces, getSquadWorldPosition, HALFWAY_THRESHOLD } from '../game/simulation'
import type {
  CombatForecast,
  FactionId,
  GameState,
  MapMode,
  ProvinceUpgradeId,
  Vec2,
} from '../game/types'
import {
  ALL_UNIT_TYPE_LIST,
  computeTemplateStats,
  isTemplateFlying,
  TERRAIN_MODIFIERS,
  UNIT_TYPES,
  UPGRADE_DEFINITIONS,
} from '../game/units'
import { FactionFlag, FactionShield } from './FactionFlag'
import { GameIcon, squadIconId, templateIconId } from './GameIcon'
import { Minimap } from './Minimap'
import { Tooltip } from './Tooltip'

type LeftSidebarProps = {
  state: GameState
  mapMode: MapMode
  selectedProvinceId: string | null
  selectedSquadIds: string[]
  onSetMapMode: (mode: MapMode) => void
  onFocusPosition: (pos: Vec2) => void
  onSelectSquad: (squadId: string, additive: boolean) => void
  onSelectMultiple: (squadIds: string[]) => void
  onCancelMove: (squadId: string) => void
  onSelectBattle: (battleId: string) => void
  onBuildUpgrade: (provinceId: string, upgradeId: ProvinceUpgradeId) => void
  onQueueRecruitment: (templateId: string, provinceId: string) => void
}

const FORECAST_BADGE: Record<CombatForecast, { label: string; color: string }> = {
  victory: { label: '✓ Likely Victory', color: '#4ade80' },
  risky: { label: '⚠ Risky Clash', color: '#facc15' },
  defeat: { label: '✕ Likely Defeat', color: '#f87171' },
}

export const LeftSidebar = ({
  state,
  mapMode,
  selectedProvinceId,
  selectedSquadIds,
  onSetMapMode,
  onFocusPosition,
  onSelectSquad,
  onSelectMultiple,
  onCancelMove,
  onSelectBattle,
  onBuildUpgrade,
  onQueueRecruitment,
}: LeftSidebarProps) => {
  const player = state.factions[state.playerFactionId]
  const playerSquads = Object.values(state.squads).filter(
    (s) => s.factionId === state.playerFactionId,
  )
  const squads = selectedSquadIds.map((id) => state.squads[id]).filter(Boolean)
  const selectedProv = selectedProvinceId ? state.provinces[selectedProvinceId] : null
  const playerIdleIds = playerSquads.filter((s) => s.status === 'idle').map((s) => s.id)
  const capitalProv = Object.values(state.provinces).find(
    (p) => p.ownerId === state.playerFactionId && p.isCapital,
  )

  const suppliedByFaction: Record<FactionId, Set<string>> = {
    valoria: computeSuppliedProvinces('valoria', state.provinces),
    ironhold: computeSuppliedProvinces('ironhold', state.provinces),
    neutral: new Set<string>(Object.keys(state.provinces)),
  }

  const primarySq = squads[0] ?? null
  const isGroup = squads.length > 1
  const isPlayerSquad = primarySq?.factionId === state.playerFactionId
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
  const activeBattleId = squads.find((s) => s.battleId)?.battleId ?? null

  const combinedStats = squads.reduce(
    (acc, sq) => {
      const tpl = state.templates[sq.templateId]
      if (!tpl) return acc
      const st = computeTemplateStats(tpl)
      return {
        melee: acc.melee + st.meleeAttack,
        arcane: acc.arcane + st.arcaneAttack,
        defense: acc.defense + st.defense,
        breakthrough: acc.breakthrough + st.breakthrough,
      }
    },
    { melee: 0, arcane: 0, defense: 0, breakthrough: 0 },
  )

  const avgHpPct =
    squads.length > 0
      ? Math.round(
          squads.reduce((sum, s) => sum + (s.hp / Math.max(1, s.maxHp)) * 100, 0) / squads.length,
        )
      : 0
  const avgMorPct =
    squads.length > 0
      ? Math.round(
          squads.reduce((sum, s) => sum + (s.org / Math.max(1, s.maxOrg)) * 100, 0) /
            squads.length,
        )
      : 0

  const isPlayerProv =
    selectedProv !== null &&
    selectedProv.ownerId === state.playerFactionId &&
    !TERRAIN_MODIFIERS[selectedProv.terrain].isImpassable

  const playerTemplates = Object.values(state.templates).filter(
    (t) => t.factionId === state.playerFactionId,
  )
  const provTrainingOrders = selectedProv
    ? state.recruitmentQueue.filter((r) => r.provinceId === selectedProv.id)
    : []

  return (
    <aside className="wc3-sidebar">
      <div
        className="wc3-well"
        style={{
          padding: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          minHeight: 200,
          maxHeight: 350,
          overflowY: 'auto',
          flexShrink: 0,
        }}
      >
        {primarySq ? (
          <>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div
                style={{
                  width: 68,
                  height: 76,
                  borderRadius: '30px 30px 4px 4px',
                  border: '2px solid #9c7a3c',
                  background: 'radial-gradient(circle at 50% 35%, #2b3c54 0%, #0d1118 85%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 3,
                  flexShrink: 0,
                }}
              >
                <FactionFlag factionId={primarySq.factionId} width={22} height={14} />
                <GameIcon
                  id={squadIconId(primarySq, state.templates[primarySq.templateId])}
                  size={48}
                  rounded={4}
                />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  className="font-display"
                  style={{
                    fontSize: 13,
                    fontWeight: 700,
                    color: '#fef08a',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {isGroup ? `${squads.length} Squads` : primarySq.name}
                </div>
                <div style={{ fontSize: 10.5, color: state.factions[primarySq.factionId].color, fontWeight: 700 }}>
                  {state.provinces[primarySq.provinceId]?.name}
                  {!isGroup && isTemplateFlying(state.templates[primarySq.templateId]) && (
                    <span style={{ color: '#38bdf8', marginLeft: 5 }}>🦅 Flying</span>
                  )}
                  {squads.some((s) => !suppliedByFaction[s.factionId].has(s.provinceId)) && (
                    <span style={{ color: '#f87171', marginLeft: 5 }}>⚠ Cut Off</span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 8, marginTop: 4, fontSize: 10.5, fontWeight: 800 }}>
                  <span style={{ color: '#4ade80' }}>
                    {isGroup ? `HP ${avgHpPct}%` : `HP ${Math.round(primarySq.hp)}/${primarySq.maxHp}`}
                  </span>
                  <span style={{ color: '#38bdf8' }}>
                    {isGroup ? `Mor ${avgMorPct}%` : `Mor ${Math.round(primarySq.org)}/${primarySq.maxOrg}`}
                  </span>
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
              <Tooltip title="Melee Attack" body="Physical damage dealt per combat tick.">
                <div className="resource-pill" style={{ justifyContent: 'center', width: '100%', padding: '3px 3px' }}>
                  <GameIcon id="battle" size={18} /> {combinedStats.melee}
                </div>
              </Tooltip>
              <Tooltip title="Arcane Attack" body="Magical damage dealt per combat tick.">
                <div className="resource-pill" style={{ justifyContent: 'center', width: '100%', padding: '3px 3px' }}>
                  <GameIcon id="mages" size={18} /> {combinedStats.arcane}
                </div>
              </Tooltip>
              <Tooltip title="Defense" body="Mitigates enemy attacks on defense.">
                <div className="resource-pill" style={{ justifyContent: 'center', width: '100%', padding: '3px 3px' }}>
                  <GameIcon id="stance_bulwark" size={18} /> {combinedStats.defense}
                </div>
              </Tooltip>
              <Tooltip title="Breakthrough" body="Mitigates defender damage on attack.">
                <div className="resource-pill" style={{ justifyContent: 'center', width: '100%', padding: '3px 3px' }}>
                  <GameIcon id="breakthrough" size={18} /> {combinedStats.breakthrough}
                </div>
              </Tooltip>
            </div>

            {!isGroup && primarySq.movement && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                  <span style={{ color: '#fef08a' }}>
                    {primarySq.status === 'fighting'
                      ? `Clashing → ${state.provinces[primarySq.movement.toProvinceId]?.name}`
                      : `→ ${state.provinces[primarySq.movement.toProvinceId]?.name} (${Math.round(primarySq.movement.progress * 100)}%)`}
                  </span>
                  {marchForecast && (
                    <strong style={{ color: FORECAST_BADGE[marchForecast.forecast].color }}>
                      {FORECAST_BADGE[marchForecast.forecast].label}
                    </strong>
                  )}
                </div>
                <div style={{ position: 'relative', height: 7, background: '#07090b', borderRadius: 2 }}>
                  <div
                    style={{
                      width: `${Math.round(primarySq.movement.progress * 100)}%`,
                      height: '100%',
                      background: primarySq.status === 'fighting' ? '#ef4444' : '#38bdf8',
                    }}
                  />
                  <div
                    style={{
                      position: 'absolute',
                      left: `${HALFWAY_THRESHOLD * 100}%`,
                      top: -1,
                      bottom: -1,
                      width: 2,
                      background: '#facc15',
                    }}
                  />
                </div>
              </div>
            )}

            {isGroup ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {marchForecast && marchTargetId && (
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: FORECAST_BADGE[marchForecast.forecast].color }}>
                    → {state.provinces[marchTargetId]?.name}: {FORECAST_BADGE[marchForecast.forecast].label}
                  </div>
                )}
                {squads.map((sq) => (
                  <button
                    key={sq.id}
                    className="btn"
                    style={{ justifyContent: 'space-between', padding: '4px 7px', fontSize: 10.5 }}
                    onClick={() => onSelectSquad(sq.id, false)}
                  >
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <GameIcon id={squadIconId(sq, state.templates[sq.templateId])} size={16} />
                      {sq.name}
                    </span>
                    <span style={{ color: '#38bdf8' }}>{Math.round(sq.org)}m</span>
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {ALL_UNIT_TYPE_LIST.filter((u) => primarySq.unitCounts[u] > 0).map((u) => (
                  <span
                    key={u}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      padding: '2px 6px',
                      borderRadius: 3,
                      fontSize: 10.5,
                      background: '#1c1a17',
                      border: `1px solid ${UNIT_TYPES[u].color}77`,
                    }}
                  >
                    <GameIcon id={u} size={20} /> {UNIT_TYPES[u].name} ×{primarySq.unitCounts[u]}
                  </span>
                ))}
              </div>
            )}

            {(activeBattleId || (isPlayerSquad && movingSquads.length > 0)) && (
              <div style={{ display: 'flex', gap: 5, marginTop: 2 }}>
                {activeBattleId && (
                  <button
                    className="btn btn-danger"
                    style={{ flex: 1, padding: '4px 6px', fontSize: 11 }}
                    onClick={() => onSelectBattle(activeBattleId)}
                  >
                    ⚔ Inspect Battle
                  </button>
                )}
                {isPlayerSquad && movingSquads.length > 0 && (
                  <button
                    className="btn"
                    style={{ flex: 1, padding: '4px 6px', fontSize: 11 }}
                    onClick={() => movingSquads.forEach((s) => onCancelMove(s.id))}
                  >
                    ■ Halt March
                  </button>
                )}
              </div>
            )}
          </>
        ) : selectedProv ? (
          <>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div
                style={{
                  width: 58,
                  height: 64,
                  borderRadius: '26px 26px 4px 4px',
                  border: '2px solid #9c7a3c',
                  background: 'radial-gradient(circle at 50% 35%, #2b382e 0%, #0d1118 85%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                  flexShrink: 0,
                }}
              >
                <FactionFlag factionId={selectedProv.ownerId} width={26} height={17} />
                <span style={{ fontSize: 9.5, color: '#fef08a', fontWeight: 700 }}>
                  {TERRAIN_MODIFIERS[selectedProv.terrain].label.split(' ')[0]}
                </span>
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="font-display" style={{ fontSize: 13.5, fontWeight: 700, color: '#fef08a' }}>
                  {selectedProv.isCapital ? '♛ ' : ''}
                  {selectedProv.name}
                </div>
                <div style={{ fontSize: 10.5, color: state.factions[selectedProv.ownerId].color, fontWeight: 700 }}>
                  {state.factions[selectedProv.ownerId].name}
                  {selectedProv.isControlPoint && !selectedProv.isCapital && ' · ★'}
                </div>
                <div style={{ fontSize: 10.5, color: '#4ade80', marginTop: 2 }}>
                  {TERRAIN_MODIFIERS[selectedProv.terrain].isImpassable
                    ? 'Ground Blocked (Flying Only)'
                    : `Def +${Math.round((TERRAIN_MODIFIERS[selectedProv.terrain].defenseBonus + (selectedProv.hasFort ? 0.2 : 0)) * 100)}%`}
                </div>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4 }}>
              <div className="resource-pill" style={{ justifyContent: 'center' }}>
                <GameIcon id="gold" size={18} /> +{selectedProv.goldIncome + (selectedProv.hasMarket ? 6 : 0)}
              </div>
              <div className="resource-pill" style={{ justifyContent: 'center' }}>
                <GameIcon id="mana" size={18} /> +{selectedProv.manaIncome + (selectedProv.hasSpire ? 6 : 0)}
              </div>
              <div className="resource-pill" style={{ justifyContent: 'center' }}>
                <GameIcon id="manpower" size={18} /> +{selectedProv.manpowerIncome + (selectedProv.hasMarket ? 6 : 0)}
              </div>
            </div>

            {selectedProv.campReward && (
              <div
                style={{
                  padding: '5px 7px',
                  borderRadius: 3,
                  background: 'rgba(120,53,15,0.4)',
                  border: '1px solid #c9a24b',
                  fontSize: 10.5,
                }}
              >
                <strong style={{ color: '#fef08a' }}>☠ {selectedProv.campReward.label}:</strong>{' '}
                <span style={{ color: '#facc15' }}>+{selectedProv.campReward.gold}g</span>{' '}
                <span style={{ color: '#c084fc' }}>+{selectedProv.campReward.mana}✦</span>{' '}
                <span style={{ color: '#38bdf8' }}>+{selectedProv.campReward.manpower}mp</span>
              </div>
            )}

            {isPlayerProv && (
              <>
                <div className="wc3-command-grid">
                  {(['fort', 'market', 'spire'] as ProvinceUpgradeId[]).map((uId) => {
                    const def = UPGRADE_DEFINITIONS[uId]
                    const built =
                      (uId === 'fort' && selectedProv.hasFort) ||
                      (uId === 'market' && selectedProv.hasMarket) ||
                      (uId === 'spire' && selectedProv.hasSpire)
                    const canAfford =
                      !built && player.gold >= def.goldCost && player.mana >= def.manaCost
                    return (
                      <Tooltip key={uId} title={def.name} body={def.summary}>
                        <button
                          className="wc3-cmd-btn"
                          style={{ width: '100%', height: 54, borderColor: built ? '#facc15' : undefined }}
                          disabled={!canAfford}
                          onClick={() => onBuildUpgrade(selectedProv.id, uId)}
                        >
                          <GameIcon id={uId} size={30} />
                          <span>{built ? 'Built' : `${def.goldCost}g`}</span>
                        </button>
                      </Tooltip>
                    )
                  })}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: 10.5, color: '#fef08a', fontWeight: 700 }}>
                    Raise Squad Here
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                    {playerTemplates.map((tpl) => {
                      const st = computeTemplateStats(tpl)
                      const canAfford =
                        player.gold >= st.goldCost &&
                        player.mana >= st.manaCost &&
                        player.manpower >= st.manpowerCost
                      return (
                        <Tooltip
                          key={tpl.id}
                          title={`Raise ${tpl.name}`}
                          body={`HP ${st.maxHp} · Morale ${st.maxOrg} · Cost: ${st.goldCost}g${st.manaCost > 0 ? ` ${st.manaCost}✦` : ''} ${st.manpowerCost}mp · Trains in ${st.trainTicks}t.`}
                        >
                          <button
                            className="wc3-cmd-btn"
                            style={{
                              width: '100%',
                              height: 50,
                              flexDirection: 'row',
                              justifyContent: 'flex-start',
                              gap: 6,
                              padding: '4px 6px',
                              textAlign: 'left',
                            }}
                            disabled={!canAfford}
                            onClick={() => onQueueRecruitment(tpl.id, selectedProv.id)}
                          >
                            <GameIcon id={templateIconId(tpl)} size={32} />
                            <div style={{ minWidth: 0, overflow: 'hidden' }}>
                              <div style={{ fontSize: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {tpl.name.split(' ')[0]}
                              </div>
                              <div style={{ fontSize: 9.5, color: '#facc15' }}>
                                {st.goldCost}g{st.manaCost > 0 ? ` · ${st.manaCost}✦` : ''}
                              </div>
                            </div>
                          </button>
                        </Tooltip>
                      )
                    })}
                  </div>
                </div>

                {provTrainingOrders.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    {provTrainingOrders.map((order) => {
                      const tpl = state.templates[order.templateId]
                      const pct = Math.round(
                        ((order.totalTicks - order.ticksRemaining) / Math.max(1, order.totalTicks)) *
                          100,
                      )
                      return (
                        <div key={order.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
                            <span style={{ color: '#fef08a' }}>Training {tpl?.name}</span>
                            <span style={{ color: '#38bdf8' }}>{order.ticksRemaining}t</span>
                          </div>
                          <div className="bar-track" style={{ height: 5 }}>
                            <div className="bar-fill" style={{ width: `${pct}%`, background: '#facc15' }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </>
            )}

            {Object.values(state.squads)
              .filter((s) => s.provinceId === selectedProv.id)
              .map((sq) => (
                <button
                  key={sq.id}
                  className="btn"
                  style={{ justifyContent: 'space-between', padding: '4px 7px', fontSize: 10.5 }}
                  onClick={(e) => onSelectSquad(sq.id, e.shiftKey)}
                >
                  <span>
                    {state.templates[sq.templateId]?.icon ?? '⚔'} {sq.name}
                  </span>
                  <span style={{ color: '#38bdf8' }}>{Math.round(sq.org)}/{sq.maxOrg}</span>
                </button>
              ))}
          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, flex: 1, textAlign: 'center', padding: '6px 4px' }}>
            <FactionShield factionId={state.playerFactionId} size={46} />
            <div className="font-display" style={{ fontSize: 13, color: '#fef08a' }}>
              {player.name}
            </div>
            <div style={{ fontSize: 11, color: '#c4b8a1', lineHeight: 1.4 }}>
              Select a squad below or drag-box on the map. Right-click any province to march or attack (50% Clash).
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flex: 1, minHeight: 0 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="font-display" style={{ fontSize: 11, color: '#fef08a' }}>
            Forces ({playerSquads.length})
          </span>
          <button
            className="btn"
            style={{ padding: '2px 7px', fontSize: 10 }}
            disabled={playerIdleIds.length === 0}
            onClick={() => onSelectMultiple(playerIdleIds)}
          >
            ★ Idle ({playerIdleIds.length})
          </button>
        </div>
        <div
          className="wc3-well"
          style={{
            padding: 5,
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 5,
            overflowY: 'auto',
            alignContent: 'start',
            flex: 1,
          }}
        >
          {playerSquads.map((sq) => {
            const tpl = state.templates[sq.templateId]
            const selected = selectedSquadIds.includes(sq.id)
            const hpPct = Math.round((sq.hp / Math.max(1, sq.maxHp)) * 100)
            const morPct = Math.round((sq.org / Math.max(1, sq.maxOrg)) * 100)
            const statusColor =
              sq.status === 'fighting'
                ? '#ef4444'
                : sq.status === 'moving'
                  ? '#38bdf8'
                  : sq.status === 'retreating'
                    ? '#94a3b8'
                    : '#4ade80'
            return (
              <Tooltip
                key={sq.id}
                title={sq.name}
                body={`${state.provinces[sq.provinceId]?.name} · HP ${Math.round(sq.hp)}/${sq.maxHp} · Morale ${Math.round(sq.org)}/${sq.maxOrg}`}
              >
                <button
                  className={`wc3-hero-card ${selected ? 'selected' : ''}`}
                  style={{ width: '100%' }}
                  onClick={(e) => {
                    onSelectSquad(sq.id, e.shiftKey)
                    onFocusPosition(getSquadWorldPosition(sq, state.provinces))
                  }}
                >
                    <div
                      style={{
                        position: 'relative',
                        width: '100%',
                        height: 50,
                        borderRadius: 2,
                        background: '#080a0c',
                        border: '1px solid #5c4b2c',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <GameIcon id={squadIconId(sq, tpl)} size={44} rounded={3} />
                      <span
                        style={{
                          position: 'absolute',
                          top: 2,
                          right: 2,
                          width: 7,
                          height: 7,
                          borderRadius: 999,
                          background: statusColor,
                          border: '1px solid #090d12',
                        }}
                      />
                    </div>
                  <div className="bar-track" style={{ height: 3 }}>
                    <div className="bar-fill" style={{ width: `${hpPct}%`, background: '#22c55e' }} />
                  </div>
                  <div className="bar-track" style={{ height: 3 }}>
                    <div className="bar-fill" style={{ width: `${morPct}%`, background: '#38bdf8' }} />
                  </div>
                </button>
              </Tooltip>
            )
          })}
        </div>
      </div>

      <div
        className="wc3-well"
        style={{
          height: 82,
          padding: '4px 7px',
          overflowY: 'auto',
          display: 'flex',
          flexDirection: 'column',
          gap: 2,
          flexShrink: 0,
        }}
      >
        {state.events.slice(0, 6).map((ev) => (
          <div
            key={ev.id}
            style={{
              fontSize: 10,
              color:
                ev.kind === 'conquest'
                  ? '#4ade80'
                  : ev.kind === 'combat'
                    ? '#fca5a5'
                    : ev.kind === 'shatter'
                      ? '#f87171'
                      : '#d6cbb8',
              cursor: ev.provinceId ? 'pointer' : 'default',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
            onClick={() => {
              if (ev.provinceId && state.provinces[ev.provinceId]) {
                onFocusPosition(state.provinces[ev.provinceId].center)
              }
            }}
          >
            <span style={{ color: '#8a6d3b', marginRight: 4 }}>[T{ev.tick}]</span>
            {ev.text}
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flexShrink: 0 }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto', gap: 4 }}>
          <button
            className={`btn ${mapMode === 'political' ? 'btn-active' : ''}`}
            style={{ padding: '4px 6px', fontSize: 11 }}
            onClick={() => onSetMapMode('political')}
          >
            <GameIcon id="political" size={18} /> Political
          </button>
          <button
            className={`btn ${mapMode === 'terrain' ? 'btn-active' : ''}`}
            style={{ padding: '4px 6px', fontSize: 11 }}
            onClick={() => onSetMapMode('terrain')}
          >
            <GameIcon id="terrain" size={18} /> Terrain
          </button>
          <Tooltip placement="top" title="Center on Capital" body="Focus camera on Valenhold.">
            <button
              className="btn"
              style={{ padding: '4px 6px' }}
              onClick={() => {
                if (capitalProv) onFocusPosition(capitalProv.center)
              }}
            >
              <GameIcon id="castle" size={19} />
            </button>
          </Tooltip>
        </div>

        <Minimap
          state={state}
          mapMode={mapMode}
          selectedProvinceId={selectedProvinceId}
          onFocusPosition={onFocusPosition}
        />
      </div>
    </aside>
  )
}
