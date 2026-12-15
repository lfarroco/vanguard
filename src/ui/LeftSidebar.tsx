import { useMemo, useState } from 'react'
import { estimateCombatOutcome } from '../game/combat'
import {
  canRecruitInProvince,
  computeAttritionRate,
  computeSuppliedProvinces,
  computeVisibleProvinces,
  countFactionHeroes,
  getProvinceSupplyLimit,
  HALFWAY_THRESHOLD,
} from '../game/simulation'
import type {
  CombatForecast,
  FactionId,
  GameState,
  MapMode,
  ProvinceUpgradeId,
  UnitTypeId,
  Vec2,
} from '../game/types'
import {
  computeMaxFortifyBonus,
  computeSquadFortifyBonus,
  computeSquadStats,
  isSquadFlying,
  MAX_GROUP_SIZE,
  MAX_HEROES,
  TERRAIN_MODIFIERS,
  UNIT_TYPE_LIST,
  UNIT_TYPES,
  UPGRADE_DEFINITIONS,
} from '../game/units'
import { FactionFlag, FactionShield } from './FactionFlag'
import { GameIcon, squadIconId } from './GameIcon'
import { Minimap } from './Minimap'
import { Tooltip } from './Tooltip'

type LeftSidebarProps = {
  state: GameState
  mapMode: MapMode
  selectedProvinceId: string | null
  selectedSquadIds: string[]
  mobileOpen?: boolean
  onSetMapMode: (mode: MapMode) => void
  onFocusPosition: (pos: Vec2) => void
  onSelectSquad: (squadId: string, additive: boolean) => void
  onCancelMove: (squadId: string) => void
  onToggleFortify: (squadIds: string[]) => void
  onPromoteMember: (squadId: string, memberId: string) => void
  onJoinGroup: (soloSquadId: string, targetGroupId: string) => void
  onGatherIntoGroup: (groupId: string) => void
  onDetachMember: (groupId: string, memberId: string) => void
  onTransferMember: (fromGroupId: string, memberId: string, toGroupId: string) => void
  onSelectBattle: (battleId: string) => void
  onBuildUpgrade: (provinceId: string, upgradeId: ProvinceUpgradeId) => void
  onQueueRecruitment: (unitType: UnitTypeId, provinceId: string) => void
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
  mobileOpen = false,
  onSetMapMode,
  onFocusPosition,
  onSelectSquad,
  onCancelMove,
  onToggleFortify,
  onPromoteMember,
  onJoinGroup,
  onGatherIntoGroup,
  onDetachMember,
  onTransferMember,
  onSelectBattle,
  onBuildUpgrade,
  onQueueRecruitment,
}: LeftSidebarProps) => {
  const [dragPayload, setDragPayload] = useState<{
    kind: 'solo' | 'member'
    squadId: string
    memberId?: string
  } | null>(null)
  const [dropZoneId, setDropZoneId] = useState<string | null>(null)

  const handleDropOnFree = () => {
    if (dragPayload && dragPayload.kind === 'member' && dragPayload.memberId) {
      onDetachMember(dragPayload.squadId, dragPayload.memberId)
    }
    setDragPayload(null)
    setDropZoneId(null)
  }

  const handleDropOnGroup = (targetGroupId: string) => {
    if (!dragPayload) return
    if (dragPayload.kind === 'solo') {
      onJoinGroup(dragPayload.squadId, targetGroupId)
    } else if (
      dragPayload.kind === 'member' &&
      dragPayload.memberId &&
      dragPayload.squadId !== targetGroupId
    ) {
      onTransferMember(dragPayload.squadId, dragPayload.memberId, targetGroupId)
    }
    setDragPayload(null)
    setDropZoneId(null)
  }

  const player = state.factions[state.playerFactionId]
  const playerHeroCount = countFactionHeroes(state, state.playerFactionId)
  const underHeroCap = playerHeroCount < MAX_HEROES
  const squads = selectedSquadIds.map((id) => state.squads[id]).filter(Boolean)
  const selectedProv = selectedProvinceId ? state.provinces[selectedProvinceId] : null
  const capitalProv = Object.values(state.provinces).find(
    (p) => p.ownerId === state.playerFactionId && p.isCapital,
  )

  const suppliedByFaction: Record<FactionId, Set<string>> = useMemo(
    () => ({
      valoria: computeSuppliedProvinces('valoria', state.provinces),
      ironhold: computeSuppliedProvinces('ironhold', state.provinces),
      neutral: new Set<string>(Object.keys(state.provinces)),
    }),
    [state.provinces],
  )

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
      const st = computeSquadStats(sq.members)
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

  const visibleProvs = computeVisibleProvinces(
    state.playerFactionId,
    state.provinces,
    state.squads,
  )
  const isSelectedProvVisible = selectedProv ? visibleProvs.has(selectedProv.id) : true

  const provTrainingOrders = selectedProv
    ? state.recruitmentQueue.filter((r) => r.provinceId === selectedProv.id)
    : []

  const joinableGroups =
    primarySq && !isGroup && isPlayerSquad && !primarySq.isGroup && primarySq.status !== 'fighting' && primarySq.status !== 'retreating'
      ? Object.values(state.squads).filter(
          (g) =>
            g.id !== primarySq.id &&
            g.factionId === state.playerFactionId &&
            g.isGroup &&
            g.provinceId === primarySq.provinceId &&
            g.status !== 'fighting' &&
            g.status !== 'retreating' &&
            g.members.length + primarySq.members.length <= MAX_GROUP_SIZE,
        )
      : []

  return (
    <aside className={`wc3-sidebar ${mobileOpen ? 'mobile-open' : ''}`}>
      <div
        className="wc3-well"
        style={{
          padding: 8,
          display: 'flex',
          flexDirection: 'column',
          gap: 7,
          flex: 1,
          minHeight: 200,
          overflowY: 'auto',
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
                  id={squadIconId(primarySq)}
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
                  {isGroup ? `${squads.length} Squads` : `${primarySq.isGroup ? '♛ ' : ''}${primarySq.name}`}
                </div>
                <div style={{ fontSize: 10.5, color: state.factions[primarySq.factionId].color, fontWeight: 700 }}>
                  {state.provinces[primarySq.provinceId]?.name}
                  {!isGroup && primarySq.isGroup && (
                    <span style={{ color: '#facc15', marginLeft: 5 }}>
                      Group {primarySq.members.length}/{MAX_GROUP_SIZE}
                    </span>
                  )}
                  {!isGroup && isSquadFlying(primarySq.members) && (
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
                      <GameIcon id={squadIconId(sq)} size={16} />
                      {sq.name}
                    </span>
                    <span style={{ color: '#38bdf8' }}>{Math.round(sq.org)}m</span>
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ fontSize: 10, color: '#fef08a', fontWeight: 700 }}>
                  {primarySq.isGroup ? `Group Roster (${primarySq.members.length}/${MAX_GROUP_SIZE})` : 'Unit'}
                </div>
                {primarySq.members.map((m) => {
                  const xpPct = Math.round((m.xp / Math.max(1, m.maxXp)) * 100)
                  const canPromote =
                    isPlayerSquad &&
                    underHeroCap &&
                    !m.isHero &&
                    m.xp >= m.maxXp &&
                    primarySq.status !== 'fighting' &&
                    primarySq.status !== 'retreating'
                  const canDetach =
                    isPlayerSquad &&
                    primarySq.isGroup &&
                    !m.isHero &&
                    primarySq.members.length > 1 &&
                    primarySq.status !== 'fighting' &&
                    primarySq.status !== 'retreating'
                  return (
                    <div
                      key={m.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 6px',
                        borderRadius: 4,
                        background: m.isHero ? 'rgba(180, 130, 30, 0.16)' : '#1a1815',
                        border: `1px solid ${m.isHero ? '#c9a24b' : `${UNIT_TYPES[m.unitType].color}55`}`,
                      }}
                    >
                      <GameIcon id={m.unitType} size={22} rounded={3} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, fontWeight: 700 }}>
                          <span
                            style={{
                              color: m.isHero ? '#fef08a' : '#e2e8f0',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            {m.isHero ? `♛ ${m.name}` : m.name}
                          </span>
                          {m.isHero ? (
                            <span style={{ color: '#facc15', fontSize: 9.5 }}>HERO</span>
                          ) : (
                            <span style={{ color: canPromote ? '#facc15' : '#94a3b8', fontSize: 9.5 }}>
                              {m.xp}/{m.maxXp} XP
                            </span>
                          )}
                        </div>
                        {!m.isHero && (
                          <div className="bar-track" style={{ height: 3, marginTop: 2 }}>
                            <div
                              className="bar-fill"
                              style={{
                                width: `${xpPct}%`,
                                background: canPromote ? '#facc15' : '#a855f7',
                              }}
                            />
                          </div>
                        )}
                      </div>
                      {canPromote && (
                        <button
                          className="btn btn-gold"
                          style={{ padding: '2px 6px', fontSize: 9.5 }}
                          onClick={() => onPromoteMember(primarySq.id, m.id)}
                        >
                          ★ Hero
                        </button>
                      )}
                      {!canPromote && canDetach && (
                        <button
                          className="btn"
                          style={{ padding: '2px 5px', fontSize: 9.5 }}
                          onClick={() => onDetachMember(primarySq.id, m.id)}
                        >
                          Split
                        </button>
                      )}
                    </div>
                  )
                })}
                {joinableGroups.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 3, marginTop: 2 }}>
                    {joinableGroups.map((g) => (
                      <button
                        key={g.id}
                        className="btn btn-gold"
                        style={{ padding: '4px 7px', fontSize: 10.5 }}
                        onClick={() => onJoinGroup(primarySq.id, g.id)}
                      >
                        + Join {g.name} ({g.members.length}/{MAX_GROUP_SIZE})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {isPlayerSquad && primarySq.status === 'fortifying' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5 }}>
                  <span style={{ color: '#38bdf8', fontWeight: 700 }}>
                    {(primarySq.entrenchProgress ?? 0) >= 100
                      ? `🛡 Fortified (+${Math.round(computeSquadFortifyBonus(primarySq.unitCounts, 100) * 100)}% Def)`
                      : `🛡 Fortifying… (+${Math.round(computeSquadFortifyBonus(primarySq.unitCounts, primarySq.entrenchProgress ?? 0) * 100)}% / +${Math.round(computeMaxFortifyBonus(primarySq.unitCounts) * 100)}%)`}
                  </span>
                  <span style={{ color: '#fef08a' }}>
                    {Math.round(primarySq.entrenchProgress ?? 0)}%
                  </span>
                </div>
                <div className="bar-track" style={{ height: 5 }}>
                  <div
                    className="bar-fill"
                    style={{
                      width: `${Math.min(100, primarySq.entrenchProgress ?? 0)}%`,
                      background: '#38bdf8',
                    }}
                  />
                </div>
              </div>
            )}

            {(activeBattleId ||
              (isPlayerSquad &&
                squads.some((s) => s.status !== 'fighting' && s.status !== 'retreating'))) && (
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
                {isPlayerSquad &&
                  squads.some((s) => s.status !== 'fighting' && s.status !== 'retreating') && (
                    <Tooltip
                      title="Defend / Fortify"
                      body={`Entrench in place (not idle). Builds up to +${Math.round(computeMaxFortifyBonus(primarySq.unitCounts) * 100)}% Defense over 3 days — Infantry & Archers fortify much better than Knights & Mages.`}
                    >
                      <button
                        className={`btn ${squads.every((s) => s.status === 'fortifying') ? 'btn-active' : ''}`}
                        style={{ flex: 1, padding: '4px 6px', fontSize: 11 }}
                        onClick={() =>
                          onToggleFortify(
                            squads
                              .filter((s) => s.status !== 'fighting' && s.status !== 'retreating')
                              .map((s) => s.id),
                          )
                        }
                      >
                        {squads.every((s) => s.status === 'fortifying') ? '🛡 Unfortify' : '🛡 Fortify'}
                      </button>
                    </Tooltip>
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
                {(() => {
                  const supplyLimit = getProvinceSupplyLimit(selectedProv)
                  const stationedCount = Object.values(state.squads).filter(
                    (s) => s.provinceId === selectedProv.id && s.factionId !== 'neutral',
                  ).length
                  const attrRate = computeAttritionRate(stationedCount, supplyLimit)
                  return (
                    <div
                      style={{
                        fontSize: 10,
                        color: attrRate > 0 ? '#f87171' : '#94a3b8',
                        fontWeight: attrRate > 0 ? 700 : 500,
                        marginTop: 1,
                      }}
                    >
                      Supply Limit: {stationedCount}/{supplyLimit}
                      {attrRate > 0 ? ` · Attrition -${Math.round(attrRate * 100)}%/d` : ''}
                    </div>
                  )
                })()}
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
                <GameIcon id="manpower" size={18} /> +{selectedProv.manpowerIncome + (selectedProv.hasMarket ? 3 : 0)}
              </div>
            </div>

            {!isSelectedProvVisible ? (
              <div
                style={{
                  padding: '8px 10px',
                  borderRadius: 4,
                  background: 'rgba(15, 23, 42, 0.78)',
                  border: '1px solid #475569',
                  fontSize: 11,
                  color: '#94a3b8',
                  lineHeight: 1.45,
                }}
              >
                Shrouded in Fog of War. Capture an adjacent province or send a squad nearby to scout enemy forces and camp bounties.
              </div>
            ) : (
              <>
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
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ fontSize: 10.5, color: '#fef08a', fontWeight: 700 }}>
                        Improvements
                      </div>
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
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      <div style={{ fontSize: 10.5, color: '#fef08a', fontWeight: 700 }}>
                        {canRecruitInProvince(selectedProv)
                          ? 'Recruit Unit'
                          : 'Recruitment requires a Citadel or Control Point'}
                      </div>
                      {canRecruitInProvince(selectedProv) && (
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4 }}>
                          {UNIT_TYPE_LIST.map((uId) => {
                            const def = UNIT_TYPES[uId]
                            const canAfford =
                              player.gold >= def.goldCost &&
                              player.mana >= def.manaCost &&
                              player.manpower >= def.manpowerCost
                            return (
                              <Tooltip
                                key={uId}
                                title={`Recruit ${def.name}`}
                                body={`HP ${def.maxHp} · Morale ${def.maxOrg} · Atk ${def.meleeAttack + def.arcaneAttack} · Cost: ${def.goldCost}g${def.manaCost > 0 ? ` ${def.manaCost}✦` : ''} ${def.manpowerCost}mp · Trains in ${def.trainTicks}t.`}
                              >
                                <button
                                  className="wc3-cmd-btn"
                                  style={{
                                    width: '100%',
                                    height: 48,
                                    flexDirection: 'row',
                                    justifyContent: 'flex-start',
                                    gap: 6,
                                    padding: '4px 6px',
                                    textAlign: 'left',
                                  }}
                                  disabled={!canAfford}
                                  onClick={() => onQueueRecruitment(uId, selectedProv.id)}
                                >
                                  <GameIcon id={uId} size={30} />
                                  <div style={{ minWidth: 0, overflow: 'hidden' }}>
                                    <div style={{ fontSize: 10, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                      {def.name}
                                    </div>
                                    <div style={{ fontSize: 9.5, color: '#facc15' }}>
                                      {def.goldCost}g{def.manaCost > 0 ? ` · ${def.manaCost}✦` : ''}
                                    </div>
                                  </div>
                                </button>
                              </Tooltip>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {provTrainingOrders.length > 0 && (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        {provTrainingOrders.map((order) => {
                          const def = UNIT_TYPES[order.unitType]
                          const pct = Math.round(
                            ((order.totalTicks - order.ticksRemaining) / Math.max(1, order.totalTicks)) *
                              100,
                          )
                          return (
                            <div key={order.id} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
                                <span style={{ color: '#fef08a' }}>Training {def?.name}</span>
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

                {(() => {
                  const provSquads = Object.values(state.squads).filter(
                    (s) => s.provinceId === selectedProv.id,
                  )
                  if (provSquads.length === 0) return null
                  const friendlyFree = provSquads.filter(
                    (s) => s.factionId === state.playerFactionId && !s.isGroup,
                  )
                  const friendlyGroups = provSquads.filter(
                    (s) => s.factionId === state.playerFactionId && s.isGroup,
                  )
                  const otherSquads = provSquads.filter(
                    (s) => s.factionId !== state.playerFactionId,
                  )
                  const hasFriendly = friendlyFree.length > 0 || friendlyGroups.length > 0

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      <div style={{ fontSize: 10.5, color: '#fef08a', fontWeight: 700 }}>
                        Squads
                        {hasFriendly && (
                          <span style={{ fontSize: 9.5, color: '#94a3b8', fontWeight: 500, marginLeft: 5 }}>
                            (drag units to group)
                          </span>
                        )}
                      </div>

                      {hasFriendly && (
                        <div
                          onDragOver={(e) => {
                            e.preventDefault()
                            setDropZoneId('free')
                          }}
                          onDragLeave={() => setDropZoneId((z) => (z === 'free' ? null : z))}
                          onDrop={(e) => {
                            e.preventDefault()
                            handleDropOnFree()
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            gap: 3,
                            padding: '5px 6px',
                            borderRadius: 4,
                            background: dropZoneId === 'free' ? 'rgba(250, 204, 21, 0.14)' : 'rgba(15, 14, 12, 0.65)',
                            border: `1px dashed ${dropZoneId === 'free' ? '#facc15' : '#574a35'}`,
                          }}
                        >
                          <div style={{ fontSize: 9.5, color: '#c4b8a1', fontWeight: 700, textAlign: 'center', letterSpacing: '0.04em' }}>
                            == Free units ==
                          </div>
                          {friendlyFree.length === 0 ? (
                            <div style={{ fontSize: 9.5, color: '#64748b', textAlign: 'center', padding: '2px 0' }}>
                              Drop a unit here to detach
                            </div>
                          ) : (
                            friendlyFree.map((sq) => {
                              const m = sq.members[0]
                              const canMove = sq.status !== 'fighting' && sq.status !== 'retreating'
                              const canPromote =
                                canMove && underHeroCap && m && !m.isHero && m.xp >= m.maxXp
                              const firstOpenGroup = canMove
                                ? friendlyGroups.find(
                                    (g) =>
                                      g.status !== 'fighting' &&
                                      g.status !== 'retreating' &&
                                      g.members.length + sq.members.length <= MAX_GROUP_SIZE,
                                  )
                                : undefined
                              return (
                                <div
                                  key={sq.id}
                                  draggable={canMove}
                                  onDragStart={() =>
                                    setDragPayload({ kind: 'solo', squadId: sq.id })
                                  }
                                  onDragEnd={() => {
                                    setDragPayload(null)
                                    setDropZoneId(null)
                                  }}
                                  onClick={(e) => onSelectSquad(sq.id, e.shiftKey)}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 5,
                                    padding: '3px 6px',
                                    borderRadius: 3,
                                    background: '#1e1b17',
                                    border: '1px solid #4d402c',
                                    cursor: canMove ? 'grab' : 'pointer',
                                    fontSize: 10.5,
                                  }}
                                >
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minWidth: 0 }}>
                                    <GameIcon id={squadIconId(sq)} size={16} />
                                    <span style={{ color: '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                      {sq.name}
                                    </span>
                                  </span>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0 }}>
                                    {firstOpenGroup && (
                                      <button
                                        className="btn"
                                        style={{ padding: '1px 5px', fontSize: 9, borderColor: '#c9a24b', color: '#fef08a' }}
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          onJoinGroup(sq.id, firstOpenGroup.id)
                                        }}
                                      >
                                        + Grp
                                      </button>
                                    )}
                                    {canPromote && m ? (
                                      <button
                                        className="btn btn-gold"
                                        style={{ padding: '1px 5px', fontSize: 9 }}
                                        onClick={(e) => {
                                          e.stopPropagation()
                                          onPromoteMember(sq.id, m.id)
                                        }}
                                      >
                                        ★ Hero
                                      </button>
                                    ) : (
                                      <span style={{ fontSize: 9.5, color: '#94a3b8' }}>
                                        {m ? `${m.xp}/${m.maxXp}xp` : ''}
                                      </span>
                                    )}
                                  </span>
                                </div>
                              )
                            })
                          )}
                        </div>
                      )}

                      {friendlyGroups.map((grp) => {
                        const hero = grp.members.find((m) => m.isHero)
                        const regulars = grp.members.filter((m) => !m.isHero)
                        const canAccept =
                          grp.status !== 'fighting' &&
                          grp.status !== 'retreating' &&
                          grp.members.length < MAX_GROUP_SIZE
                        const isOver = dropZoneId === grp.id
                        return (
                          <div
                            key={grp.id}
                            onDragOver={(e) => {
                              if (!canAccept) return
                              e.preventDefault()
                              setDropZoneId(grp.id)
                            }}
                            onDragLeave={() => setDropZoneId((z) => (z === grp.id ? null : z))}
                            onDrop={(e) => {
                              e.preventDefault()
                              handleDropOnGroup(grp.id)
                            }}
                            style={{
                              display: 'flex',
                              flexDirection: 'column',
                              gap: 3,
                              padding: '5px 6px',
                              borderRadius: 4,
                              background: isOver ? 'rgba(250, 204, 21, 0.16)' : 'rgba(26, 22, 16, 0.9)',
                              border: `1.5px solid ${isOver ? '#facc15' : '#8a6d3b'}`,
                            }}
                          >
                            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                              <button
                                className="btn"
                                style={{
                                  flex: 1,
                                  justifyContent: 'space-between',
                                  padding: '3px 6px',
                                  fontSize: 10.5,
                                  borderColor: '#c9a24b',
                                  background: 'rgba(180, 130, 30, 0.2)',
                                }}
                                onClick={(e) => onSelectSquad(grp.id, e.shiftKey)}
                              >
                                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, color: '#fef08a', fontWeight: 700 }}>
                                  <GameIcon id={hero ? hero.unitType : squadIconId(grp)} size={16} />
                                  {hero ? hero.name : grp.name} ★
                                </span>
                                <span style={{ color: '#facc15', fontSize: 9.5 }}>
                                  {grp.members.length}/{MAX_GROUP_SIZE}
                                </span>
                              </button>
                              {canAccept &&
                                friendlyFree.some(
                                  (f) => f.status !== 'fighting' && f.status !== 'retreating',
                                ) && (
                                  <button
                                    className="btn btn-gold"
                                    style={{ padding: '3px 6px', fontSize: 9.5, flexShrink: 0 }}
                                    onClick={(e) => {
                                      e.stopPropagation()
                                      onGatherIntoGroup(grp.id)
                                    }}
                                  >
                                    + All
                                  </button>
                                )}
                            </div>

                            {regulars.map((m) => {
                              const canDrag = grp.status !== 'fighting' && grp.status !== 'retreating'
                              const canPromote = canDrag && underHeroCap && m.xp >= m.maxXp
                              return (
                                <div
                                  key={m.id}
                                  draggable={canDrag}
                                  onDragStart={() =>
                                    setDragPayload({ kind: 'member', squadId: grp.id, memberId: m.id })
                                  }
                                  onDragEnd={() => {
                                    setDragPayload(null)
                                    setDropZoneId(null)
                                  }}
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    justifyContent: 'space-between',
                                    gap: 5,
                                    marginLeft: 8,
                                    padding: '2px 6px',
                                    borderRadius: 3,
                                    background: '#171512',
                                    border: '1px solid #3f3628',
                                    cursor: canDrag ? 'grab' : 'default',
                                    fontSize: 10,
                                  }}
                                >
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                                    <GameIcon id={m.unitType} size={15} />
                                    <span style={{ color: '#e2e8f0' }}>{m.name}</span>
                                  </span>
                                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                    {canPromote ? (
                                      <button
                                        className="btn btn-gold"
                                        style={{ padding: '1px 5px', fontSize: 9 }}
                                        onClick={() => onPromoteMember(grp.id, m.id)}
                                      >
                                        ★ Hero
                                      </button>
                                    ) : (
                                      <span style={{ fontSize: 9, color: '#94a3b8' }}>
                                        {m.xp}/{m.maxXp}xp
                                      </span>
                                    )}
                                    {canDrag && (
                                      <button
                                        className="btn"
                                        style={{ padding: '0px 5px', fontSize: 10, lineHeight: 1.2 }}
                                        onClick={() => onDetachMember(grp.id, m.id)}
                                        title="Detach to Free units"
                                      >
                                        −
                                      </button>
                                    )}
                                  </span>
                                </div>
                              )
                            })}
                          </div>
                        )
                      })}

                      {otherSquads.map((sq) => (
                        <button
                          key={sq.id}
                          className="btn"
                          style={{ justifyContent: 'space-between', padding: '4px 7px', fontSize: 10.5 }}
                          onClick={(e) => onSelectSquad(sq.id, e.shiftKey)}
                        >
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                            <GameIcon id={squadIconId(sq)} size={16} /> {sq.isGroup ? '♛ ' : ''}{sq.name}
                          </span>
                          <span style={{ color: '#38bdf8' }}>{Math.round(sq.org)}/{sq.maxOrg}</span>
                        </button>
                      ))}
                    </div>
                  )
                })()}
              </>
            )}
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
