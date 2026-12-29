import React from 'react';
import { Result, Button } from 'antd';
import { useNavigate } from 'react-router-dom';

export default function UnauthorizedPage() {
  const navigate = useNavigate();
  return (
    <div style={{ padding: 60 }}>
      <Result
        status="403"
        title="401"
        subTitle="Sorry, you do not have permission to access this page."
        extra={
          <Button type="primary" onClick={() => navigate('/login', { replace: true })}>
            Log in again
          </Button>
        }
      />
    </div>
  );
}
