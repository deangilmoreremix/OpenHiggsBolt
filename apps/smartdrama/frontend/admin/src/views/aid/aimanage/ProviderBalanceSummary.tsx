import { Alert, Card, Col, Descriptions, Empty, Row, Statistic, Table, Tag, Typography } from 'antd';
import { accountDate, accountDetailRows, accountNumber, accountUsage, serviceTrialRows } from './providerAccountSummary';

export interface ProviderBalanceData {
  balance?: number | string;
  unit?: string;
  queriedAt?: number;
  isAvailable?: boolean;
  balanceAvailable?: boolean;
  delayNotice?: string;
  balanceInfos?: { currency: string; total_balance: string; granted_balance: string; topped_up_balance: string }[];
  remains?: { type: string; credit_remain: number | string; concurrency_limit?: number; current_concurrency?: number }[];
  resource_pack_subscribe_infos?: Record<string, any>[];
  credits?: number;
  creditsUsed?: number;
  accountDetails?: Record<string, unknown>;
  balanceKind?: string;
}

export function balanceNumber(value: unknown): string {
  if ((typeof value !== 'number' && typeof value !== 'string') || String(value).trim() === '') return 'Unknown';
  const number = Number(value);
  return Number.isFinite(number) ? number.toLocaleString('en-US', { maximumFractionDigits: 8 }) : 'Invalid amount format';
}

const packageNames: Record<string, string> = { test: 'Test resource pack', metered: 'Credit resource pack', concurrent: 'Concurrency resource pack' };

export default function ProviderBalanceSummary({ data }: { data: ProviderBalanceData | null }) {
  if (!data) return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="Official account balance is shown after query" />;
  const currencies = data.balanceInfos;
  const characters = data.balanceKind === 'characters' || data.unit === 'characters';
  const knownBalance = data.balanceAvailable !== false && accountNumber(data.balance) != null;
  const unit = characters ? 'Characters' : data.unit;
  const trials = serviceTrialRows(data.accountDetails);
  const detailRows = accountDetailRows(data.accountDetails);
  const { summary, daily } = accountUsage(data.accountDetails);
  return <>
    {!currencies?.length && !knownBalance && <Alert type="info" showIcon
      message={characters ? 'Remaining character quota not obtained this time' : 'The official API returned no cash balance this time'}
      description={characters ? 'Returned total and used character quotas are shown separately; missing values stay unknown.'
        : 'This does not mean the cash balance is zero. Trial counts and account usage returned by the vendor are shown below; check the cash balance in the provider console.'}
      style={{ marginBottom: 12 }} />}
    {data.isAvailable === false && <Alert type="warning" showIcon message="The vendor flags insufficient balance for calls. Check the balance with the provider." style={{ marginBottom: 12 }} />}
    {currencies?.length ? <Row gutter={[12, 12]}>
      {currencies.map((row) => <Col xs={24} md={12} key={row.currency}>
        <Card size="small"><Statistic title={`Available balance · ${row.currency}`} value={0} formatter={() => balanceNumber(row.total_balance)} />
          <Descriptions size="small" column={1} style={{ marginTop: 12 }} items={[
            { key: 'grant', label: 'Gifted balance', children: `${balanceNumber(row.granted_balance)} ${row.currency}` },
            { key: 'paid', label: 'Topped-up balance', children: `${balanceNumber(row.topped_up_balance)} ${row.currency}` }
          ]} />
        </Card>
      </Col>)}
    </Row> : (knownBalance || data.credits != null || data.creditsUsed != null) && <Card size="small">
      {knownBalance && <Statistic title={characters ? 'Remaining character quota' : data.unit?.toLowerCase() === 'credits' ? 'Available credits' : 'Available balance'} value={0}
        formatter={() => balanceNumber(data.balance)} suffix={unit || undefined} />}
      {(data.credits != null || data.creditsUsed != null) && <Descriptions size="small" column={2} style={{ marginTop: 12 }} items={[
        { key: 'credits', label: characters ? 'Total characters this period' : 'Accumulated quota', children: `${balanceNumber(data.credits)} ${unit || ''}` },
        { key: 'used', label: characters ? 'Characters used this period' : 'Total consumed', children: `${balanceNumber(data.creditsUsed)} ${unit || ''}` }
      ]} />}
    </Card>}
    {detailRows.length > 0 && <Card size="small" title="Account info" style={{ marginTop: 16 }}>
      <Descriptions size="small" column={{ xs: 1, sm: 2 }} items={detailRows.map((row) => ({ key: row.key, label: row.label, children: row.value }))} />
    </Card>}
    {trials.length > 0 && <Card size="small" title="Trial quota per service" style={{ marginTop: 16 }}>
      <Table size="small" rowKey="code" pagination={false} dataSource={trials} scroll={{ x: 560 }} columns={[
        { title: 'Service', dataIndex: 'label' },
        { title: 'Access', dataIndex: 'available', render: (value: boolean) => <Tag color={value ? 'green' : 'default'}>{value ? 'Accessible' : 'Access not returned'}</Tag> },
        { title: 'Gifted count', dataIndex: 'granted', render: balanceNumber },
        { title: 'Used count', dataIndex: 'used', render: balanceNumber },
        { title: 'Remaining count', dataIndex: 'remaining', render: balanceNumber }
      ]} />
      <Typography.Paragraph type="secondary" style={{ marginBottom: 0, marginTop: 8 }}>Each service quota is independent; having trials does not mean any duration, multiple results or paid options are free.</Typography.Paragraph>
    </Card>}
    {Object.keys(summary).length > 0 && <Card size="small" title="Account usage statistics" style={{ marginTop: 16 }}>
      <Descriptions size="small" column={2} items={[
        { key: 'requests', label: 'Request count', children: balanceNumber(summary.total_requests) },
        { key: 'duration', label: 'Total output duration', children: `${balanceNumber(summary.total_duration_seconds)} s` },
        { key: 'cost', label: 'Total spend', children: `${balanceNumber(summary.total_cost)} USD` },
        { key: 'period', label: 'Statistics range', children: `${accountDate(summary.period_start)} to ${accountDate(summary.period_end)}` }
      ]} />
    </Card>}
    {daily.length > 0 && <Table size="small" style={{ marginTop: 16 }} pagination={false} rowKey={(row) => String(row.date)}
      dataSource={daily} columns={[
        { title: 'Date', dataIndex: 'date', render: (value: unknown) => typeof value === 'string' ? value : 'Unknown' },
        { title: 'Request count', dataIndex: 'requests', render: balanceNumber },
        { title: 'Output duration (s)', dataIndex: 'duration_seconds', render: balanceNumber },
        { title: 'Spend (USD)', dataIndex: 'cost', render: balanceNumber }
      ]} />}
    {Array.isArray(data.remains) && <Table size="small" style={{ marginTop: 16 }} pagination={false}
      dataSource={data.remains} rowKey="type" locale={{ emptyText: 'The vendor returned no credit pack details' }} columns={[
        { title: 'Pack type', dataIndex: 'type', render: (value: string) => packageNames[value] || value },
        { title: 'Remaining credits', dataIndex: 'credit_remain', render: balanceNumber },
        { title: 'Concurrency limit', dataIndex: 'concurrency_limit', render: (value: unknown) => value == null ? '—' : balanceNumber(value) },
        { title: 'Concurrency in use', dataIndex: 'current_concurrency', render: (value: unknown) => value == null ? '—' : balanceNumber(value) }
      ]} />}
    <Typography.Paragraph type="secondary" style={{ marginTop: 12, marginBottom: 0 }}>
      Data comes from the provider account; credits are not CNY and currencies are not combined. User credits in this system are not affected.
    </Typography.Paragraph>
  </>;
}
