import type { AlertKind, GameAlert } from '../game/alerts'
import { GameIcon, type GameIconId } from './GameIcon'
import { Tooltip } from './Tooltip'

type AlertBannersProps = {
  alerts: GameAlert[]
  onClickAlert: (alert: GameAlert) => void
}

const ALERT_ICON: Record<AlertKind, GameIconId> = {
  siege: 'castle',
  incoming: 'war',
  battle: 'battle',
  attrition: 'bandits',
  truce: 'truce',
  idle: 'footmen',
  supply: 'manpower',
  promote: 'paladins',
  recruit: 'recruit',
  upgrade: 'market',
}

export const AlertBanners = ({ alerts, onClickAlert }: AlertBannersProps) => {
  if (alerts.length === 0) return null

  return (
    <div className="eu4-alert-bar">
      {alerts.map((alert) => (
        <Tooltip key={alert.id} placement="bottom" title={alert.title} body={alert.body}>
          <button
            className={`eu4-banner eu4-banner-${alert.severity}`}
            onClick={() => onClickAlert(alert)}
          >
            <GameIcon id={ALERT_ICON[alert.id]} size={20} rounded={3} />
            {alert.count !== undefined && (
              <span className="eu4-banner-count">{alert.count}</span>
            )}
          </button>
        </Tooltip>
      ))}
    </div>
  )
}
