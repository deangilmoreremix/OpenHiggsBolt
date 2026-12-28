import { CheckCircleFilled, ExportOutlined } from '@ant-design/icons';
import { Button, Modal, Space, Typography, theme } from 'antd';

export default function TokenDanceOldKeyNotice({ open, oldHint, onClose }: {
  open: boolean; oldHint?: string; onClose: () => void;
}) {
  const { token } = theme.useToken();

  return <Modal title={<Space><CheckCircleFilled aria-hidden style={{ color: token.colorSuccess }} />New key saved</Space>}
    open={open} onCancel={onClose} width={520} centered
    footer={<Button type="primary" onClick={onClose}>Got it</Button>}>
    <Space direction="vertical" size={20} style={{ width: '100%', paddingTop: 8 }}>
      <Typography.Paragraph style={{ margin: 0 }}>Authorization complete, no manual entry needed. The old key is not deleted automatically; clean it up later on the official site.</Typography.Paragraph>
      <div style={{ width: '100%', padding: 16, borderRadius: token.borderRadiusLG, background: token.colorFillAlter,
        border: `1px solid ${token.colorBorderSecondary}` }}>
        <Typography.Text strong>Confirm before deleting the old key</Typography.Text>
        {oldHint && <div style={{ marginTop: 8, overflowWrap: 'anywhere' }}><Typography.Text type="secondary">Old key: {oldHint}</Typography.Text></div>}
        <ul style={{ margin: '12px 0', paddingLeft: 20, lineHeight: 1.8 }}>
          <li>Tasks submitted and top-up queries made with the old key have finished.</li>
          <li>No other program is still using the old key.</li>
        </ul>
        <Typography.Text strong>Do not delete the newly authorized key.</Typography.Text>
      </div>
      <div>
        <Typography.Link href="https://tokendance.space/keys" target="_blank" rel="noopener noreferrer"
          style={{ display: 'inline-flex', alignItems: 'center', gap: 8, minHeight: 32 }}>
          Go to TokenDance API Key management<ExportOutlined aria-hidden />
        </Typography.Link>
        <Typography.Paragraph type="secondary" style={{ margin: '4px 0 0' }}>
          Opens the official site in a new window; after signing in you can view and delete old keys no longer used.
        </Typography.Paragraph>
      </div>
    </Space>
  </Modal>;
}
