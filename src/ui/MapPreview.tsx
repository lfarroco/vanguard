import { useMemo } from 'react'
import { generateCityRoads, generateProvinces } from '../game/mapGen'
import type { MapId } from '../game/types'
import { TERRAIN_MODIFIERS } from '../game/units'

type MapPreviewProps = {
  mapId: MapId
  seed: number
}

export const MapPreview = ({ mapId, seed }: MapPreviewProps) => {
  const { provinces, roadEdges } = useMemo(() => {
    const provs = generateProvinces(seed, mapId)
    const roads = generateCityRoads(provs)
    return { provinces: provs, roadEdges: roads }
  }, [mapId, seed])

  const provList = Object.values(provinces)

  return (
    <div
      className="wc3-well"
      style={{
        padding: 4,
        borderRadius: 5,
        background: '#0c1622',
        border: '1.5px solid #8a6d3b',
      }}
    >
      <svg
        viewBox="-31 -22 62 44"
        style={{ width: '100%', height: 138, display: 'block', borderRadius: 3 }}
      >
        <rect x="-31" y="-22" width="62" height="44" fill="#0d1b2a" />

        {provList.map((prov) => {
          const pts = prov.polygon.map((p) => `${p.x.toFixed(2)},${p.z.toFixed(2)}`).join(' ')
          const fill =
            prov.ownerId === 'valoria'
              ? '#2563eb'
              : prov.ownerId === 'ironhold'
                ? '#dc2626'
                : TERRAIN_MODIFIERS[prov.terrain].color
          return (
            <polygon
              key={prov.id}
              points={pts}
              fill={fill}
              fillOpacity={prov.terrain === 'peaks' ? 0.92 : 0.84}
              stroke="#14110e"
              strokeWidth={0.42}
            />
          )
        })}

        {roadEdges.map(([aId, bId]) => {
          const a = provinces[aId]
          const b = provinces[bId]
          if (!a || !b) return null
          return (
            <line
              key={`${aId}-${bId}`}
              x1={a.center.x}
              y1={a.center.z}
              x2={b.center.x}
              y2={b.center.z}
              stroke="#e5c88f"
              strokeOpacity={0.78}
              strokeWidth={0.62}
              strokeLinecap="round"
            />
          )
        })}

        {provList.map((prov) => {
          if (prov.isCapital) {
            return (
              <g key={`cap-${prov.id}`} transform={`translate(${prov.center.x}, ${prov.center.z})`}>
                <circle
                  r={1.65}
                  fill={prov.ownerId === 'valoria' ? '#60a5fa' : '#f87171'}
                  stroke="#fef08a"
                  strokeWidth={0.45}
                />
              </g>
            )
          }
          if (prov.isControlPoint) {
            return (
              <circle
                key={`cp-${prov.id}`}
                cx={prov.center.x}
                cy={prov.center.z}
                r={1.15}
                fill={prov.campReward?.tier === 'dragon' ? '#ef4444' : '#facc15'}
                stroke="#14110e"
                strokeWidth={0.35}
              />
            )
          }
          if (prov.terrain === 'peaks') {
            return (
              <polygon
                key={`pk-${prov.id}`}
                points={`${prov.center.x},${prov.center.z - 1.3} ${prov.center.x - 1.1},${prov.center.z + 0.9} ${prov.center.x + 1.1},${prov.center.z + 0.9}`}
                fill="#e2e8f0"
                fillOpacity={0.85}
              />
            )
          }
          return null
        })}
      </svg>
      <div
        style={{
          display: 'flex',
          justifyContent: 'center',
          gap: 10,
          marginTop: 4,
          fontSize: 9.5,
          color: '#c4b8a1',
        }}
      >
        <span>
          <span style={{ color: '#60a5fa' }}>●</span> Valoria
        </span>
        <span>
          <span style={{ color: '#f87171' }}>●</span> Ironhold
        </span>
        <span>
          <span style={{ color: '#facc15' }}>●</span> Citadel
        </span>
        <span>
          <span style={{ color: '#e2e8f0' }}>▲</span> Peaks
        </span>
      </div>
    </div>
  )
}
