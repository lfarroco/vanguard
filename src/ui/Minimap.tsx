import { computeVisibleProvinces, getSquadWorldPosition } from '../game/simulation'
import type { GameState, MapMode, Vec2 } from '../game/types'
import { TERRAIN_MODIFIERS } from '../game/units'

type MinimapProps = {
  state: GameState
  mapMode: MapMode
  selectedProvinceId: string | null
  onFocusPosition: (pos: Vec2) => void
}

const MIN_X = -30
const MAX_X = 30
const MIN_Z = -20
const MAX_Z = 20
const VIEW_W = 248
const VIEW_H = 144

const toSvgX = (x: number): number => ((x - MIN_X) / (MAX_X - MIN_X)) * VIEW_W
const toSvgY = (z: number): number => ((z - MIN_Z) / (MAX_Z - MIN_Z)) * VIEW_H

export const Minimap = ({
  state,
  mapMode,
  selectedProvinceId,
  onFocusPosition,
}: MinimapProps) => {
  const visibleProvs = computeVisibleProvinces(
    state.playerFactionId,
    state.provinces,
    state.squads,
  )
  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const nx = (e.clientX - rect.left) / rect.width
    const nz = (e.clientY - rect.top) / rect.height
    onFocusPosition({
      x: MIN_X + nx * (MAX_X - MIN_X),
      z: MIN_Z + nz * (MAX_Z - MIN_Z),
    })
  }

  return (
    <svg
      width={VIEW_W}
      height={VIEW_H}
      viewBox={`0 0 ${VIEW_W} ${VIEW_H}`}
      className="wc3-well"
      style={{ cursor: 'crosshair', display: 'block', flexShrink: 0 }}
      onClick={handleClick}
    >
      <rect width={VIEW_W} height={VIEW_H} fill="#0e2233" />

      {Object.values(state.provinces).map((prov) => {
        const pts = prov.polygon.map((p) => `${toSvgX(p.x).toFixed(1)},${toSvgY(p.z).toFixed(1)}`).join(' ')
        const isVisible = visibleProvs.has(prov.id)
        const isImpassable = TERRAIN_MODIFIERS[prov.terrain].isImpassable
        const fill = isImpassable
          ? '#334155'
          : !isVisible
            ? '#16202b'
            : mapMode === 'terrain'
              ? TERRAIN_MODIFIERS[prov.terrain].color
              : prov.ownerId === 'valoria'
                ? '#2563eb'
                : prov.ownerId === 'ironhold'
                  ? '#dc2626'
                  : '#4b5a4e'
        const stroke =
          prov.id === selectedProvinceId
            ? '#facc15'
            : !isVisible
              ? '#0f172a'
              : prov.ownerId === 'valoria'
                ? '#60a5fa'
                : prov.ownerId === 'ironhold'
                  ? '#f87171'
                  : '#1e293b'
        return (
          <polygon
            key={prov.id}
            points={pts}
            fill={fill}
            stroke={stroke}
            strokeWidth={prov.id === selectedProvinceId ? 1.8 : 0.8}
          />
        )
      })}

      {state.roadEdges.map(([aId, bId]) => {
        const a = state.provinces[aId]
        const b = state.provinces[bId]
        if (!a || !b) return null
        return (
          <line
            key={`${aId}-${bId}`}
            x1={toSvgX(a.center.x)}
            y1={toSvgY(a.center.z)}
            x2={toSvgX(b.center.x)}
            y2={toSvgY(b.center.z)}
            stroke="#cbb384"
            strokeWidth={1}
            opacity={0.7}
          />
        )
      })}

      {Object.values(state.squads)
        .filter(
          (sq) =>
            sq.factionId === state.playerFactionId ||
            visibleProvs.has(sq.provinceId) ||
            Boolean(sq.movement && visibleProvs.has(sq.movement.toProvinceId)),
        )
        .map((sq) => {
        const pos = getSquadWorldPosition(sq, state.provinces)
        const color =
          sq.factionId === 'valoria'
            ? '#93c5fd'
            : sq.factionId === 'ironhold'
              ? '#fca5a5'
              : '#fbbf24'
        return (
          <circle
            key={sq.id}
            cx={toSvgX(pos.x)}
            cy={toSvgY(pos.z)}
            r={sq.factionId === 'neutral' ? 2.1 : 3.1}
            fill={color}
            stroke="#090d12"
            strokeWidth={0.8}
          />
        )
      })}

      {Object.values(state.battles)
        .filter(
          (bat) =>
            visibleProvs.has(bat.targetProvinceId) ||
            bat.originProvinceIds.some((oId) => visibleProvs.has(oId)),
        )
        .map((bat) => (
        <circle
          key={bat.id}
          cx={toSvgX(bat.position.x)}
          cy={toSvgY(bat.position.z)}
          r={4.5}
          fill="#ef4444"
          stroke="#facc15"
          strokeWidth={1.3}
        />
      ))}
    </svg>
  )
}
