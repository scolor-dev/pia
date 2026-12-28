import { Settings } from 'lucide-react'
import { type ColorSchemePref, useColorScheme, useSystemIsDark } from '../theme'

export function ActivityBar() {
  return (
    <nav className="activity-bar" aria-label="アクティビティバー">
      <div className="activity-top" />
      <div className="activity-bottom">
        <button
          type="button"
          className="activity-item"
          popoverTarget="settings-popover"
          aria-label="設定"
          title="設定"
        >
          <Settings size={24} strokeWidth={1.5} />
        </button>
        <SettingsPopover />
      </div>
    </nav>
  )
}

function SettingsPopover() {
  const [pref, setPref] = useColorScheme()
  const systemIsDark = useSystemIsDark()

  const options: { value: ColorSchemePref; label: string }[] = [
    { value: 'system', label: `システム（現在: ${systemIsDark ? 'ダーク' : 'ライト'}）` },
    { value: 'light', label: 'ライト' },
    { value: 'dark', label: 'ダーク' },
  ]

  return (
    <div id="settings-popover" className="settings-popover" popover="auto">
      <fieldset>
        <legend>カラーテーマ</legend>
        {options.map((o) => (
          <label key={o.value} className="radio-row">
            <input
              type="radio"
              name="color-scheme"
              value={o.value}
              checked={pref === o.value}
              onChange={() => setPref(o.value)}
            />
            {o.label}
          </label>
        ))}
      </fieldset>
    </div>
  )
}
