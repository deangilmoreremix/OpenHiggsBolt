import { Space, Tag, Tooltip } from 'antd';
import { CheckCircleFilled, ExclamationCircleFilled } from '@ant-design/icons';
import type { Model } from './types';
import { getModelBillingOverview } from './billingSummary';

/** 模型列表中的计费总览：无需进入编辑弹窗即可确认是否启用了 SKU 及其价格。 */
export function ModelBillingOverview({ model }: { model: Model }) {
  const overview = getModelBillingOverview(model);
  const visiblePrices = Array.from(new Set(overview.routes.flatMap((route) => route.priceLabels))).slice(0, 2);
  const routeCount = overview.routes.length;
  const details = (
    <div className="billing-overview__tooltip">
      {overview.routes.map((route, index) => (
        <div key={`${route.label}-${index}`}>
          <strong>{route.label}</strong>
          <span>{route.mode === 'SKU'
            ? `SKU ${route.enabledSkuCount}/${route.skuCount} enabled`
            : 'Fixed price'}</span>
          <span>{route.priceLabels.join('; ') || 'Price not configured'}</span>
          {route.priceMissing && <span>Enabled SKU unit prices are incomplete</span>}
        </div>
      ))}
    </div>
  );
  return (
    <Tooltip title={details} placement="left">
      <div className="billing-overview" tabIndex={0} aria-label="Billing configuration overview">
        <Space size={[4, 4]} wrap>
          {overview.skuRouteCount > 0 && <Tag color="purple">SKU billing ·  {overview.enabledSkuCount}  items</Tag>}
          {overview.fixedRouteCount > 0 && <Tag color="blue">Fixed price ·  {overview.fixedRouteCount}  routes</Tag>}
          {model.isFree === true && <Tag color="green">Free for users</Tag>}
          {overview.priceIssueCount > 0
            ? <Tag color="error" icon={<ExclamationCircleFilled />}>Missing prices</Tag>
            : <Tag color="success" icon={<CheckCircleFilled />}>Prices configured</Tag>}
        </Space>
        <div className={visiblePrices.length ? 'billing-overview__price' : 'billing-overview__price billing-overview__price--missing'}>
          {visiblePrices.join('; ') || 'No usable price configured yet'}
        </div>
        <div className="billing-overview__meta">
          {routeCount}  enabled call protocols · model multiplier ×{Number(model.billingMultiplier ?? 1).toFixed(2)}
        </div>
      </div>
    </Tooltip>
  );
}
