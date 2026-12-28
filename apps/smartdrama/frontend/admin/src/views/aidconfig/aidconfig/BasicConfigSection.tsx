import React from 'react';
import { Tag } from 'antd';
import {
  ApartmentOutlined,
  CheckCircleFilled,
  GlobalOutlined,
  LinkOutlined,
  SafetyCertificateOutlined
} from '@ant-design/icons';

import ValueField from './ValueField';
import './BasicConfigSection.less';

interface BasicConfigItem {
  id: number;
  configName: string;
  configValue: string;
  configDict?: string;
  _modified: boolean;
}

interface Props {
  items: BasicConfigItem[];
  onChange: (id: number, value: string) => void;
}

interface FieldMeta {
  label: string;
  description: string;
  wide?: boolean;
}

const FIELD_META: Record<string, FieldMeta> = {
  site_name: {
    label: 'Website name',
    description: 'Brand name used in basic platform info.'
  },
  membership_agreement: {
    label: 'Membership agreement',
    description: 'Page URL with rules for membership activation, benefits, renewal and refunds.'
  },
  terms_of_service: {
    label: 'User agreement',
    description: 'Page URL describing registration, usage rules and user responsibilities.'
  },
  privacy_policy: {
    label: 'Privacy policy',
    description: 'Page URL describing personal information processing, storage and user rights.'
  },
  personal_information_collection_list: {
    label: 'Personal information collection list',
    description: 'Lists collected fields, purposes and processing methods.'
  },
  app_permissions_description: {
    label: 'App permissions',
    description: 'Lists system permissions requested by the client and their use cases.'
  },
  third_party_sdk_and_information_sharing_list: {
    label: 'Third-party SDK list',
    description: 'Page URL describing third-party SDKs, shared information and purposes.',
    wide: true
  },
  company_name: {
    label: 'Company name',
    description: 'Full registered name of the platform operator.'
  },
  company_address: {
    label: 'Company address',
    description: 'Contact or office address of the operator.'
  },
  service_email: {
    label: 'Service email',
    description: 'Email for user inquiries, complaints and after-sales.'
  },
  contact_phone: {
    label: 'Contact phone',
    description: 'Area codes, extensions and hyphens supported.'
  },
  record_filing_number: {
    label: 'Filing number',
    description: 'Website ICP or app filing number.'
  },
  exchange_image_url: {
    label: 'Community QR code',
    description: 'Upload the community QR code shown in About Us or Help Center.',
    wide: true
  },
  tutorial_url: {
    label: 'Tutorial link',
    description: 'Product manual or beginner tutorial URL.'
  },
  open_source_git_url: {
    label: 'GitHub URL',
    description: 'GitHub repository URL of the platform’s open-source project.'
  },
  open_source_gitee_url: {
    label: 'AtomGit URL',
    description: 'AtomGit repository URL of the platform’s open-source project.'
  },
  work_publish_enabled: {
    label: 'Work published',
    description: 'Controls whether client users may publish works.'
  }
};

const GROUPS = [
  {
    key: 'brand',
    title: 'Site branding',
    description: 'Maintain the platform’s public basic brand information.',
    icon: <GlobalOutlined />,
    fields: ['site_name']
  },
  {
    key: 'legal',
    title: 'Agreements & compliance',
    description: 'Manage agreement, privacy and disclosure links accessible to users.',
    icon: <SafetyCertificateOutlined />,
    fields: [
      'membership_agreement',
      'terms_of_service',
      'privacy_policy',
      'personal_information_collection_list',
      'app_permissions_description',
      'third_party_sdk_and_information_sharing_list'
    ]
  },
  {
    key: 'organization',
    title: 'Operator & contact info',
    description: 'Operator info for About Us, support and compliance pages.',
    icon: <ApartmentOutlined />,
    fields: [
      'company_name',
      'company_address',
      'service_email',
      'contact_phone',
      'record_filing_number',
      'exchange_image_url'
    ]
  },
  {
    key: 'links',
    title: 'Product entry & open ecosystem',
    description: 'Maintain tutorials, open-source repos and content publishing.',
    icon: <LinkOutlined />,
    fields: ['tutorial_url', 'open_source_git_url', 'open_source_gitee_url', 'work_publish_enabled']
  }
];

/** 基础配置专用的分组化表单，保持原 aid_config 保存流程不变。 */
export default function BasicConfigSection({ items, onChange }: Props) {
  const itemMap = new Map(items.map((item) => [item.configName, item]));
  const groupedNames = new Set(GROUPS.flatMap((group) => group.fields));
  const configuredCount = items.filter((item) => String(item.configValue || '').trim()).length;

  const renderField = (item: BasicConfigItem) => {
    const meta = FIELD_META[item.configName] || {
      label: item.configDict || item.configName,
      description: 'Public basic platform configuration.'
    };
    return (
      <div
        key={item.id}
        className={`basic-config__field ${meta.wide ? 'basic-config__field--wide' : ''} ${
          item._modified ? 'is-modified' : ''
        }`}
      >
        <div className="basic-config__field-head">
          <div className="basic-config__field-label">{meta.label}</div>
          {item._modified && <Tag color="processing">Unsaved</Tag>}
        </div>
        <div className="basic-config__field-description">{meta.description}</div>
        <div className="basic-config__field-control">
          <ValueField
            name={item.configName}
            value={item.configValue}
            onChange={(value) => onChange(item.id, value)}
            category="basic"
          />
        </div>
      </div>
    );
  };

  const otherItems = items.filter((item) => !groupedNames.has(item.configName));

  return (
    <div className="basic-config">
      <div className="basic-config__hero">
        <div className="basic-config__hero-icon">
          <GlobalOutlined />
        </div>
        <div className="basic-config__hero-copy">
          <span className="basic-config__eyebrow">PLATFORM FOUNDATION</span>
          <h3>Platform basic info</h3>
          <p>Maintain brand, agreement/compliance and service info; saved values go into the public configuration.</p>
        </div>
        <div className="basic-config__completion">
          <strong>{configuredCount}</strong>
          <span>Configured items</span>
        </div>
      </div>

      {GROUPS.map((group) => {
        const groupItems = group.fields.map((name) => itemMap.get(name)).filter(Boolean) as BasicConfigItem[];
        if (groupItems.length === 0) return null;
        return (
          <section key={group.key} className="basic-config__section">
            <div className="basic-config__section-head">
              <div className="basic-config__section-icon">{group.icon}</div>
              <div>
                <h4>{group.title}</h4>
                <p>{group.description}</p>
              </div>
              <div className="basic-config__section-count">
                <CheckCircleFilled /> {groupItems.length}  items
              </div>
            </div>
            <div className="basic-config__grid">{groupItems.map(renderField)}</div>
          </section>
        );
      })}

      {otherItems.length > 0 && (
        <section className="basic-config__section">
          <div className="basic-config__section-head">
            <div className="basic-config__section-icon">
              <GlobalOutlined />
            </div>
            <div>
              <h4>Other basic settings</h4>
              <p>Uncategorized extension settings are collected here and not lost.</p>
            </div>
          </div>
          <div className="basic-config__grid">{otherItems.map(renderField)}</div>
        </section>
      )}
    </div>
  );
}
