import React from 'react';
import { Result, Button } from 'antd';
import { useNavigate } from 'react-router-dom';
import { useAdminBrandStore } from '@/store/useAdminBrandStore';
import './style.less';

export default function RegisterPage() {
  const navigate = useNavigate();
  const siteName = useAdminBrandStore((s) => s.resolvedSiteName);
  return (
    <div className="register-page">
      <Result
        title={`${siteName} registration is not open yet`}
        subTitle="Contact an administrator to create an account"
        extra={
          <Button type="primary" onClick={() => navigate('/login')}>
            Back to login
          </Button>
        }
      />
    </div>
  );
}
