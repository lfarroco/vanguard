import { computeSuppliedProvinces } from '../game/simulation'
import type { GameState, ProvinceUpgradeId } from '../game/types'
import { TERRAIN_MODIFIERS, UPGRADE_DEFINITIONS } from '../game/units'
import { FactionFlag } from './FactionFlag'
import { Tooltip } from './Tooltip'

type ProvincePanelProps = {
  state: GameState
  provinceId: string
  leftOffset?: number
  onClose: () => void
  onSelectSquad: (squadId: string, additive: boolean) => void
  onOpenRecruitForProvince: (provinceId: string) => void
  onBuildUpgrade: (provinceId: string, upgradeId: ProvinceUpgradeId) => void
}

const UPGRADE_LIST: ProvinceUpgradeId[] = ['fort', 'market', 'spire']

export const ProvincePanel = ({
  state,
  provinceId,
  leftOffset = 12,
  onClose,
  onSelectSquad,
  onOpenRecruitForProvince,
  onBuildUpgrade,
}: ProvincePanelProps) => {
  const prov = state.provinces[provinceId]
  if (!prov) return null

  const owner = state.factions[prov.ownerId]
  const player = state.factions[state.playerFactionId]
  const terrain = TERRAIN_MODIFIERS[prov.terrain]
  const stationed = Object.values(state.squads).filter((s) => s.provinceId === prov.id)
  const isPlayerOwned = prov.ownerId === state.playerFactionId && !terrain.isImpassable
  const hasRoad = state.roadEdges.some(([a, b]) => a === prov.id || b === prov.id)
  const isSupplied = computeSuppliedProvinces(prov.ownerId, state.provinces).has(prov.id)
  const effGold = prov.goldIncome + (prov.hasMarket ? 6 : 0)
  const effMana = prov.manaIncome + (prov.hasSpire ? 6 : 0)
  const effManpower = prov.manpowerIncome + (prov.hasMarket ? 6 : 0)
  const totalDefBonus = Math.round((terrain.defenseBonus + (prov.hasFort ? 0.2 : 0)) * 100)
  const totalAtkPenalty = Math.round((terrain.attackerPenalty + (prov.hasFort ? 0.12 : 0)) * 100)

  return (
    <div
      className="panel"
      style={{
        position: 'absolute',
        top: 62,
        left: leftOffset,
        width: 280,
        zIndex: 25,
        transition: 'left 0.18s ease-out',
      }}
    >
      <div className="panel-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <FactionFlag factionId={prov.ownerId} width={22} height={15} />
          <div>
            <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fef08a' }}>
              {prov.isCapital ? '♛ ' : ''}
              {prov.name}
            </div>
            <div style={{ fontSize: 11, color: owner.color, fontWeight: 600 }}>
              {owner.name}
              {prov.isControlPoint && !prov.isCapital && (
                <span style={{ color: '#facc15', marginLeft: 6 }}>★ Control Point</span>
              )}
              {prov.ownerId !== 'neutral' && !terrain.isImpassable && !isSupplied && (
                <span style={{ color: '#f87171', marginLeft: 6 }}>⚠ Cut Off</span>
              )}
            </div>
          </div>
        </div>
        <button className="btn" style={{ padding: '3px 8px' }} onClick={onClose}>
          ✕
        </button>
      </div>

      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '7px 10px',
            borderRadius: 6,
            background: 'rgba(15,23,42,0.75)',
            border: '1px solid rgba(148,163,184,0.18)',
          }}
        >
          <div>
            <div style={{ fontSize: 11, color: '#94a3b8' }}>Terrain</div>
            <div style={{ fontWeight: 700, color: '#f8fafc' }}>{terrain.label}</div>
            {hasRoad && (
              <div style={{ fontSize: 10, color: '#facc15', marginTop: 2 }}>
                🛣 Royal Road (Fast March)
              </div>
            )}
          </div>
          <div style={{ textAlign: 'right', fontSize: 11 }}>
            {terrain.isImpassable ? (
              <div style={{ color: '#f87171', fontWeight: 700 }}>Ground Blocked</div>
            ) : (
              <>
                <div style={{ color: '#4ade80' }}>
                  Def +{totalDefBonus}%{totalAtkPenalty > 0 ? ` · Atk -${totalAtkPenalty}%` : ''}
                </div>
                <div style={{ color: '#cbd5e1' }}>
                  Off-Road ×{(terrain.moveCost * 1.35).toFixed(2)}
                </div>
              </>
            )}
          </div>
        </div>

        {prov.campReward && (
          <div
            style={{
              padding: '7px 10px',
              borderRadius: 6,
              background: 'rgba(120,53,15,0.35)',
              border: '1px solid rgba(250,204,21,0.45)',
              fontSize: 11,
            }}
          >
            <div style={{ fontWeight: 700, color: '#fef08a', marginBottom: 3 }}>
              ☠ {prov.campReward.label} Bounty
            </div>
            <div style={{ color: '#e2e8f0' }}>
              Clear to loot{' '}
              <strong style={{ color: '#facc15' }}>+{prov.campReward.gold}g</strong> ·{' '}
              <strong style={{ color: '#c084fc' }}>+{prov.campReward.mana}✦</strong> ·{' '}
              <strong style={{ color: '#38bdf8' }}>+{prov.campReward.manpower}mp</strong>
            </div>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          <div className="resource-pill" style={{ justifyContent: 'center' }}>
            <span style={{ color: '#facc15' }}>●</span> +{effGold}
          </div>
          <div className="resource-pill" style={{ justifyContent: 'center' }}>
            <span style={{ color: '#c084fc' }}>✦</span> +{effMana}
          </div>
          <div className="resource-pill" style={{ justifyContent: 'center' }}>
            <span style={{ color: '#38bdf8' }}>⚔</span> +{effManpower}
          </div>
        </div>

        {isPlayerOwned && (
          <div>
            <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 5 }}>
              Province Upgrades
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
              {UPGRADE_LIST.map((uId) => {
                const def = UPGRADE_DEFINITIONS[uId]
                const built =
                  (uId === 'fort' && prov.hasFort) ||
                  (uId === 'market' && prov.hasMarket) ||
                  (uId === 'spire' && prov.hasSpire)
                const canAfford =
                  !built && player.gold >= def.goldCost && player.mana >= def.manaCost
                return (
                  <Tooltip
                    key={uId}
                    title={def.name}
                    body={`${def.summary} Cost: ${def.goldCost}g${def.manaCost > 0 ? `, ${def.manaCost}✦` : ''}.`}
                  >
                    <button
                      className={`btn ${built ? 'btn-active' : ''}`}
                      style={{
                        width: '100%',
                        padding: '5px 4px',
                        flexDirection: 'column',
                        gap: 1,
                        fontSize: 10.5,
                      }}
                      disabled={!canAfford}
                      onClick={() => onBuildUpgrade(prov.id, uId)}
                    >
                      <span>{def.icon}</span>
                      <span>{built ? 'Built' : `${def.goldCost}g`}</span>
                    </button>
                  </Tooltip>
                )
              })}
            </div>
          </div>
        )}

        <div>
          <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 6 }}>
            Stationed Squads ({stationed.length})
          </div>
          {stationed.length === 0 ? (
            <div style={{ fontSize: 11, color: '#64748b', fontStyle: 'italic' }}>
              Undefended province
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 150, overflowY: 'auto' }}>
              {stationed.map((sq) => {
                const f = state.factions[sq.factionId]
                return (
                  <button
                    key={sq.id}
                    className="btn"
                    style={{
                      justifyContent: 'space-between',
                      width: '100%',
                      borderLeft: `4px solid ${f.color}`,
                      padding: '6px 9px',
                    }}
                    onClick={(e) => onSelectSquad(sq.id, e.shiftKey)}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {sq.name}
                    </span>
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>
                      {Math.round(sq.org)}/{sq.maxOrg} Morale
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>

        {isPlayerOwned && (
          <button
            className="btn btn-gold"
            style={{ width: '100%' }}
            onClick={() => onOpenRecruitForProvince(prov.id)}
          >
            ✚ Raise Squad in {prov.name}
          </button>
        )}
      </div>
    </div>
  )
}
