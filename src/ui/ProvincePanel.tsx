import type { GameState } from '../game/types'
import { TERRAIN_MODIFIERS } from '../game/units'

type ProvincePanelProps = {
  state: GameState
  provinceId: string
  onClose: () => void
  onSelectSquad: (squadId: string, additive: boolean) => void
  onOpenRecruitForProvince: (provinceId: string) => void
}

export const ProvincePanel = ({
  state,
  provinceId,
  onClose,
  onSelectSquad,
  onOpenRecruitForProvince,
}: ProvincePanelProps) => {
  const prov = state.provinces[provinceId]
  if (!prov) return null

  const owner = state.factions[prov.ownerId]
  const terrain = TERRAIN_MODIFIERS[prov.terrain]
  const stationed = Object.values(state.squads).filter((s) => s.provinceId === prov.id)
  const isPlayerOwned = prov.ownerId === state.playerFactionId && !terrain.isImpassable
  const hasRoad = state.roadEdges.some(([a, b]) => a === prov.id || b === prov.id)

  return (
    <div
      className="panel"
      style={{
        position: 'absolute',
        top: 84,
        left: 12,
        width: 280,
        zIndex: 25,
      }}
    >
      <div className="panel-header">
        <div>
          <div className="font-display" style={{ fontSize: 15, fontWeight: 700, color: '#fef08a' }}>
            {prov.isCapital ? '♛ ' : ''}
            {prov.name}
          </div>
          <div style={{ fontSize: 11, color: owner.color, fontWeight: 600 }}>
            {owner.emblem} {owner.name}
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
                <div style={{ color: '#4ade80' }}>Def +{Math.round(terrain.defenseBonus * 100)}%</div>
                <div style={{ color: '#cbd5e1' }}>
                  Off-Road ×{(terrain.moveCost * 1.35).toFixed(2)}
                </div>
              </>
            )}
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
          <div className="resource-pill" style={{ justifyContent: 'center' }}>
            <span style={{ color: '#facc15' }}>●</span> +{prov.goldIncome}
          </div>
          <div className="resource-pill" style={{ justifyContent: 'center' }}>
            <span style={{ color: '#c084fc' }}>✦</span> +{prov.manaIncome}
          </div>
          <div className="resource-pill" style={{ justifyContent: 'center' }}>
            <span style={{ color: '#38bdf8' }}>⚔</span> +{prov.manpowerIncome}
          </div>
        </div>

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
                      {Math.round(sq.org)}/{sq.maxOrg} Org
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
