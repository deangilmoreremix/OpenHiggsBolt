'use client'

import { QuestionCircleOutlined } from '@ant-design/icons'
import { StudioCanvasTooltip } from '@/components/studio/canvas/StudioCanvasTooltip'

export function StudioComposerAdvancedSettings({
  autoLinkEnabled,
  onAutoLinkChange
}: {
  autoLinkEnabled: boolean
  onAutoLinkChange: (next: boolean) => void
}) {
  return (
    <div className="studio-composer-advanced">
      <div className="studio-composer-advanced__title">Advanced settings</div>
      <div className="studio-composer-advanced__row">
        <div className="studio-composer-advanced__label">
          <span>AutoLink smart references</span>
          <StudioCanvasTooltip title="When on, image and video nodes with matching names are referenced automatically on blur or submit">
            <button type="button" className="studio-composer-advanced__help" aria-label="About smart references">
              <QuestionCircleOutlined />
            </button>
          </StudioCanvasTooltip>
        </div>
        <button
          type="button"
          role="switch"
          aria-label="AutoLink smart references"
          aria-checked={autoLinkEnabled}
          className={`studio-composer-advanced__switch${autoLinkEnabled ? ' is-on' : ''}`}
          onClick={() => onAutoLinkChange(!autoLinkEnabled)}
        >
          <i />
        </button>
      </div>
    </div>
  )
}
