import { theme, type ThemeConfig } from 'antd'
import { brand, brandAlpha } from '@/config/brand'

/** The dark algorithm dims the seed color; keep the product's exact primary. */
export function brandAlgorithm(base: typeof theme.darkAlgorithm): typeof theme.darkAlgorithm {
  return (seed, map) => ({ ...base(seed, map), colorPrimary: brand.primary, colorPrimaryHover: brand.hover, colorPrimaryActive: brand.hover })
}

const GLOBAL_FEEDBACK_Z_INDEX = 20000

/**
 * Product-wide Ant Design theme.
 *
 * The legacy Nuxt application uses a dark shell on every route. Keeping the
 * palette in tokens makes regular components, portals and status variants use
 * the same dark algorithm instead of patching generated selectors one by one.
 */
export const AID_ANTD_THEME: ThemeConfig = {
  algorithm: brandAlgorithm(theme.darkAlgorithm),
  token: {
    fontFamily: 'inherit',
    colorPrimary: brand.primary,
    colorInfo: brand.primary,
    colorLink: brand.primary,
    colorBgBase: brand.bg,
    colorBgLayout: brand.bg,
    colorBgContainer: brand.card,
    colorBgElevated: brand.card,
    colorBgSpotlight: '#303137',
    colorText: '#e6edf3',
    colorTextSecondary: '#8e97a5',
    colorTextTertiary: 'rgba(142, 151, 165, 0.72)',
    colorBorder: brandAlpha(0.28),
    colorBorderSecondary: brandAlpha(0.16),
    colorFillSecondary: brandAlpha(0.1),
    colorFillTertiary: brandAlpha(0.06),
    colorFillQuaternary: brandAlpha(0.04),
    controlItemBgHover: brandAlpha(0.12),
    controlItemBgActive: brandAlpha(0.22),
    controlOutline: brandAlpha(0.2),
    borderRadius: 8,
    borderRadiusLG: 12,
    colorTextLightSolid: brand.on,
    wireframe: false
  },
  components: {
    Tooltip: { colorTextLightSolid: '#ffffff', colorBgSpotlight: '#303137' },
    Button: { primaryColor: brand.on },
    Modal: {
      contentBg: brand.card,
      headerBg: brand.card,
      footerBg: brand.card,
      titleColor: '#e6edf3'
    },
    Message: {
      contentBg: brand.card,
      // 全局反馈高于业务 Portal、视频预览及编辑器；静态 API 和 hooks 共用。
      zIndexPopup: GLOBAL_FEEDBACK_Z_INDEX
    },
    Notification: {
      zIndexPopup: GLOBAL_FEEDBACK_Z_INDEX
    },
    Drawer: {
      colorBgElevated: brand.card,
      colorBgContainer: brand.card
    },
    Select: {
      selectorBg: brand.panel,
      clearBg: brand.card,
      optionActiveBg: brandAlpha(0.12),
      optionSelectedBg: brandAlpha(0.22),
      optionSelectedColor: brand.primary,
      multipleItemBg: brandAlpha(0.22),
      hoverBorderColor: brand.primary,
      activeBorderColor: brand.primary,
      activeOutlineColor: brandAlpha(0.2)
    },
    Input: {
      addonBg: brand.panel,
      hoverBg: brand.panel,
      activeBg: brand.panel,
      hoverBorderColor: brand.primary,
      activeBorderColor: brand.primary,
      activeShadow: `0 0 0 2px ${brandAlpha(0.2)}`
    },
    InputNumber: {
      hoverBg: brand.panel,
      activeBg: brand.panel,
      hoverBorderColor: brand.primary,
      activeBorderColor: brand.primary,
      activeShadow: `0 0 0 2px ${brandAlpha(0.2)}`
    },
    DatePicker: {
      hoverBg: brand.panel,
      activeBg: brand.panel,
      hoverBorderColor: brand.primary,
      activeBorderColor: brand.primary,
      activeShadow: `0 0 0 2px ${brandAlpha(0.2)}`,
      cellHoverBg: brandAlpha(0.12),
      cellActiveWithRangeBg: brandAlpha(0.22)
    },
    Dropdown: {
      colorBgElevated: brand.card
    },
    Popover: {
      colorBgElevated: brand.card
    },
  }
}
