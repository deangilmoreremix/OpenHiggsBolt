import { EyeOutlined } from '@ant-design/icons'

export function PublicProjectReadonlyBadge() {
  return (
    <span className="public-project-readonly-badge" aria-label="Read-only project preview">
      <EyeOutlined />
      Read-only preview
    </span>
  )
}
