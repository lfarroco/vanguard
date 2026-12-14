import type { FactionId } from '../game/types'

type FactionFlagProps = {
  factionId: FactionId
  width?: number
  height?: number
}

export const FactionFlag = ({ factionId, width = 22, height = 15 }: FactionFlagProps) => {
  if (factionId === 'valoria') {
    return (
      <svg
        width={width}
        height={height}
        viewBox="0 0 36 24"
        style={{
          borderRadius: 2,
          border: '1px solid rgba(250,204,21,0.65)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.6)',
          flexShrink: 0,
          display: 'block',
        }}
      >
        <rect width="36" height="24" fill="#1d4ed8" />
        <rect x="0" y="0" width="18" height="12" fill="#2563eb" />
        <rect x="18" y="12" width="18" height="12" fill="#2563eb" />
        <polygon points="0,12 18,3 36,12 18,21" fill="#1e3a8a" stroke="#facc15" strokeWidth="1.2" />
        <path d="M12 15 L13.5 9.5 L16.5 12 L18 8.5 L19.5 12 L22.5 9.5 L24 15 Z" fill="#facc15" />
        <rect x="12" y="15.5" width="12" height="2" rx="0.6" fill="#fde047" />
      </svg>
    )
  }

  if (factionId === 'neutral') {
    return (
      <svg
        width={width}
        height={height}
        viewBox="0 0 36 24"
        style={{
          borderRadius: 2,
          border: '1px solid rgba(203,213,225,0.45)',
          boxShadow: '0 1px 3px rgba(0,0,0,0.6)',
          flexShrink: 0,
          display: 'block',
        }}
      >
        <rect width="36" height="24" fill="#334155" />
        <polygon points="0,0 36,24 0,24" fill="#475569" />
        <circle cx="18" cy="11" r="5" fill="#cbd5e1" />
        <circle cx="16.2" cy="10.5" r="1.2" fill="#1e293b" />
        <circle cx="19.8" cy="10.5" r="1.2" fill="#1e293b" />
        <rect x="15.5" y="15.5" width="5" height="2.4" rx="0.6" fill="#cbd5e1" />
      </svg>
    )
  }

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 36 24"
      style={{
        borderRadius: 2,
        border: '1px solid rgba(226,232,240,0.55)',
        boxShadow: '0 1px 3px rgba(0,0,0,0.6)',
        flexShrink: 0,
        display: 'block',
      }}
    >
      <rect width="36" height="24" fill="#991b1b" />
      <polygon points="0,0 36,0 18,12" fill="#b91c1c" />
      <polygon points="0,24 36,24 18,12" fill="#7f1d1d" />
      <rect x="0" y="10.2" width="36" height="3.6" fill="#1e293b" />
      <rect x="16.2" y="0" width="3.6" height="24" fill="#1e293b" />
      <polygon points="18,5 23,12 18,19 13,12" fill="#dc2626" stroke="#e2e8f0" strokeWidth="1.3" />
      <circle cx="18" cy="12" r="2.2" fill="#f8fafc" />
    </svg>
  )
}

export const FactionShield = ({ factionId, size = 34 }: { factionId: FactionId; size?: number }) => {
  const h = Math.round(size * 1.15)
  if (factionId === 'valoria') {
    return (
      <svg
        width={size}
        height={h}
        viewBox="0 0 36 42"
        style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.7))', flexShrink: 0, display: 'block' }}
      >
        <path
          d="M3 4 L33 4 L33 21 C33 31 18 39 18 39 C18 39 3 31 3 21 Z"
          fill="#1e3a8a"
          stroke="#facc15"
          strokeWidth="2.2"
        />
        <path
          d="M5.5 6.5 L30.5 6.5 L30.5 20.5 C30.5 28.5 18 35.5 18 35.5 C18 35.5 5.5 28.5 5.5 20.5 Z"
          fill="#2563eb"
        />
        <path d="M11 22 L13 13 L16.5 17 L18 11.5 L19.5 17 L23 13 L25 22 Z" fill="#facc15" />
        <rect x="11" y="23" width="14" height="3" rx="0.8" fill="#fde047" />
      </svg>
    )
  }

  return (
    <svg
      width={size}
      height={h}
      viewBox="0 0 36 42"
      style={{ filter: 'drop-shadow(0 2px 6px rgba(0,0,0,0.7))', flexShrink: 0, display: 'block' }}
    >
      <path
        d="M3 4 L33 4 L33 21 C33 31 18 39 18 39 C18 39 3 31 3 21 Z"
        fill="#7f1d1d"
        stroke="#e2e8f0"
        strokeWidth="2.2"
      />
      <polygon points="18,11 26,20 18,29 10,20" fill="#dc2626" stroke="#f8fafc" strokeWidth="1.6" />
      <circle cx="18" cy="20" r="3" fill="#f8fafc" />
    </svg>
  )
}
