import React, { useState } from 'react';
import { Button, Input, Upload, message } from 'antd';
import { EyeInvisibleOutlined, EyeOutlined, UploadOutlined } from '@ant-design/icons';
import { parseWxpayCert } from '@/api/aidconfig/aidconfig';

interface Props {
  /** Config item name: privateKey | serialNo | publicKey */
  name: string;
  value: string;
  onChange: (v: string) => void;
}

const FIELD_META: Record<string, {
  fileName: string;
  keyword: string;
  uploadText: string;
  successText: string;
  placeholder: string;
  helpText: React.ReactNode;
}> = {
  privateKey: {
    fileName: 'apiclient_key.pem',
    keyword: 'PRIVATE KEY',
    uploadText: 'Upload apiclient_key.pem',
    successText: 'Merchant private key content read; save the configuration',
    placeholder: 'Upload apiclient_key.pem, or paste the -----BEGIN PRIVATE KEY----- content',
    helpText: <>The merchant private key comes from  <code>apiclient_key.pem</code>, used to sign merchant requests.</>
  },
  publicKey: {
    fileName: 'pub_key.pem',
    keyword: 'PUBLIC KEY',
    uploadText: 'Upload pub_key.pem',
    successText: 'WeChat Pay public key content read; save the configuration',
    placeholder: 'Upload pub_key.pem, or paste the -----BEGIN PUBLIC KEY----- content',
    helpText: <>The WeChat Pay public key comes from the merchant platform API security page download  <code>pub_key.pem</code>, used to verify WeChat responses and callbacks.</>
  }
};

/**
 * WeChat Pay V3 certificate and public key field editor.
 */
export default function WxpayCertField({ name, value, onChange }: Props) {
  const [parsing, setParsing] = useState(false);
  const [showKey, setShowKey] = useState(false);

  if (name === 'privateKey' || name === 'publicKey') {
    const meta = FIELD_META[name];
    const beforePemUpload = (file: File) => {
      const reader = new FileReader();
      reader.onload = () => {
        const text = String(reader.result || '').trim();
        if (!text.includes('BEGIN') || !text.toUpperCase().includes(meta.keyword)) {
          message.error(`This file is not a valid PEM file. Please upload ${meta.fileName}`);
          return;
        }
        onChange(text);
        message.success(meta.successText);
      };
      reader.onerror = () => message.error('Failed to read file');
      reader.readAsText(file);
      return false;
    };

    return (
      <div style={{ width: '100%' }}>
        <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
          <Upload beforeUpload={beforePemUpload} maxCount={1} showUploadList={false} accept=".pem,.txt">
            <Button size="small" icon={<UploadOutlined />}>{meta.uploadText}</Button>
          </Upload>
          <Button
            size="small"
            type="text"
            icon={showKey ? <EyeInvisibleOutlined /> : <EyeOutlined />}
            onClick={() => setShowKey((s) => !s)}
          >
            {showKey ? 'Hide' : 'View'}
          </Button>
        </div>
        <Input.TextArea
          value={showKey ? value : maskPem(value)}
          onChange={(e) => onChange(e.target.value)}
          onFocus={() => setShowKey(true)}
          rows={4}
          placeholder={meta.placeholder}
          style={{ fontFamily: 'Menlo, Monaco, Consolas, monospace', fontSize: 12 }}
        />
        <div style={{ marginTop: 4, color: '#94a3b8', fontSize: 12 }}>{meta.helpText}</div>
      </div>
    );
  }

  const beforeCertUpload = async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    setParsing(true);
    try {
      const res: any = await parseWxpayCert(fd);
      const data = res?.data ?? res;
      if (data?.serialNo) {
        onChange(data.serialNo);
        message.success(
          'Certificate serial number parsed' + (data.notAfter ? ` (certificate valid until ${data.notAfter})` : '') + '; save the configuration'
        );
      } else {
        message.error(res?.msg || 'No certificate serial number parsed');
      }
    } catch (e: any) {
      message.error(e?.message || 'Certificate parse failed');
    } finally {
      setParsing(false);
    }
    return false;
  };

  return (
    <div style={{ width: '100%' }}>
      <div style={{ display: 'flex', gap: 8, marginBottom: 6 }}>
        <Upload beforeUpload={beforeCertUpload} maxCount={1} showUploadList={false} accept=".pem,.crt,.cer">
          <Button size="small" icon={<UploadOutlined />} loading={parsing}>
            Upload apiclient_cert.pem to parse the serial number
          </Button>
        </Upload>
      </div>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Upload apiclient_cert.pem to parse automatically, or enter the certificate serial number"
        allowClear
      />
      <div style={{ marginTop: 4, color: '#94a3b8', fontSize: 12 }}>
        The serial number is taken from the merchant API certificate  <code>apiclient_cert.pem</code>; it is not the WeChat Pay public key ID.
      </div>
    </div>
  );
}

function maskPem(v: string): string {
  if (!v) return '';
  const s = String(v);
  if (s.length <= 40) return '********';
  return s.slice(0, 32) + '\n*** Hidden; click to view or focus to edit ***\n' + s.slice(-28);
}
