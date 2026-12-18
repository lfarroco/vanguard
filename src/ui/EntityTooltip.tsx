import { useMemo } from 'react'
import {
  computeAttritionRate,
  computeSuppliedProvinces,
  computeVisibleProvinces,
  getProvinceSupplyLimit,
} from '../game/simulation'
import type { FactionId, GameState } from '../game/types'
import {
  computeSquadFortifyBonus,
  computeSquadStats,
  formatStars,
  isSquadFlying,
  MARKET_GOLD_BONUS,
  MARKET_MANPOWER_BONUS,
  MAX_GROUP_SIZE,
  SPIRE_MANA_BONUS,
  TERRAIN_MODIFIERS,
  UNIT_TYPES,
  UPGRADE_DEFINITIONS,
} from '../game/units'
import { FactionFlag } from './FactionFlag'
import { GameIcon, squadIconId } from './GameIcon'

export type InspectedEntity =
  | { kind: 'province'; provinceId: string; pinned?: boolean }
  | { kind: 'squads'; squadIds: string[]; pinned?: boolean }

type EntityTooltipProps = {
  state: GameState
  entity: InspectedEntity | null
  onDismiss: () => void
}

export const EntityTooltip = ({ state, entity, onDismiss }: EntityTooltipProps) => {
  const visibleProvs = useMemo(
    () => computeVisibleProvinces(state.playerFactionId, state.provinces, state.squads),
    [state.playerFactionId, state.provinces, state.squads],
  )
  const suppliedByFaction: Record<FactionId, Set<string>> = useMemo(
    () => ({
      valoria: computeSuppliedProvinces('valoria', state.provinces),
      ironhold: computeSuppliedProvinces('ironhold', state.provinces),
      neutral: new Set<string>(Object.keys(state.provinces)),
    }),
    [state.provinces],
  )

  if (!entity) return null

  if (entity.kind === 'squads') {
    const squads = entity.squadIds.map((id) => state.squads[id]).filter(Boolean)
    if (squads.length === 0) return null
    const primary = squads[0]
    const faction = state.factions[primary.factionId]
    const totalUnits = squads.reduce((sum, s) => sum + s.members.length, 0)
    const supplied = suppliedByFaction[primary.factionId]
    const isCutOff =
      primary.factionId !== 'neutral' &&
      squads.some((s) => !supplied.has(s.provinceId))

    const combined = squads.reduce(
      (acc, sq) => {
        const st = computeSquadStats(sq.members)
        return {
          hp: acc.hp + sq.hp,
          maxHp: acc.maxHp + sq.maxHp,
          orgSum: acc.orgSum + sq.org,
          maxOrgSum: acc.maxOrgSum + sq.maxOrg,
          melee: acc.melee + st.meleeAttack,
          arcane: acc.arcane + st.arcaneAttack,
          defense: acc.defense + st.defense,
          breakthrough: acc.breakthrough + st.breakthrough,
        }
      },
      { hp: 0, maxHp: 0, orgSum: 0, maxOrgSum: 0, melee: 0, arcane: 0, defense: 0, breakthrough: 0 },
    )
    const avgOrg = Math.round(combined.orgSum / squads.length)
    const avgMaxOrg = Math.round(combined.maxOrgSum / squads.length)
    const hpPct = Math.round((combined.hp / Math.max(1, combined.maxHp)) * 100)
    const orgPct = Math.round((avgOrg / Math.max(1, avgMaxOrg)) * 100)

    const allMembers = squads.flatMap((sq) =>
      sq.members.map((m) => ({
        member: m,
        isLeader: sq.leaderId === m.id,
      })),
    )

    return (
      <div className={`panel entity-tooltip ${entity.pinned ? 'pinned' : ''}`}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
            <FactionFlag factionId={primary.factionId} width={20} height={13} />
            <GameIcon id={squadIconId(primary)} size={24} rounded={4} />
            <div style={{ minWidth: 0 }}>
              <div className="font-display" style={{ fontSize: 12, fontWeight: 700, color: '#fef08a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {squads.length > 1
                  ? `${totalUnits} Units (${squads.length} Squads)`
                  : `${primary.isGroup ? '♛ ' : ''}${primary.name}`}
              </div>
              <div style={{ fontSize: 10, color: faction.color, fontWeight: 700 }}>
                {state.provinces[primary.provinceId]?.name}
                {squads.length === 1 && primary.isGroup && (
                  <span style={{ color: '#facc15', marginLeft: 5 }}>
                    {primary.members.length}/{MAX_GROUP_SIZE}
                  </span>
                )}
                {squads.length === 1 && isSquadFlying(primary.members) && (
                  <span style={{ color: '#38bdf8', marginLeft: 5 }}>🦅 Flying</span>
                )}
                {isCutOff && <span style={{ color: '#f87171', marginLeft: 5 }}>⚠ Cut Off</span>}
              </div>
            </div>
          </div>
          {entity.pinned && (
            <button className="btn" style={{ padding: '2px 6px', fontSize: 10 }} onClick={onDismiss}>
              ✕
            </button>
          )}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10 }}>
            <span style={{ color: '#4ade80', fontWeight: 700 }}>
              HP {Math.round(combined.hp)}/{Math.round(combined.maxHp)}
            </span>
            <span style={{ color: '#38bdf8', fontWeight: 700 }}>
              Morale {avgOrg}/{avgMaxOrg}
            </span>
          </div>
          <div className="bar-track" style={{ height: 4 }}>
            <div className="bar-fill" style={{ width: `${orgPct}%`, background: '#22c55e' }} />
          </div>
          <div className="bar-track" style={{ height: 4 }}>
            <div className="bar-fill" style={{ width: `${hpPct}%`, background: '#f59e0b' }} />
          </div>
        </div>

        {squads.length === 1 && primary.status === 'fortifying' && (
          <div style={{ fontSize: 10, color: '#38bdf8', fontWeight: 700 }}>
            🛡 {(primary.entrenchProgress ?? 0) >= 100
              ? `Fortified (+${Math.round(computeSquadFortifyBonus(primary.unitCounts, 100) * 100)}% Def)`
              : `Fortifying ${Math.round(primary.entrenchProgress ?? 0)}%`}
          </div>
        )}

        {squads.length === 1 && primary.movement && (
          <div style={{ fontSize: 10, color: '#38bdf8', fontWeight: 700 }}>
            → Marching to {state.provinces[primary.movement.toProvinceId]?.name} ({Math.round(primary.movement.progress * 100)}%)
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4, fontSize: 10, fontWeight: 700 }}>
          <div className="resource-pill" style={{ justifyContent: 'center', padding: '2px 3px' }}>⚔ {combined.melee}</div>
          <div className="resource-pill" style={{ justifyContent: 'center', padding: '2px 3px' }}>✦ {combined.arcane}</div>
          <div className="resource-pill" style={{ justifyContent: 'center', padding: '2px 3px' }}>🛡 {combined.defense}</div>
          <div className="resource-pill" style={{ justifyContent: 'center', padding: '2px 3px' }}>⚡ {combined.breakthrough}</div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 2, maxHeight: 150, overflowY: 'auto' }}>
          {allMembers.slice(0, 8).map(({ member, isLeader }) => (
            <div
              key={member.id}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 5,
                fontSize: 10,
                padding: '2px 5px',
                borderRadius: 3,
                background: isLeader ? 'rgba(180, 130, 30, 0.18)' : 'rgba(18, 16, 14, 0.7)',
                border: `1px solid ${isLeader ? '#9c7a3c' : '#332c22'}`,
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, minWidth: 0 }}>
                <GameIcon id={member.unitType} size={14} />
                <span style={{ color: isLeader ? '#fef08a' : '#e2e8f0', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {isLeader ? `♛ ${member.name}` : member.name}
                </span>
              </span>
              <span style={{ color: member.stars > 0 ? '#facc15' : '#94a3b8', fontSize: 9.5, flexShrink: 0 }}>
                {member.stars >= 3 ? '★★★' : `${formatStars(member.stars)} ${member.xp}/${member.maxXp}`}
              </span>
            </div>
          ))}
          {allMembers.length > 8 && (
            <div style={{ fontSize: 9.5, color: '#94a3b8', textAlign: 'center' }}>
              +{allMembers.length - 8} more units
            </div>
          )}
        </div>
      </div>
    )
  }

  const prov = state.provinces[entity.provinceId]
  if (!prov) return null
  const isVisible = visibleProvs.has(prov.id)
  const terrain = TERRAIN_MODIFIERS[prov.terrain]
  const owner = state.factions[prov.ownerId]
  const supplyLimit = getProvinceSupplyLimit(prov)
  const provSquads = Object.values(state.squads).filter((s) => s.provinceId === prov.id)
  const playerCount = provSquads.filter((s) => s.factionId === state.playerFactionId).length
  const attrition = computeAttritionRate(playerCount, supplyLimit)
  const training = state.recruitmentQueue.filter((r) => r.provinceId === prov.id)
  const building = (state.constructionQueue ?? []).filter((c) => c.provinceId === prov.id)
  const factionIds: FactionId[] = ['valoria', 'ironhold', 'neutral']
  const totalUnitsHere = provSquads.reduce((sum, s) => sum + s.members.length, 0)

  return (
    <div className={`panel entity-tooltip ${entity.pinned ? 'pinned' : ''}`}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
          {isVisible && <FactionFlag factionId={prov.ownerId} width={20} height={13} />}
          <div style={{ minWidth: 0 }}>
            <div className="font-display" style={{ fontSize: 12.5, fontWeight: 700, color: '#fef08a' }}>
              {prov.isCapital ? '♛ ' : prov.isControlPoint ? '★ ' : ''}
              {prov.name}
            </div>
            <div style={{ fontSize: 10, color: isVisible ? owner.color : '#94a3b8', fontWeight: 700 }}>
              {isVisible ? owner.name : 'Shrouded Territory'} · {terrain.label}
            </div>
          </div>
        </div>
        {entity.pinned && (
          <button className="btn" style={{ padding: '2px 6px', fontSize: 10 }} onClick={onDismiss}>
            ✕
          </button>
        )}
      </div>

      {!isVisible ? (
        <div style={{ fontSize: 10.5, color: '#94a3b8' }}>
          Move a squad adjacent to scout garrisons and structures.
        </div>
      ) : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, fontSize: 10, color: '#d6cbb8' }}>
            <span>🛡 +{Math.round((terrain.defenseBonus + (prov.hasFort ? 0.2 : 0)) * 100)}% Def</span>
            <span style={{ color: attrition > 0 ? '#f87171' : '#d6cbb8' }}>
              ⛺ Supply {playerCount}/{supplyLimit}
            </span>
            {totalUnitsHere > 0 && (
              <span>
                ⚔ {totalUnitsHere}u ({factionIds.filter((f) => provSquads.some((s) => s.factionId === f)).map((f) => state.factions[f].name.split(' ')[0]).join(', ')})
              </span>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, fontSize: 10.5, fontWeight: 700 }}>
            <span style={{ color: '#facc15' }}>+{prov.goldIncome + (prov.hasMarket ? MARKET_GOLD_BONUS : 0)}g</span>
            <span style={{ color: '#c084fc' }}>+{prov.manaIncome + (prov.hasSpire ? SPIRE_MANA_BONUS : 0)}✦</span>
            <span style={{ color: '#93c5fd' }}>+{prov.manpowerIncome + (prov.hasMarket ? MARKET_MANPOWER_BONUS : 0)}mp</span>
          </div>

          {(prov.hasFort || prov.hasMarket || prov.hasSpire) && (
            <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', fontSize: 10, color: '#fef08a' }}>
              {prov.hasFort && <span className="resource-pill" style={{ padding: '1px 5px' }}>🏰 Fort</span>}
              {prov.hasMarket && <span className="resource-pill" style={{ padding: '1px 5px' }}>⚒ Guildhall</span>}
              {prov.hasSpire && <span className="resource-pill" style={{ padding: '1px 5px' }}>🔮 Spire</span>}
            </div>
          )}

          {prov.campReward && (
            <div style={{ fontSize: 10, color: '#fbbf24', fontWeight: 700 }}>
              ☠ {prov.campReward.label} Loot: +{prov.campReward.gold}g +{prov.campReward.mana}✦ +{prov.campReward.manpower}mp
            </div>
          )}

          {prov.siegeProgress > 0 && (
            <div style={{ fontSize: 10, color: '#f87171', fontWeight: 700 }}>
              🔥 Under Siege: {Math.round(prov.siegeProgress)}%
            </div>
          )}

          {building.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {building.slice(0, 2).map((o) => (
                <div key={o.id} style={{ fontSize: 10, color: '#fbbf24' }}>
                  🔨 Building {UPGRADE_DEFINITIONS[o.upgradeId]?.name} ({o.ticksRemaining}t)
                </div>
              ))}
            </div>
          )}

          {training.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              {training.slice(0, 2).map((o) => (
                <div key={o.id} style={{ fontSize: 10, color: '#38bdf8' }}>
                  ⚒ Training {UNIT_TYPES[o.unitType]?.name} ({o.ticksRemaining}t)
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}
