import React, { useEffect, useState } from 'react';
import { Form, Input, Button, Checkbox, message } from 'antd';
import {
  UserOutlined,
  LockOutlined,
  SafetyOutlined,
  ThunderboltOutlined,
  CloudServerOutlined,
  SafetyCertificateOutlined,
  RocketOutlined
} from '@ant-design/icons';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import Cookies from 'js-cookie';

import { useUserStore } from '@/store/useUserStore';
import { usePermissionStore } from '@/store/usePermissionStore';
import { useAdminBrandStore } from '@/store/useAdminBrandStore';
import { getCodeImg } from '@/api/login';
import './index.less';

interface LoginForm {
  username: string;
  password: string;
  code?: string;
  rememberMe?: boolean;
}

const FEATURES = [
  {
    icon: <RocketOutlined />,
    title: 'Efficient collaboration',
    desc: 'Manage AI providers, models, materials and tasks in one place'
  },
  {
    icon: <ThunderboltOutlined />,
    title: 'Fast experience',
    desc: 'Smooth motion and responsive layout to boost productivity'
  },
  {
    icon: <SafetyCertificateOutlined />,
    title: 'Secure and trusted',
    desc: 'Permission isolation and key encryption protect your data'
  },
  {
    icon: <CloudServerOutlined />,
    title: 'Stable and reliable',
    desc: 'Multi-environment deployment with monitoring, alerts and log audit'
  }
];

export default function LoginPage() {
  const [form] = Form.useForm<LoginForm>();
  const [loading, setLoading] = useState(false);
  const [captchaEnabled, setCaptchaEnabled] = useState(true);
  const [codeUrl, setCodeUrl] = useState('');
  const [uuid, setUuid] = useState('');
  const [params] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const { login } = useUserStore();
  const generateRoutes = usePermissionStore((s) => s.generateRoutes);
  const fetchInfo = useUserStore((s) => s.fetchInfo);
  const loginLogo = useAdminBrandStore((s) => s.resolvedLoginLogo);
  const siteName = useAdminBrandStore((s) => s.resolvedSiteName);

  const fetchCaptcha = async () => {
    try {
      const res: any = await getCodeImg();
      const enabled = res.captchaEnabled === undefined ? true : res.captchaEnabled;
      setCaptchaEnabled(enabled);
      if (enabled) {
        setCodeUrl('data:image/gif;base64,' + res.img);
        setUuid(res.uuid);
      }
    } catch {
      setCaptchaEnabled(false);
    }
  };

  useEffect(() => {
    fetchCaptcha();
    const username = Cookies.get('username');
    const rememberMe = Cookies.get('rememberMe');
    form.setFieldsValue({
      username: username || '',
      password: '',
      rememberMe: rememberMe === 'true'
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = async (values: LoginForm) => {
    setLoading(true);
    try {
      if (values.rememberMe) {
        Cookies.set('username', values.username, { expires: 30, secure: true, sameSite: 'lax' });
        Cookies.set('rememberMe', 'true', { expires: 30, secure: true, sameSite: 'lax' });
      } else {
        Cookies.remove('username');
        Cookies.remove('rememberMe');
      }
      await login({
        username: values.username,
        password: values.password,
        code: values.code,
        uuid,
        // 后台随机登录入口：登录页渲染在 /<访问码> 地址，取首段作为访问码随登录请求发送
        entryCode: (() => {
          const seg = location.pathname.replace(/^\/+/, '').split('/')[0];
          return seg && seg !== 'login' ? seg : undefined;
        })()
      });
      await fetchInfo();
      await generateRoutes();
      message.success('Logged in');
      const redirect = params.get('redirect') || '/';
      navigate(redirect, { replace: true });
    } catch {
      // 失败提示已由 axios 响应拦截器统一弹出，这里不再重复 message.error，
      // 否则同一个错误（如「登录入口校验失败」「密码错误」）会报错两次。
      if (captchaEnabled) fetchCaptcha();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* 左侧展示区 */}
      <motion.div
        className="login-page__showcase"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.6 }}
      >
        <div className="login-page__showcase-bg" aria-hidden>
          <span className="login-page__orb login-page__orb--1" />
          <span className="login-page__orb login-page__orb--2" />
          <span className="login-page__orb login-page__orb--3" />
          <div className="login-page__grid" />
        </div>

        <div className="login-page__brand">
          <img src={loginLogo} alt="logo" />
          <div className="login-page__brand-text">
            <span className="login-page__brand-title">{siteName}</span>
            <span className="login-page__brand-sub">AI content creation platform</span>
          </div>
        </div>

        <motion.div
          className="login-page__hero"
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
        >
          <h1>
            Make AI creation<br />
            <span>more efficient and controllable</span>
          </h1>
          <p>An integrated management platform for providers, models, materials, tasks and users</p>
        </motion.div>

        <div className="login-page__features">
          {FEATURES.map((f, i) => (
            <motion.div
              key={f.title}
              className="login-page__feature"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.2 + i * 0.08 }}
            >
              <span className="login-page__feature-icon">{f.icon}</span>
              <div>
                <div className="login-page__feature-title">{f.title}</div>
                <div className="login-page__feature-desc">{f.desc}</div>
              </div>
            </motion.div>
          ))}
        </div>

        <div className="login-page__showcase-footer">
          Copyright © 2018 - 2026 {siteName}. All Rights Reserved.
        </div>
      </motion.div>

      {/* 右侧登录区 */}
      <div className="login-page__form-wrap">
        <motion.div
          className="login-page__panel"
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.45, ease: [0.22, 0.61, 0.36, 1] }}
        >
          <div className="login-page__panel-header">
            <h2>Welcome back</h2>
            <p>Log in to  {siteName} Admin System</p>
          </div>

          <Form
            form={form}
            layout="vertical"
            onFinish={handleSubmit}
            size="large"
            requiredMark={false}
            className="login-page__form"
          >
            <Form.Item
              name="username"
              label="Account"
              rules={[{ required: true, message: 'Enter your account' }]}
            >
              <Input
                prefix={<UserOutlined />}
                placeholder="Enter account"
                autoComplete="username"
              />
            </Form.Item>
            <Form.Item
              name="password"
              label="Password"
              rules={[{ required: true, message: 'Enter your password' }]}
            >
              <Input.Password
                prefix={<LockOutlined />}
                placeholder="Enter password"
                autoComplete="current-password"
              />
            </Form.Item>
            {captchaEnabled && (
              <Form.Item
                name="code"
                label="Verification code"
                rules={[{ required: true, message: 'Enter the verification code' }]}
              >
                <div className="login-page__captcha">
                  <Input
                    prefix={<SafetyOutlined />}
                    placeholder="Enter the verification code"
                    maxLength={5}
                  />
                  <img
                    src={codeUrl}
                    alt="Verification code"
                    className="login-page__captcha-img"
                    onClick={fetchCaptcha}
                  />
                </div>
              </Form.Item>
            )}

            <div className="login-page__row">
              <Form.Item name="rememberMe" valuePropName="checked" noStyle>
                <Checkbox>Remember account</Checkbox>
              </Form.Item>
              <a className="login-page__forgot" onClick={(e) => e.preventDefault()}>
                Forgot password?
              </a>
            </div>

            <Form.Item style={{ marginBottom: 0, marginTop: 18 }}>
              <Button
                type="primary"
                htmlType="submit"
                block
                loading={loading}
                className="login-page__submit"
              >
                {loading ? 'Logging in...' : 'Log in'}
              </Button>
            </Form.Item>
          </Form>

          <div className="login-page__tip">
            By logging in you agree to our  <a onClick={(e) => e.preventDefault()}>Terms of Service</a>  and {' '}
            <a onClick={(e) => e.preventDefault()}>Privacy policy</a>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
