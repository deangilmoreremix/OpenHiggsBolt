import React, { useEffect, useMemo, useState } from 'react';
import { Form, Select, Switch, Tag } from 'antd';
import type { FormInstance } from 'antd';
import CrudPage, { type CrudConfig, type EmbeddedScope, scopedConfig } from '@/components/CrudPage';
import {
  listAidcomicasset, getAidcomicasset, addAidcomicasset, updateAidcomicasset, delAidcomicasset,
  listStyleCategories
} from '@/api/aid/aidcomicasset';
import { ASSET_TYPE_OPTIONS, getLabelByValue } from '@/utils/enums';

const STYLE_CATEGORY_OPTIONS = [
  { value: 'comic_drama', label: 'Comic drama' },
  { value: 'live_action', label: 'Live-action drama' },
  { value: 'three_d', label: '3D' },
  { value: 'chinese', label: 'Chinese style' },
  { value: 'two_d', label: '2D' },
  { value: 'chibi', label: 'Chibi' },
  { value: 'game', label: 'Game' },
  { value: 'japanese', label: 'Japanese anime' },
  { value: 'western', label: 'Western' },
  { value: 'korean', label: 'Korean' }
];

type SelectOption = { value: string; label: string };

function StyleCategorySelect({ form, options, value, onChange }: {
  form: FormInstance;
  options: SelectOption[];
  value?: string[];
  onChange?: (value: string[]) => void;
}) {
  const selectedType = Form.useWatch('assetType', form);
  useEffect(() => {
    const missing = selectedType === 'style' && (!value || value.length === 0);
    form.setFields([{ name: 'categoryCodes', errors: missing ? ['Style category is required'] : [] }]);
  }, [form, selectedType, value]);
  return (
    <Select
      mode="multiple"
      value={value}
      onChange={onChange}
      options={options}
      placeholder={selectedType === 'style' ? 'Select one or more categories' : 'Only style assets can be configured'}
      disabled={selectedType !== 'style'}
      allowClear
      optionFilterProp="label"
    />
  );
}

function RecommendedSwitch({ form, value, onChange }: {
  form: FormInstance;
  value?: boolean;
  onChange?: (value: boolean) => void;
}) {
  const selectedType = Form.useWatch('assetType', form);
  return (
    <Switch
      checked={Boolean(value)}
      onChange={onChange}
      disabled={selectedType !== 'style'}
      checkedChildren="Recommended"
      unCheckedChildren="Normal"
    />
  );
}

function createConfig(styleCategoryOptions: SelectOption[]): CrudConfig {
  const searchCategoryOptions = [{ value: 'all', label: 'All' }, ...styleCategoryOptions];
  return {
  title: 'Project extracted assets',
  permPrefix: 'aid:aidcomicasset',
  rowKey: 'id',
  viewable: true,
  modalWidth: 720,
  defaultQuery: { assetType: 'style' },
  api: {
    list: listAidcomicasset,
    get: getAidcomicasset,
    add: addAidcomicasset,
    update: updateAidcomicasset,
    remove: delAidcomicasset,
    exportUrl: '/aid/aidcomicasset/export'
  },
  searchFields: [
    { name: 'assetName', label: 'Asset name', type: 'input' },
    { name: 'assetType', label: 'Asset type', type: 'select', options: ASSET_TYPE_OPTIONS, placeholder: 'Styles only by default' },
    { name: 'categoryCode', label: 'Style category', type: 'select', options: searchCategoryOptions },
    {
      name: 'isRecommended',
      label: 'Recommendation status',
      type: 'select',
      options: [{ value: true, label: 'Recommended' }, { value: false, label: 'Normal' }]
    }
  ],
  columns: [
    { title: 'ID', dataIndex: 'id', width: 80 },
    { title: 'Asset type', dataIndex: 'assetType', width: 110, render: (v: string) => <Tag>{getLabelByValue(ASSET_TYPE_OPTIONS, v)}</Tag> },
    { title: 'Name', dataIndex: 'assetName', width: 160, ellipsis: true },
    {
      title: 'Style category',
      dataIndex: 'categories',
      width: 240,
      render: (categories: Array<{ code: string; label: string }> = []) =>
        categories.length ? categories.map((item) => <Tag key={item.code} color="blue">{item.label}</Tag>) : '-'
    },
    {
      title: 'Recommended',
      dataIndex: 'isRecommended',
      width: 80,
      render: (value: boolean) => value ? <Tag color="gold">Recommended</Tag> : <Tag>Normal</Tag>
    },
    { title: 'Sort order', dataIndex: 'sortOrder', width: 90 },
    { title: 'Main image', dataIndex: 'imageUrl', width: 80, render: (v: string) => v ? <img src={v} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} /> : '-' },
    { title: 'Created at', dataIndex: 'createTime', dateFormat: true, width: 160 }
  ],
  formFields: [
    { name: 'assetType', label: 'Asset type', type: 'select', options: ASSET_TYPE_OPTIONS, required: true },
    { name: 'assetName', label: 'Asset name', required: true, maxLength: 100 },
    {
      name: 'categoryCodes',
      label: 'Style category (multi-select)',
      type: 'custom',
      span: 24,
      render: (form) => <StyleCategorySelect form={form} options={styleCategoryOptions} />,
      viewRender: (_value: string[], row: any) =>
        row.categories?.length
          ? row.categories.map((item: { code: string; label: string }) => <Tag key={item.code} color="blue">{item.label}</Tag>)
          : '-'
    },
    {
      name: 'isRecommended',
      label: 'Recommend style',
      type: 'custom',
      initialValue: false,
      render: (form) => <RecommendedSwitch form={form} />,
      viewRender: (value: boolean) => value ? <Tag color="gold">Recommended</Tag> : <Tag>Normal</Tag>
    },
    {
      name: 'sortOrder',
      label: 'Sort order',
      type: 'number',
      initialValue: 1000,
      required: true,
      rules: [{ type: 'integer', min: 0, max: 999999, message: 'Sort order must be an integer from 0 to 999999' }]
    },
    { name: 'personalityDesc', label: 'Personality/trait description', type: 'textarea', span: 24 },
    { name: 'promptText', label: 'Prompt', type: 'textarea', span: 24 },
    { name: 'imageUrl', label: 'Main image', type: 'image', span: 24 },
    { name: 'remark', label: 'Remarks', type: 'textarea', span: 24 }
  ],
  afterFetch: (data) => ({
    ...data,
    categoryCodes: data.categoryCodes || data.categories?.map((item: { code: string }) => item.code) || [],
    isRecommended: Boolean(data.isRecommended),
    sortOrder: data.sortOrder ?? 1000
  }),
  beforeSubmit: (data) => data.assetType === 'style'
    ? data
    : { ...data, categoryCodes: [], isRecommended: false }
  };
}

export default function Page({ scope }: { scope?: EmbeddedScope } = {}) {
  const [styleCategoryOptions, setStyleCategoryOptions] = useState<SelectOption[]>(STYLE_CATEGORY_OPTIONS);

  useEffect(() => {
    listStyleCategories()
      .then((res: any) => {
        const items = res.data ?? res;
        if (Array.isArray(items) && items.length > 0) {
          setStyleCategoryOptions(items.map((item) => ({ value: item.code, label: item.label })));
        }
      })
      .catch(() => {
        // 后端字典暂不可用时保留同源固定代码兜底，页面仍可维护。
      });
  }, []);

  const config = useMemo(() => createConfig(styleCategoryOptions), [styleCategoryOptions]);
  return <CrudPage config={scopedConfig(config, scope)} />;
}
