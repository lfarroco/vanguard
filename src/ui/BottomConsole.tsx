import { estimateCombatOutcome } from '../game/combat'
import { computeSuppliedProvinces, HALFWAY_THRESHOLD } from '../game/simulation'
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
import { Minimap } from './Minimap'
import { Tooltip } from './Tooltip'

type BottomConsoleProps = {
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
  onOpenRecruitForProvince: (provinceId: string | null) => void
  onOpenTemplates: () => void
  onBuildUpgrade: (provinceId: string, upgradeId: ProvinceUpgradeId) => void
  onTogglePause: () => void
}

const FORECAST_BADGE: Record<CombatForecast, { label: string; color: string }> = {
  victory: { label: '✓ Likely Victory', color: '#4ade80' },
  risky: { label: '⚠ Risky Clash', color: '#facc15' },
  defeat: { label: '✕ Likely Defeat', color: '#f87171' },
}

export const BottomConsole = ({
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
  onOpenRecruitForProvince,
  onOpenTemplates,
  onBuildUpgrade,
  onTogglePause,
}: BottomConsoleProps) => {
  const player = state.factions[state.playerFactionId]
  const squads = selectedSquadIds.map((id) => state.squads[id]).filter(Boolean)
  const selectedProv = selectedProvinceId ? state.provinces[selectedProvinceId] : null
  const playerIdleIds = Object.values(state.squads)
    .filter((s) => s.factionId === state.playerFactionId && s.status === 'idle')
    .map((s) => s.id)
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

  return (
    <div className="wc3-console">
      <div style={{ display: 'flex', gap: 5, alignItems: 'stretch' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, width: 32 }}>
          <Tooltip placement="top" title="Political Map (M)" body="Uniform faction colors.">
            <button
              className={`btn ${mapMode === 'political' ? 'btn-active' : ''}`}
              style={{ width: 32, height: 34, padding: 0 }}
              onClick={() => onSetMapMode('political')}
            >
              ⚑
            </button>
          </Tooltip>
          <Tooltip placement="top" title="Terrain Map (M)" body="Biome colors & defense modifiers.">
            <button
              className={`btn ${mapMode === 'terrain' ? 'btn-active' : ''}`}
              style={{ width: 32, height: 34, padding: 0 }}
              onClick={() => onSetMapMode('terrain')}
            >
              ⛰
            </button>
          </Tooltip>
          <Tooltip placement="top" title="Select Idle Squads" body={`Select all ${playerIdleIds.length} idle squads (Hotkey: Tab to cycle).`}>
            <button
              className="btn"
              style={{ width: 32, height: 34, padding: 0 }}
              disabled={playerIdleIds.length === 0}
              onClick={() => onSelectMultiple(playerIdleIds)}
            >
              ★
            </button>
          </Tooltip>
          <Tooltip placement="top" title="Center on Capital" body="Jump camera to Valenhold.">
            <button
              className="btn"
              style={{ width: 32, height: 34, padding: 0 }}
              onClick={() => {
                if (capitalProv) onFocusPosition(capitalProv.center)
              }}
            >
              ♛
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

      <div
        className="wc3-well"
        style={{
          display: 'grid',
          gridTemplateColumns: '104px 1fr',
          gap: 10,
          padding: 8,
          overflow: 'hidden',
        }}
      >
        {primarySq ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}>
              <div
                style={{
                  width: 96,
                  height: 102,
                  borderRadius: '44px 44px 4px 4px',
                  border: '2px solid #9c7a3c',
                  background: 'radial-gradient(circle at 50% 35%, #2b3c54 0%, #0d1118 85%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 4,
                }}
              >
                <FactionFlag factionId={primarySq.factionId} width={28} height={18} />
                <span style={{ fontSize: 32, lineHeight: 1 }}>
                  {state.templates[primarySq.templateId]?.icon ?? '⚔'}
                </span>
              </div>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#4ade80', fontVariantNumeric: 'tabular-nums' }}>
                {isGroup ? `HP ${avgHpPct}%` : `${Math.round(primarySq.hp)} / ${primarySq.maxHp}`}
              </div>
              <div style={{ fontSize: 11, fontWeight: 800, color: '#38bdf8', fontVariantNumeric: 'tabular-nums' }}>
                {isGroup ? `Mor ${avgMorPct}%` : `${Math.round(primarySq.org)} / ${primarySq.maxOrg}`}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto', paddingRight: 4 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <div className="font-display" style={{ fontSize: 14, fontWeight: 700, color: '#fef08a' }}>
                  {isGroup ? `${squads.length} Squads Selected` : primarySq.name}
                </div>
                <div style={{ fontSize: 11, color: state.factions[primarySq.factionId].color, fontWeight: 700 }}>
                  {state.provinces[primarySq.provinceId]?.name}
                  {!isGroup && isTemplateFlying(state.templates[primarySq.templateId]) && (
                    <span style={{ color: '#38bdf8', marginLeft: 5 }}>🦅 Flying</span>
                  )}
                  {squads.some((s) => !suppliedByFaction[s.factionId].has(s.provinceId)) && (
                    <span style={{ color: '#f87171', marginLeft: 5 }}>⚠ Unsupplied</span>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 5 }}>
                <Tooltip placement="top" title="Melee Attack" body="Physical damage per tick.">
                  <div className="resource-pill" style={{ justifyContent: 'center', width: '100%' }}>
                    ⚔ {combinedStats.melee}
                  </div>
                </Tooltip>
                <Tooltip placement="top" title="Arcane Attack" body="Magical damage per tick.">
                  <div className="resource-pill" style={{ justifyContent: 'center', width: '100%' }}>
                    ✦ {combinedStats.arcane}
                  </div>
                </Tooltip>
                <Tooltip placement="top" title="Defense" body="Mitigates incoming attacks on defense.">
                  <div className="resource-pill" style={{ justifyContent: 'center', width: '100%' }}>
                    🛡 {combinedStats.defense}
                  </div>
                </Tooltip>
                <Tooltip placement="top" title="Breakthrough" body="Mitigates defender damage on attack.">
                  <div className="resource-pill" style={{ justifyContent: 'center', width: '100%' }}>
                    ⚡ {combinedStats.breakthrough}
                  </div>
                </Tooltip>
              </div>

              {!isGroup && primarySq.movement && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
                    <span style={{ color: '#fef08a' }}>
                      {primarySq.status === 'fighting'
                        ? `Clashing halfway to ${state.provinces[primarySq.movement.toProvinceId]?.name}!`
                        : primarySq.status === 'retreating'
                          ? `Retreating (${Math.round(primarySq.movement.progress * 100)}%)`
                          : `Marching to ${state.provinces[primarySq.movement.toProvinceId]?.name} (${Math.round(primarySq.movement.progress * 100)}%)`}
                    </span>
                    {marchForecast && (
                      <strong style={{ color: FORECAST_BADGE[marchForecast.forecast].color }}>
                        {FORECAST_BADGE[marchForecast.forecast].label}
                      </strong>
                    )}
                  </div>
                  <div style={{ position: 'relative', height: 8, background: '#07090b', borderRadius: 3 }}>
                    <div
                      style={{
                        width: `${Math.round(primarySq.movement.progress * 100)}%`,
                        height: '100%',
                        background: primarySq.status === 'fighting' ? '#ef4444' : '#38bdf8',
                        borderRadius: 3,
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
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {squads.map((sq) => {
                    const tpl = state.templates[sq.templateId]
                    return (
                      <button
                        key={sq.id}
                        className="btn"
                        style={{ padding: '4px 7px', fontSize: 10.5 }}
                        onClick={() => onSelectSquad(sq.id, false)}
                      >
                        {tpl?.icon ?? '⚔'} {sq.name} ({Math.round(sq.org)}m)
                      </button>
                    )
                  })}
                  {marchForecast && marchTargetId && (
                    <span style={{ fontSize: 11, fontWeight: 700, color: FORECAST_BADGE[marchForecast.forecast].color, alignSelf: 'center' }}>
                      → {state.provinces[marchTargetId]?.name}: {FORECAST_BADGE[marchForecast.forecast].label}
                    </span>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {ALL_UNIT_TYPE_LIST.filter((u) => primarySq.unitCounts[u] > 0).map((u) => (
                    <span
                      key={u}
                      style={{
                        padding: '2px 7px',
                        borderRadius: 3,
                        fontSize: 11,
                        background: '#1c1a17',
                        border: `1px solid ${UNIT_TYPES[u].color}77`,
                      }}
                    >
                      {UNIT_TYPES[u].icon} {UNIT_TYPES[u].name} ×{primarySq.unitCounts[u]}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : selectedProv ? (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
              <div
                style={{
                  width: 96,
                  height: 102,
                  borderRadius: '44px 44px 4px 4px',
                  border: '2px solid #9c7a3c',
                  background: 'radial-gradient(circle at 50% 35%, #2b382e 0%, #0d1118 85%)',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <FactionFlag factionId={selectedProv.ownerId} width={34} height={22} />
                <span style={{ fontSize: 11, fontWeight: 700, color: '#fef08a' }}>
                  {TERRAIN_MODIFIERS[selectedProv.terrain].label}
                </span>
              </div>
              <div style={{ fontSize: 10.5, color: '#4ade80', fontWeight: 700 }}>
                {TERRAIN_MODIFIERS[selectedProv.terrain].isImpassable
                  ? 'Ground Blocked'
                  : `Def +${Math.round((TERRAIN_MODIFIERS[selectedProv.terrain].defenseBonus + (selectedProv.hasFort ? 0.2 : 0)) * 100)}%`}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, overflowY: 'auto' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fef08a' }}>
                  {selectedProv.isCapital ? '♛ ' : ''}
                  {selectedProv.name}
                </div>
                <span style={{ fontSize: 11, color: state.factions[selectedProv.ownerId].color, fontWeight: 700 }}>
                  {state.factions[selectedProv.ownerId].name}
                  {selectedProv.isControlPoint && !selectedProv.isCapital && ' · ★ Control Point'}
                </span>
              </div>

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <div className="resource-pill">
                  <span style={{ color: '#facc15' }}>●</span> +{selectedProv.goldIncome + (selectedProv.hasMarket ? 6 : 0)}
                </div>
                <div className="resource-pill">
                  <span style={{ color: '#c084fc' }}>✦</span> +{selectedProv.manaIncome + (selectedProv.hasSpire ? 6 : 0)}
                </div>
                <div className="resource-pill">
                  <span style={{ color: '#38bdf8' }}>⚔</span> +{selectedProv.manpowerIncome + (selectedProv.hasMarket ? 6 : 0)}
                </div>
                {state.roadEdges.some(([a, b]) => a === selectedProv.id || b === selectedProv.id) && (
                  <div className="resource-pill" style={{ color: '#facc15' }}>
                    🛣 Royal Road
                  </div>
                )}
              </div>

              {selectedProv.campReward && (
                <div
                  style={{
                    padding: '5px 8px',
                    borderRadius: 3,
                    background: 'rgba(120,53,15,0.4)',
                    border: '1px solid #c9a24b',
                    fontSize: 11,
                  }}
                >
                  <strong style={{ color: '#fef08a' }}>☠ {selectedProv.campReward.label} Bounty:</strong>{' '}
                  <span style={{ color: '#facc15' }}>+{selectedProv.campReward.gold}g</span> ·{' '}
                  <span style={{ color: '#c084fc' }}>+{selectedProv.campReward.mana}✦</span> ·{' '}
                  <span style={{ color: '#38bdf8' }}>+{selectedProv.campReward.manpower}mp</span>
                </div>
              )}

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {Object.values(state.squads)
                  .filter((s) => s.provinceId === selectedProv.id)
                  .map((sq) => (
                    <button
                      key={sq.id}
                      className="btn"
                      style={{ padding: '4px 8px', fontSize: 11 }}
                      onClick={(e) => onSelectSquad(sq.id, e.shiftKey)}
                    >
                      {state.templates[sq.templateId]?.icon ?? '⚔'} {sq.name} ({Math.round(sq.org)}/{sq.maxOrg} Morale)
                    </button>
                  ))}
              </div>
            </div>
          </>
        ) : (
          <>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <FactionShield factionId={state.playerFactionId} size={52} />
              <div className="font-display" style={{ fontSize: 11, color: '#fef08a', textAlign: 'center' }}>
                {player.name}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 6, color: '#d6cbb8' }}>
              <div className="font-display" style={{ fontSize: 14, color: '#fef08a' }}>
                Crown &amp; Vanguard — Command Console
              </div>
              <div style={{ fontSize: 11.5, lineHeight: 1.5 }}>
                Click any squad portrait on the left or drag a box on the map to select your forces. Right-click any province to march or attack — combat clashes erupt at <strong>50%</strong> progress!
              </div>
            </div>
          </>
        )}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 5, overflow: 'hidden' }}>
        <div className="wc3-command-grid">
          {isPlayerProv && selectedProv ? (
            <>
              {(['fort', 'market', 'spire'] as ProvinceUpgradeId[]).map((uId) => {
                const def = UPGRADE_DEFINITIONS[uId]
                const built =
                  (uId === 'fort' && selectedProv.hasFort) ||
                  (uId === 'market' && selectedProv.hasMarket) ||
                  (uId === 'spire' && selectedProv.hasSpire)
                const canAfford =
                  !built && player.gold >= def.goldCost && player.mana >= def.manaCost
                return (
                  <Tooltip key={uId} placement="top" title={def.name} body={def.summary}>
                    <button
                      className="wc3-cmd-btn"
                      style={{ width: '100%', borderColor: built ? '#facc15' : undefined }}
                      disabled={!canAfford}
                      onClick={() => onBuildUpgrade(selectedProv.id, uId)}
                    >
                      <span style={{ fontSize: 15 }}>{def.icon}</span>
                      <span>{built ? 'Built' : `${def.goldCost}g`}</span>
                    </button>
                  </Tooltip>
                )
              })}
            </>
          ) : (
            <>
              <button
                className="wc3-cmd-btn"
                disabled={!isPlayerSquad || movingSquads.length === 0}
                onClick={() => movingSquads.forEach((s) => onCancelMove(s.id))}
              >
                <span style={{ fontSize: 14 }}>■</span>
                <span>Halt March</span>
              </button>
              <button
                className="wc3-cmd-btn"
                disabled={!activeBattleId}
                onClick={() => {
                  if (activeBattleId) onSelectBattle(activeBattleId)
                }}
              >
                <span style={{ fontSize: 14 }}>⚔</span>
                <span>Battle</span>
              </button>
              <button
                className="wc3-cmd-btn"
                disabled={playerIdleIds.length === 0}
                onClick={() => onSelectMultiple(playerIdleIds)}
              >
                <span style={{ fontSize: 14 }}>★</span>
                <span>Idle ({playerIdleIds.length})</span>
              </button>
            </>
          )}

          <button className="wc3-cmd-btn" onClick={onOpenTemplates}>
            <span style={{ fontSize: 14 }}>❖</span>
            <span>Formations</span>
          </button>
          <button
            className="wc3-cmd-btn"
            onClick={() => onOpenRecruitForProvince(selectedProv?.id ?? null)}
          >
            <span style={{ fontSize: 14 }}>✚</span>
            <span>Recruit</span>
          </button>
          <button className="wc3-cmd-btn" onClick={onTogglePause}>
            <span style={{ fontSize: 14 }}>{state.paused ? '▶' : '❚❚'}</span>
            <span>{state.paused ? 'Resume' : 'Pause'}</span>
          </button>
        </div>

        <div
          className="wc3-well"
          style={{
            flex: 1,
            padding: '4px 7px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
            gap: 2,
          }}
        >
          {state.events.slice(0, 6).map((ev) => (
            <div
              key={ev.id}
              style={{
                fontSize: 10.5,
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
      </div>
    </div>
  )
}
