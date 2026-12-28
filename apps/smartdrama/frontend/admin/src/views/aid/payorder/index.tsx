import React, { useState } from 'react';
import { Alert, Button, Descriptions, Drawer, Tag, message, Modal, Input, Form, Tabs } from 'antd';
import { AreaChartOutlined, EyeOutlined, ProfileOutlined, SyncOutlined, RollbackOutlined } from '@ant-design/icons';
import CrudPage, { type CrudConfig } from '@/components/CrudPage';
import PageHeader from '@/components/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import {
  listPayorder,
  getPayorder,
  syncPayorder,
  refundPayorder,
  listRechargeOrders,
  rechargeChannelLabels,
  type RechargeFilter
} from '@/api/aid/payorder';
import { parseTime } from '@/utils/ruoyi';
import RechargeStats from './RechargeStats';

const payStatusTagMap: Record<string, { color: string; text: string }> = {
  pending: { color: 'warning', text: 'Pending payment' },
  paid: { color: 'success', text: 'Paid' },
  failed: { color: 'error', text: 'Payment failed' },
  closed: { color: 'default', text: 'Off' },
  refunded: { color: 'orange', text: 'Refunded' }
};

function PayStatus({ value }: { value?: string }) {
  if (!value) return <span>-</span>;
  const hit = payStatusTagMap[value];
  return hit ? <Tag color={hit.color}>{hit.text}</Tag> : <Tag>{value}</Tag>;
}

export default function PayorderPage() {
  const { isSuperAdmin, hasPermi } = useAuth();
  const canSeeStats = isSuperAdmin() && hasPermi('aid:payorder:list');
  const [activeTab, setActiveTab] = useState('orders');
  const [orderScope, setOrderScope] = useState<RechargeFilter>();

  const showPaidOrders = (filter: RechargeFilter) => {
    setOrderScope(filter);
    setActiveTab('orders');
  };

  return canSeeStats ? (
    <>
      <PageHeader title="Payment orders" desc="View actual top-up revenue; query and handle payment orders" />
      <Tabs
        className="payorder-tabs"
        activeKey={activeTab}
        onChange={setActiveTab}
        items={[
          {
            key: 'orders',
            label: <><ProfileOutlined /> Order details</>,
            children: <PayorderList key={JSON.stringify(orderScope) ?? 'all'} scope={orderScope}
              onClearScope={() => setOrderScope(undefined)} />
          },
          {
            key: 'stats',
            label: <><AreaChartOutlined /> Top-up dashboard</>,
            children: <RechargeStats active={activeTab === 'stats'} onShowOrders={showPaidOrders} />
          }
        ]}
      />
    </>
  ) : <PayorderList />;
}

function PayorderList({ scope, onClearScope }: { scope?: RechargeFilter; onClearScope?: () => void }) {
  const [detail, setDetail] = useState<any | null>(null);
  // 退款弹窗状态：保存当前待退款订单 + 一个 refresh 回调
  const [refundCtx, setRefundCtx] = useState<{ row: any; refresh: () => void } | null>(null);
  const [refundLoading, setRefundLoading] = useState(false);
  const [refundForm] = Form.useForm();

  const submitRefund = async () => {
    if (!refundCtx) return;
    let values: { refundReason?: string };
    try {
      values = await refundForm.validateFields();
    } catch {
      return;
    }
    setRefundLoading(true);
    try {
      const res: any = await refundPayorder({
        orderNo: refundCtx.row.orderNo,
        refundReason: values.refundReason
      });
      message.success(res.msg || 'Refund successful');
      const refresh = refundCtx.refresh;
      setRefundCtx(null);
      refundForm.resetFields();
      refresh();
    } finally {
      setRefundLoading(false);
    }
  };

  const config: CrudConfig = {
    title: 'Payment orders',
    permPrefix: 'aid:payorder',
    rowKey: 'id',
    // 后端已下线 add/edit/remove（资金类审计表），前端隐藏对应按钮
    hideAdd: true,
    hideEdit: true,
    hideDelete: true,
    api: {
      list: listPayorder,
      get: getPayorder,
      exportUrl: '/aid/payorder/export'
    },
    searchFields: [
      { name: 'orderNo', label: 'Order no.', type: 'input' },
      { name: 'userId', label: 'User ID', type: 'input' },
      { name: 'payChannel', label: 'Payment channel', type: 'dict', dictType: 'aid_pay_channel' },
      { name: 'payStatus', label: 'Payment status', type: 'dict', dictType: 'aid_pay_status' }
    ],
    columns: [
      { title: 'Order no.', dataIndex: 'orderNo', width: 200, ellipsis: true },
      { title: 'User ID', dataIndex: 'userId', width: 90 },
      { title: 'Product name', dataIndex: 'productName', width: 160, ellipsis: true },
      { title: 'Credits granted', dataIndex: 'credits', width: 100 },
      { title: 'Amount paid', dataIndex: 'payPrice', width: 110, prefix: '¥' },
      { title: 'Payment channel', dataIndex: 'payChannel', dictType: 'aid_pay_channel', width: 110 },
      {
        title: 'Payment status',
        dataIndex: 'payStatus',
        width: 110,
        render: (v: string) => <PayStatus value={v} />
      },
      { title: 'Paid at', dataIndex: 'payTime', dateFormat: true, width: 160 },
      { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
    ],
    rowActions: [
      {
        label: 'Details',
        icon: <EyeOutlined />,
        onClick: async (row) => {
          const res: any = await getPayorder(row.id);
          setDetail(res.data ?? res);
        }
      },
      {
        label: 'Sync',
        icon: <SyncOutlined />,
        perm: 'aid:payorder:sync',
        visible: (row) => row.payStatus === 'pending',
        confirm: (row) => `Sync payment status of order ${row.orderNo}?`,
        onClick: async (row, { refresh }) => {
          const res: any = await syncPayorder(row.orderNo);
          message.success(res.msg || 'Synced');
          refresh();
        }
      },
      {
        label: 'Refund',
        icon: <RollbackOutlined />,
        danger: true,
        perm: 'aid:payorder:refund',
        // 仅已支付订单可退款
        visible: (row) => row.payStatus === 'paid',
        onClick: (row, { refresh }) => {
          refundForm.resetFields();
          setRefundCtx({ row, refresh });
        }
      }
    ]
  };

  return (
    <>
      {scope && (
        <Alert
          className="payorder-scope"
          type="info"
          showIcon
          message={`Paid · ${scope.startDate} to ${scope.endDate} · ${rechargeChannelLabels[scope.channel]}`}
          action={<Button size="small" onClick={onClearScope}>View all orders</Button>}
        />
      )}
      <CrudPage config={scope ? {
        ...config,
        exportable: false,
        searchFields: config.searchFields?.filter(({ name }) => name !== 'payChannel' && name !== 'payStatus'),
        api: { ...config.api, list: (query) => listRechargeOrders(scope, query) }
      } : config} />
      <Drawer
        open={!!detail}
        width={560}
        title="Order details"
        onClose={() => setDetail(null)}
      >
        {detail && (
          <Descriptions column={1} bordered size="small">
            <Descriptions.Item label="Order no.">{detail.orderNo}</Descriptions.Item>
            <Descriptions.Item label="User ID">{detail.userId}</Descriptions.Item>
            <Descriptions.Item label="Product name">{detail.productName}</Descriptions.Item>
            <Descriptions.Item label="Credits granted">{detail.credits}</Descriptions.Item>
            <Descriptions.Item label="Original price">¥{detail.originalPrice}</Descriptions.Item>
            <Descriptions.Item label="Discount">
              {detail.discount ? (detail.discount * 10).toFixed(1) + ' (discount)' : '-'}
            </Descriptions.Item>
            <Descriptions.Item label="Amount paid">
              <span style={{ color: '#ef4444', fontWeight: 600 }}>¥{detail.payPrice}</span>
            </Descriptions.Item>
            <Descriptions.Item label="Payment status">
              <PayStatus value={detail.payStatus} />
            </Descriptions.Item>
            <Descriptions.Item label="Paid at">
              {parseTime(detail.payTime) || '-'}
            </Descriptions.Item>
            <Descriptions.Item label="Expires at">
              {parseTime(detail.expireTime) || '-'}
            </Descriptions.Item>
            <Descriptions.Item label="Created at">
              {parseTime(detail.createTime)}
            </Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>

      <Modal
        open={!!refundCtx}
        title="Order refund"
        okText="Confirm refund"
        okButtonProps={{ danger: true, loading: refundLoading }}
        onOk={submitRefund}
        onCancel={() => {
          setRefundCtx(null);
          refundForm.resetFields();
        }}
        destroyOnClose
      >
        {refundCtx && (
          <>
            <Descriptions column={1} size="small" style={{ marginBottom: 16 }}>
              <Descriptions.Item label="Order no.">{refundCtx.row.orderNo}</Descriptions.Item>
              <Descriptions.Item label="User ID">{refundCtx.row.userId}</Descriptions.Item>
              <Descriptions.Item label="Refund amount">
                <span style={{ color: '#ef4444', fontWeight: 600 }}>¥{refundCtx.row.payPrice}</span>
              </Descriptions.Item>
              <Descriptions.Item label="Credits to claw back">{refundCtx.row.credits}</Descriptions.Item>
            </Descriptions>
            <div style={{ color: '#ad6800', marginBottom: 12, fontSize: 12 }}>
              A full refund goes back through the original channel and the credits granted by this order are clawed back. If the user has spent them and the balance is insufficient, the refund fails; verify manually.
            </div>
            <Form form={refundForm} layout="vertical">
              <Form.Item
                name="refundReason"
                label="Refund reason"
                rules={[{ required: true, message: 'Enter a refund reason' }]}
              >
                <Input.TextArea rows={3} maxLength={200} showCount placeholder="Enter a refund reason" />
              </Form.Item>
            </Form>
          </>
        )}
      </Modal>
    </>
  );
}
