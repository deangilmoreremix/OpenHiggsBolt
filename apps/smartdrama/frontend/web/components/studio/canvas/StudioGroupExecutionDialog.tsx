'use client'

import { Button, Modal, Tag } from 'antd'
import { AimOutlined } from '@ant-design/icons'
import { StudioWorkspaceModalProvider } from '@/components/studio/shell/StudioWorkspaceModalProvider'
import type { StudioGroupImageExecution } from '@/hooks/studio/executeStudioGroupImages'
import './studio-group-execution.css'

const statusLabels = {
  pending: 'Waiting to run',
  running: 'Running',
  completed: 'Done',
  accepted: 'Accepted',
  failed: 'Failed'
}

const statusColors = { pending: 'default', running: 'processing', completed: 'success', accepted: 'processing', failed: 'error' }

export function StudioGroupExecutionDialog({
  open, groupTitle, rows, running, onClose, onLocate
}: {
  open: boolean
  groupTitle: string
  rows: StudioGroupImageExecution[]
  running: boolean
  onClose: () => void
  onLocate: (nodeId: string) => void
}) {
  const completed = rows.filter(row => row.status === 'completed').length
  const accepted = rows.filter(row => row.status === 'accepted').length
  const failed = rows.filter(row => row.status === 'failed').length

  return (
    <StudioWorkspaceModalProvider>
      <Modal open={open} width={520} title="Group run results" footer={null} onCancel={onClose}>
        <div className="studio-group-execution" onPointerDown={event => event.stopPropagation()}>
          <div className="studio-group-execution__summary" role="status">
            <strong>{groupTitle || 'Image group'}</strong>
            <span>{rows.length}  image nodes · done  {completed} · accepted  {accepted} · failed  {failed}{running ? ' · running' : ''}</span>
          </div>
          <ul className="studio-group-execution__list" aria-label="Image node run results">
            {rows.map((row) => (
              <li className="studio-group-execution__row" key={row.id}>
                <div>
                  <div className="studio-group-execution__name">{row.title}</div>
                  {row.reason ? <div className="studio-group-execution__reason">{row.reason}</div> : null}
                </div>
                <Tag color={statusColors[row.status]}>{statusLabels[row.status]}</Tag>
                <Button
                  type="text"
                  size="small"
                  icon={<AimOutlined />}
                  aria-label={`Locate node: ${row.title}`}
                  onClick={() => onLocate(row.id)}
                />
              </li>
            ))}
          </ul>
        </div>
      </Modal>
    </StudioWorkspaceModalProvider>
  )
}
