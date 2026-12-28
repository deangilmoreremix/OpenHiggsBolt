'use client'

import { MoonOutlined, SunOutlined } from '@ant-design/icons'
import { Button, Tooltip } from 'antd'
import { useStudioFreeTheme } from './StudioFreeThemeProvider'

export function StudioFreeThemeSwitch({ className = '' }: { className?: string }) {
  const { theme, isAutomatic, siteSynced, toggleTheme } = useStudioFreeTheme()
  const currentName = theme === 'opal' ? 'Moon white' : 'Mist'
  const modeName = isAutomatic ? `Auto (now ${currentName})` : currentName
  const nextName = siteSynced ? theme === 'opal' ? 'Mist' : 'Moon white'
    : isAutomatic ? 'Moon white' : theme === 'opal' ? 'Mist' : 'Auto'

  return (
    <Tooltip title={`Current ${modeName}; click to switch to ${nextName}`}>
      <Button
        type="text"
        shape="circle"
        className={`studio-free-theme-switch${className ? ` ${className}` : ''}`}
        icon={(
          <span className="studio-free-theme-switch__icon" aria-hidden>
            {theme === 'opal' ? <SunOutlined /> : <MoonOutlined />}
            {isAutomatic ? <small>A</small> : null}
          </span>
        )}
        aria-label={`Theme: ${modeName}; switch to ${nextName}`}
        onClick={toggleTheme}
      />
    </Tooltip>
  )
}
