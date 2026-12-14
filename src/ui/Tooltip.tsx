import { useState, type ReactNode } from 'react'

type TooltipProps = {
  title?: string
  body: string
  placement?: 'top' | 'bottom'
  children: ReactNode
}

export const Tooltip = ({ title, body, placement = 'bottom', children }: TooltipProps) => {
  const [coords, setCoords] = useState<{ x: number; y: number } | null>(null)

  return (
    <span
      style={{ display: 'inline-flex', alignItems: 'center' }}
      onMouseEnter={(e) => {
        const rect = e.currentTarget.getBoundingClientRect()
        setCoords({
          x: rect.left + rect.width * 0.5,
          y: placement === 'top' ? rect.top - 8 : rect.bottom + 8,
        })
      }}
      onMouseLeave={() => setCoords(null)}
    >
      {children}
      {coords && (
        <div
          className="tooltip-box"
          style={{
            left: Math.max(120, Math.min(window.innerWidth - 120, coords.x)),
            top: coords.y,
            transform: placement === 'top' ? 'translate(-50%, -100%)' : 'translate(-50%, 0)',
          }}
        >
          {title && <div className="tooltip-title">{title}</div>}
          <div className="tooltip-body">{body}</div>
        </div>
      )}
    </span>
  )
}
