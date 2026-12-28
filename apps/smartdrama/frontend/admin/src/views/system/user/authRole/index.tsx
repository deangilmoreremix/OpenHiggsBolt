import React, { useEffect, useState } from 'react';
import { Button, Card, Descriptions, Space, Table, message } from 'antd';
import { ArrowLeftOutlined, SaveOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import { getAuthRole, updateAuthRole } from '@/api/system/user';

export default function AuthRolePage() {
  const { userId } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [user, setUser] = useState<any>({});
  const [roles, setRoles] = useState<any[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<React.Key[]>([]);

  const load = async () => {
    setLoading(true);
    try {
      const res: any = await getAuthRole(userId);
      setUser(res.user || {});
      const list = res.roles || [];
      setRoles(list);
      setSelectedKeys(list.filter((r: any) => r.flag).map((r: any) => r.roleId));
    } finally { setLoading(false); }
  };

  useEffect(() => { if (userId) load(); }, [userId]);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateAuthRole({ userId, roleIds: selectedKeys.join(',') });
      message.success('Authorized successfully');
      navigate(-1);
    } finally { setSaving(false); }
  };

  return (
    <Card className="page-card" bordered={false} title={
      <Space><Button type="link" icon={<ArrowLeftOutlined />} onClick={() => navigate(-1)}>Back</Button> assign roles</Space>
    }>
      <Descriptions column={2} size="small" style={{ marginBottom: 16 }}>
        <Descriptions.Item label="User name">{user.userName || '-'}</Descriptions.Item>
        <Descriptions.Item label="User nickname">{user.nickName || '-'}</Descriptions.Item>
      </Descriptions>
      <Table
        rowKey="roleId"
        loading={loading}
        dataSource={roles}
        pagination={false}
        size="middle"
        rowSelection={{ selectedRowKeys: selectedKeys, onChange: setSelectedKeys }}
        columns={[
          { title: 'Seq', render: (_: any, __: any, i: number) => i + 1, width: 80 },
          { title: 'Role no.', dataIndex: 'roleId', width: 120 },
          { title: 'Role name', dataIndex: 'roleName', width: 200 },
          { title: 'Permission string', dataIndex: 'roleKey', width: 200 },
          { title: 'Created at', dataIndex: 'createTime', width: 180 }
        ]}
      />
      <div style={{ marginTop: 16, textAlign: 'right' }}>
        <Space>
          <Button onClick={() => navigate(-1)}>Cancel</Button>
          <Button type="primary" icon={<SaveOutlined />} loading={saving} onClick={handleSave}>Save authorization</Button>
        </Space>
      </div>
    </Card>
  );
}
