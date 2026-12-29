import React, { useState } from 'react';
import { Form, Input, Button, Card, message } from 'antd';
import { LockOutlined } from '@ant-design/icons';
import { updateUserPwd } from '@/api/system/user';

export default function ResetPwdPage() {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (values: { oldPassword: string; newPassword: string; confirmPassword: string }) => {
    if (values.newPassword !== values.confirmPassword) {
      message.error('The two new passwords do not match');
      return;
    }
    setLoading(true);
    try {
      await updateUserPwd(values.oldPassword, values.newPassword);
      message.success('Password changed');
      form.resetFields();
    } catch (e: any) {
      // 错误已由 request 拦截器处理
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card bordered={false} title="Change password" style={{ maxWidth: 480 }}>
      <Form form={form} layout="vertical" onFinish={handleSubmit}>
        <Form.Item
          name="oldPassword"
          label="Old password"
          rules={[{ required: true, message: 'Enter old password' }]}
        >
          <Input.Password prefix={<LockOutlined />} placeholder="Enter old password" />
        </Form.Item>
        <Form.Item
          name="newPassword"
          label="New password"
          rules={[
            { required: true, message: 'Enter new password' },
            { min: 5, max: 20, message: 'Password length must be 5–20' },
            { pattern: /(?=.*[a-zA-Z])(?=.*\d)/, message: 'Password must contain letters and digits' }
          ]}
        >
          <Input.Password prefix={<LockOutlined />} placeholder="Enter new password (5–20 chars with letters and digits)" />
        </Form.Item>
        <Form.Item
          name="confirmPassword"
          label="Confirm new password"
          dependencies={['newPassword']}
          rules={[
            { required: true, message: 'Please confirm the new password' },
            ({ getFieldValue }) => ({
              validator(_, value) {
                if (!value || getFieldValue('newPassword') === value) {
                  return Promise.resolve();
                }
                return Promise.reject(new Error('The two passwords do not match'));
              }
            })
          ]}
        >
          <Input.Password prefix={<LockOutlined />} placeholder="Enter the new password again" />
        </Form.Item>
        <Form.Item>
          <Button type="primary" htmlType="submit" loading={loading} block>
            Confirm change
          </Button>
        </Form.Item>
      </Form>
    </Card>
  );
}
