import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Collapse,
  Descriptions,
  Form,
  Input,
  InputNumber,
  Modal,
  Progress,
  Radio,
  Row,
  Select,
  Space,
  Spin,
  Switch,
  Tabs,
  Tag,
  Typography,
  Upload,
  message
} from 'antd';
import {
  CheckCircleOutlined,
  CloseOutlined,
  CloudDownloadOutlined,
  CloudServerOutlined,
  CodeOutlined,
  ControlOutlined,
  DatabaseOutlined,
  DownOutlined,
  DownloadOutlined,
  ExclamationCircleOutlined,
  FileTextOutlined,
  HistoryOutlined,
  InboxOutlined,
  ReloadOutlined,
  RocketOutlined,
  SafetyCertificateOutlined,
  SaveOutlined,
  SettingOutlined,
  SyncOutlined,
  StopOutlined,
  UpOutlined,
  UploadOutlined
} from '@ant-design/icons';

import {
  applyDeploymentConfig,
  cancelUpgrade,
  DeploymentConfig,
  DeploymentCheck,
  DeploymentConfigSaveParams,
  getDeploymentConfig,
  getOfficialAssetsStatus,
  getUpdaterLogs,
  getUpgradeSource,
  getVersionBackups,
  rollbackDeploymentConfig,
  rollbackSystem,
  saveVersionBackupSettings,
  saveUpgradeSource,
  startUpdaterUpgrade,
  startUpgrade,
  installOfficialAssets,
  installHttpsCertificate,
  testDeploymentConfig,
  validateDeploymentConfig,
  UpdaterLog,
  OfficialAssetsStatus,
  UpgradeSourceSetting,
  VersionBackupSettings
} from '@/api/aidconfig/upgrade';
import { useUpgradeStore } from '@/store/useUpgradeStore';
import PageHeader from '@/components/PageHeader';
import StatCard from '@/components/StatCard';
import './style.less';
import NginxPanel from './NginxPanel';

/** SmartDrama: hides release and tutorial pages published by the upstream project. */
const ownLink = (url?: string) => (url && !/gzxx|aidstudio/i.test(url) ? url : undefined);

const { Paragraph, Text } = Typography;

const formatBytes = (value?: number): string => {
  const bytes = Number(value || 0);
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MiB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GiB`;
};

const UPDATER_TAG: Record<string, { color: string; text: string }> = {
  AVAILABLE: { color: 'green', text: 'Running normally' },
  NOT_INSTALLED: { color: 'red', text: 'Not installed' },
  STOPPED: { color: 'orange', text: 'Stopped' },
  INCOMPATIBLE: { color: 'volcano', text: 'Version incompatible' },
  UNKNOWN: { color: 'default', text: 'Abnormal status' }
};

const TASK_ACTION_TEXT: Record<string, string> = {
  UPGRADE: 'System upgrade',
  UPDATER_UPGRADE: 'Upgrader upgrade',
  ROLLBACK: 'Version rollback',
  CONFIG_VALIDATE: 'Config validation',
  CONFIG_TEST: 'Config diagnostics',
  CONFIG_APPLY: 'Config apply',
  CONFIG_ROLLBACK: 'Config restore',
  CERT_INSTALL: 'Certificate install'
};

const VERSION_TASK_ACTIONS = new Set(['UPGRADE', 'UPDATER_UPGRADE', 'ROLLBACK']);
const CONFIG_RELOAD_ACTIONS = new Set(['CERT_INSTALL', 'CONFIG_APPLY', 'CONFIG_ROLLBACK', 'NGINX_APPLY', 'NGINX_ROLLBACK']);
const HOSTNAME_PATTERN = /^(?=.{1,253}$)(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
const portRules = (required: boolean) => [
  { required, message: 'Enter a port' },
  {
    validator: (_: unknown, value?: string) => {
      if (value === undefined || value === null || String(value).trim() === '') return Promise.resolve();
      const port = Number(value);
      return Number.isInteger(port) && port >= 1 && port <= 65535
        ? Promise.resolve()
        : Promise.reject(new Error('Port range must be 1-65535'));
    }
  }
];

const deploymentToForm = (config: DeploymentConfig): DeploymentConfigSaveParams => {
  const value = config.values || {};
  return {
    configPath: config.configPath,
    httpPort: value.HTTP_PORT,
    adminPort: value.ADMIN_PORT,
    backendPort: value.BACKEND_PORT,
    dataRoot: value.DATA_ROOT || config.allowedConfigRoot.replace(/[\\/]config[\\/]?$/, ''),
    mysqlPort: value.MYSQL_PORT,
    dbHost: value.DB_HOST,
    dbPort: value.DB_PORT,
    dbName: value.DB_NAME,
    dbUsername: value.DB_USERNAME,
    redisHost: value.REDIS_HOST,
    redisPort: value.REDIS_PORT,
    redisUsername: value.REDIS_USERNAME,
    redisDatabase: value.REDIS_DATABASE,
    redisPassword: undefined,
    clearRedisPassword: false,
    javaOpts: value.JAVA_OPTS,
    dependencyInstallMode: value.DEPENDENCY_INSTALL_MODE || 'auto',
    dependencyRegion: value.DEPENDENCY_REGION || 'auto',
    dockerMirrors: config.mode === 'docker' ? value.DOCKER_MIRRORS || 'docker.m.daocloud.io,dockerproxy.net' : undefined,
    composeProfiles: value.COMPOSE_PROFILES,
    rocketmqEnabled: value.ROCKETMQ_ENABLED,
    rocketmqNameserver: value.ROCKETMQ_NAMESERVER,
    rocketmqFlushDiskType: value.ROCKETMQ_FLUSH_DISK_TYPE || 'ASYNC_FLUSH',
    rocketmqAccessKey: undefined,
    rocketmqSecretKey: undefined,
    clearRocketmqCredentials: false,
    httpsEnabled: value.HTTPS_ENABLED || 'false',
    httpsPort: value.HTTPS_PORT,
    httpsPublicDomain: value.HTTPS_PUBLIC_DOMAIN,
    httpsAdminDomain: value.HTTPS_ADMIN_DOMAIN,
    httpsCertPath: value.HTTPS_CERT_PATH,
    httpsKeyPath: value.HTTPS_KEY_PATH,
    mysqlBufferPool: value.MYSQL_BUFFER_POOL,
    mysqlMaxConnections: value.MYSQL_MAX_CONNECTIONS,
    redisMaxmemory: value.REDIS_MAXMEMORY,
    redisMaxmemoryPolicy: value.REDIS_MAXMEMORY_POLICY,
    webNodeOptions: value.WEB_NODE_OPTIONS,
    mqNamesrvJavaOpts: value.MQ_NAMESRV_JAVA_OPTS,
    mqBrokerJavaOpts: value.MQ_BROKER_JAVA_OPTS
  };
};

const TASK_STATE_META: Record<string, { alert: 'info' | 'success' | 'error'; text: string }> = {
  RUNNING: { alert: 'info', text: 'Running' },
  SUCCESS: { alert: 'success', text: 'Succeeded' },
  FAILED: { alert: 'error', text: 'Failed' },
  CANCELLED: { alert: 'info', text: 'Cancelled' }
};

const taskKey = (task?: { taskId?: string; action?: string; state?: string; finishedAt?: string }) =>
  [task?.taskId, task?.action, task?.state, task?.finishedAt].filter(Boolean).join('|');

const renderInlineReleaseText = (text: string, keyPrefix: string): React.ReactNode[] => {
  const parts = text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).filter(Boolean);
  return parts.map((part, index) => {
    const key = `${keyPrefix}-${index}`;
    if (part.startsWith('`') && part.endsWith('`')) {
      return (
        <Text code key={key}>
          {part.slice(1, -1)}
        </Text>
      );
    }
    if (part.startsWith('**') && part.endsWith('**')) {
      return (
        <Text strong key={key}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
};

const renderReleaseNotes = (markdown: string): React.ReactNode[] => {
  const lines = markdown.replace(/\r\n?/g, '\n').split('\n');
  const nodes: React.ReactNode[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index].trim();
    if (!line) {
      index += 1;
      continue;
    }

    const heading = line.match(/^(#{1,3})\s+(.+)$/);
    if (heading) {
      const level = heading[1].length;
      const HeadingTag = `h${Math.min(level + 2, 6)}` as keyof React.JSX.IntrinsicElements;
      nodes.push(
        <HeadingTag
          className={`upgrade-page__release-heading upgrade-page__release-heading--${level}`}
          key={`heading-${index}`}
        >
          {renderInlineReleaseText(heading[2], `heading-${index}`)}
        </HeadingTag>
      );
      index += 1;
      continue;
    }

    if (/^[-*]\s+/.test(line)) {
      const items: React.ReactNode[] = [];
      while (index < lines.length) {
        const item = lines[index].trim().match(/^[-*]\s+(.+)$/);
        if (!item) break;
        items.push(<li key={`item-${index}`}>{renderInlineReleaseText(item[1], `item-${index}`)}</li>);
        index += 1;
      }
      nodes.push(
        <ul className="upgrade-page__release-list" key={`list-${index}`}>
          {items}
        </ul>
      );
      continue;
    }

    const paragraphLines: string[] = [];
    while (index < lines.length) {
      const paragraphLine = lines[index].trim();
      if (!paragraphLine || /^(#{1,3})\s+/.test(paragraphLine) || /^[-*]\s+/.test(paragraphLine)) break;
      paragraphLines.push(paragraphLine.replace(/^>\s?/, ''));
      index += 1;
    }
    nodes.push(
      <Paragraph className="upgrade-page__release-paragraph" key={`paragraph-${index}`}>
        {renderInlineReleaseText(paragraphLines.join(' '), `paragraph-${index}`)}
      </Paragraph>
    );
  }

  return nodes;
};

export default function UpgradeConfigPage() {
  const status = useUpgradeStore((state) => state.status);
  const loading = useUpgradeStore((state) => state.loading);
  const checking = useUpgradeStore((state) => state.checking);
  const loadStatusShared = useUpgradeStore((state) => state.loadStatus);

  const [installOpen, setInstallOpen] = useState(false);
  const [updaterLogs, setUpdaterLogs] = useState<UpdaterLog | null>(null);
  const [logsLoading, setLogsLoading] = useState(false);
  const [sourceLoading, setSourceLoading] = useState(true);
  const [sourceLoadError, setSourceLoadError] = useState(false);
  const [sourceSaving, setSourceSaving] = useState(false);
  const [sourceDirty, setSourceDirty] = useState(false);
  const [deploymentConfig, setDeploymentConfig] = useState<DeploymentConfig | null>(null);
  const [deploymentLoading, setDeploymentLoading] = useState(true);
  const [deploymentSaving, setDeploymentSaving] = useState(false);
  const [deploymentDirty, setDeploymentDirty] = useState(false);
  const [deploymentTestTarget, setDeploymentTestTarget] = useState<string>();
  const [deploymentCheckResults, setDeploymentCheckResults] = useState<Record<string, DeploymentCheck>>({});
  const [certificateFile, setCertificateFile] = useState<File | null>(null);
  const [privateKeyFile, setPrivateKeyFile] = useState<File | null>(null);
  const [certificateUploading, setCertificateUploading] = useState(false);
  const [certificateUploadProgress, setCertificateUploadProgress] = useState(0);
  const [assetsStatus, setAssetsStatus] = useState<OfficialAssetsStatus | null>(null);
  const [assetsLoading, setAssetsLoading] = useState(true);
  const [assetsInstalling, setAssetsInstalling] = useState(false);
  const [assetsUploadProgress, setAssetsUploadProgress] = useState(0);
  const [assetsFile, setAssetsFile] = useState<File | null>(null);
  const [rollbackVersion, setRollbackVersion] = useState<string>();
  const [versionBackups, setVersionBackups] = useState<Partial<VersionBackupSettings>>({});
  const [backupDir, setBackupDir] = useState('');
  const [backupKeep, setBackupKeep] = useState(1);
  const [backupSaving, setBackupSaving] = useState(false);
  const backupEdited = useRef(false);
  const [rollbackConfirmOpen, setRollbackConfirmOpen] = useState(false);
  const [rollbackConfirmText, setRollbackConfirmText] = useState('');
  const [rollbackSubmitting, setRollbackSubmitting] = useState(false);
  const [taskPolling, setTaskPolling] = useState(false);
  const [cancelSubmitting, setCancelSubmitting] = useState(false);
  const [cancelRequestedTaskId, setCancelRequestedTaskId] = useState<string>();
  const [pendingTaskAction, setPendingTaskAction] = useState<string>();
  const [dismissedTaskId, setDismissedTaskId] = useState<string>();
  const [releaseNotesExpanded, setReleaseNotesExpanded] = useState(false);
  const pollingBaseline = useRef('');
  const pollingTaskSeen = useRef(false);
  const terminalRef = useRef<HTMLPreElement>(null);
  const releaseNotesCardRef = useRef<HTMLDivElement>(null);
  const [sourceForm] = Form.useForm<UpgradeSourceSetting>();
  const [deploymentForm] = Form.useForm<DeploymentConfigSaveParams>();
  const composeProfiles = Form.useWatch('composeProfiles', deploymentForm) || '';
  const manualHttpsEnabled = Form.useWatch('httpsEnabled', deploymentForm) === 'true';
  const databaseHost = (Form.useWatch('dbHost', deploymentForm) || '').trim().toLowerCase();
  const rocketmqEnabled = Form.useWatch('rocketmqEnabled', deploymentForm) === 'true';
  const rocketmqNameserver = Form.useWatch('rocketmqNameserver', deploymentForm) || '';
  const usesInternalMysql =
    deploymentConfig?.mode === 'docker' && composeProfiles.split(',').some((item) => item.trim() === 'mysql');
  const usesInternalRocketmq =
    deploymentConfig?.mode === 'docker' && composeProfiles.split(',').some((item) => item.trim() === 'mq');
  const usesInternalRedis =
    deploymentConfig?.mode === 'docker' && composeProfiles.split(',').some((item) => item.trim() === 'redis');
  const usesLocalManualMysql =
    deploymentConfig?.mode === 'systemd' && ['127.0.0.1', 'localhost', '::1'].includes(databaseHost);
  const httpsEnabled =
    deploymentConfig?.mode === 'docker'
      ? composeProfiles.split(',').some((item) => item.trim() === 'https')
      : manualHttpsEnabled;

  const updater = status?.updater;
  const configProtocolReady = updater?.ready === true && (updater.protocolVersion || 0) >= 3;
  const configProtocolIncompatible = updater?.status === 'INCOMPATIBLE' || Boolean(updater && (updater.protocolVersion || 0) < 3);
  const updaterTag = UPDATER_TAG[updater?.status || 'UNKNOWN'] || UPDATER_TAG.UNKNOWN;
  const releaseRollbackCount = status?.rollbackReleases?.length || 0;
  const rollbackCount = releaseRollbackCount + (versionBackups.backups?.length || 0);
  const lastTask = updater?.lastTask;
  useEffect(() => {
    if (taskPolling || lastTask?.state === 'RUNNING') return;
    let current = true;
    getVersionBackups().then(({ data }) => {
      if (!current) return;
      setVersionBackups(data || {});
      if (!backupEdited.current) {
        setBackupDir(data?.directory || '');
        setBackupKeep(data?.keep || 1);
      }
    }).catch(() => undefined);
    return () => { current = false; };
  }, [lastTask?.state, lastTask?.taskId, taskPolling]);
  const lastTaskMeta = lastTask?.state ? TASK_STATE_META[lastTask.state] : undefined;
  const taskRunning = lastTask?.state === 'RUNNING';
  const canCancelVersionTask = Boolean(
    taskRunning && lastTask?.cancellable && lastTask?.action && VERSION_TASK_ACTIONS.has(lastTask.action)
  );
  const cancelRequestPending = Boolean(
    cancelSubmitting || lastTask?.cancelRequested || (lastTask?.taskId && cancelRequestedTaskId === lastTask.taskId)
  );
  const taskBusy = taskRunning || taskPolling;
  const progressAction = pendingTaskAction || lastTask?.action;
  const isVersionTask = Boolean(progressAction && VERSION_TASK_ACTIONS.has(progressAction));
  const awaitingVersionTask = Boolean(pendingTaskAction && taskPolling && !taskRunning && !pollingTaskSeen.current);
  const progressTaskId = awaitingVersionTask
    ? `${pendingTaskAction}-pending`
    : lastTask?.taskId || pendingTaskAction || 'pending';
  // 历史完成任务不在每次进入页面时占据首屏；本次会话发起或仍在运行的版本任务才展示终端。
  const showProgressTerminal =
    isVersionTask && (taskRunning || Boolean(pendingTaskAction)) && dismissedTaskId !== progressTaskId;
  const selectedLocalBackup = versionBackups.backups?.find((item) => item.id === rollbackVersion);
  const selectedRollback = selectedLocalBackup
    ? { version: selectedLocalBackup.version, databaseCompatible: false, databaseRollback: undefined }
    : status?.rollbackReleases?.find((item) => item.version === rollbackVersion);
  const mqActive = rocketmqEnabled && (
    deploymentConfig?.mode === 'docker'
      ? usesInternalRocketmq || Boolean(rocketmqNameserver.trim())
      : Boolean(rocketmqNameserver.trim())
  );
  const deploymentChecks = deploymentCheckResults;

  const loadStatus = useCallback(
    async (force: boolean) => {
      const next = await loadStatusShared(force);
      if (force) {
        if (next?.checkError) {
          message.warning('Check complete; update source currently unavailable');
        } else {
          message.success('Check complete');
        }
      }
      return next;
    },
    [loadStatusShared]
  );

  const loadSource = useCallback(async () => {
    setSourceLoading(true);
    setSourceLoadError(false);
    try {
      const res = await getUpgradeSource();
      sourceForm.setFieldsValue({
        releaseChannel: 'stable',
        manifestUrl: '',
        ...(res.data || {})
      });
      setSourceDirty(false);
    } catch {
      setSourceLoadError(true);
    } finally {
      setSourceLoading(false);
    }
  }, [sourceForm]);

  const loadDeployment = useCallback(async () => {
    setDeploymentLoading(true);
    try {
      const res = await getDeploymentConfig();
      const next = res.data || null;
      setDeploymentConfig(next);
      if (next) deploymentForm.setFieldsValue(deploymentToForm(next));
      setDeploymentDirty(false);
    } catch {
      setDeploymentConfig(null);
    } finally {
      setDeploymentLoading(false);
    }
  }, [deploymentForm]);

  const loadUpdaterLogs = useCallback(async (silent = false) => {
    if (!silent) setLogsLoading(true);
    try {
      const res = await getUpdaterLogs();
      setUpdaterLogs(res.data || null);
    } catch {
      if (!silent) setUpdaterLogs(null);
    } finally {
      if (!silent) setLogsLoading(false);
    }
  }, []);

  const loadAssetsStatus = useCallback(async () => {
    setAssetsLoading(true);
    try {
      const res = await getOfficialAssetsStatus();
      setAssetsStatus(res.data || null);
    } catch {
      setAssetsStatus(null);
    } finally {
      setAssetsLoading(false);
    }
  }, []);

  useEffect(() => {
    // The shared store may still contain the snapshot from before navigation.
    // Always read the updater's current task on entry so an in-flight upgrade
    // restores its terminal, progress and log polling after returning here.
    loadStatus(false).catch(() => undefined);
    loadSource();
    loadDeployment();
    loadAssetsStatus();
  }, [loadAssetsStatus, loadDeployment, loadSource, loadStatus]);

  useEffect(() => {
    if (installOpen) {
      loadUpdaterLogs(false);
    }
  }, [installOpen, loadUpdaterLogs]);

  useEffect(() => {
    if (!taskRunning || !lastTask?.action) return;
    setPendingTaskAction(lastTask.action);
    setDismissedTaskId(undefined);
    pollingBaseline.current = taskKey(lastTask);
    pollingTaskSeen.current = true;
    setTaskPolling(true);
  }, [lastTask?.action, lastTask?.taskId, taskRunning]);

  useEffect(() => {
    if (!showProgressTerminal) return;
    loadUpdaterLogs(true);
    if (!taskBusy) return;
    const timer = window.setInterval(() => loadUpdaterLogs(true), 1200);
    return () => window.clearInterval(timer);
  }, [loadUpdaterLogs, showProgressTerminal, taskBusy]);

  useEffect(() => {
    if (!showProgressTerminal) return;
    const terminal = terminalRef.current;
    if (terminal) terminal.scrollTop = terminal.scrollHeight;
  }, [showProgressTerminal, updaterLogs?.lines]);

  useEffect(() => {
    setReleaseNotesExpanded(false);
  }, [status?.latestVersion]);

  useEffect(() => {
    if (!taskPolling) return;

    let attempts = 0;
    let requesting = false;
    const poll = async () => {
      if (requesting) return;
      requesting = true;
      attempts += 1;
      try {
        const next = await loadStatusShared(false);
        const nextTask = next?.updater?.lastTask;
        const changed = !!nextTask && taskKey(nextTask) !== pollingBaseline.current;
        if (changed) {
          pollingTaskSeen.current = true;
        }
        if (pollingTaskSeen.current && nextTask?.state !== 'RUNNING') {
          setTaskPolling(false);
          loadUpdaterLogs(true).catch(() => undefined);
          const completedAction = nextTask?.action || pendingTaskAction;
          if (completedAction && (CONFIG_RELOAD_ACTIONS.has(completedAction) || VERSION_TASK_ACTIONS.has(completedAction))) {
            loadDeployment().catch(() => undefined);
          }
        } else if (attempts >= 2880) {
          setTaskPolling(false);
        }
      } catch {
        if (attempts >= 2880) setTaskPolling(false);
      } finally {
        requesting = false;
      }
    };

    const firstTimer = window.setTimeout(poll, 800);
    const timer = window.setInterval(poll, 2500);
    return () => {
      window.clearTimeout(firstTimer);
      window.clearInterval(timer);
    };
  }, [loadDeployment, loadStatusShared, loadUpdaterLogs, pendingTaskAction, taskPolling]);

  useEffect(() => {
    if (!taskPolling && lastTask?.action === 'CONFIG_TEST' && lastTask.state !== 'RUNNING') {
      if (lastTask.checks) {
        setDeploymentCheckResults((current) => ({ ...current, ...lastTask.checks }));
      }
      setDeploymentTestTarget(undefined);
    }
    if (!taskPolling && lastTask?.action === 'CERT_INSTALL' && lastTask.state !== 'RUNNING') {
      setCertificateUploading(false);
      setCertificateUploadProgress(lastTask.state === 'SUCCESS' ? 100 : 0);
      if (lastTask.state === 'SUCCESS') {
        setCertificateFile(null);
        setPrivateKeyFile(null);
      }
    }
  }, [lastTask?.action, lastTask?.state, taskPolling]);

  const beginTaskPolling = useCallback((action: string, baseline?: string) => {
    pollingBaseline.current = baseline ?? taskKey(useUpgradeStore.getState().status?.updater?.lastTask);
    pollingTaskSeen.current = false;
    setPendingTaskAction(action);
    setDismissedTaskId(undefined);
    setTaskPolling(true);
  }, []);

  const validateHttpsActionFields = (values: DeploymentConfigSaveParams, requirePort: boolean): boolean => {
    const publicDomain = values.httpsPublicDomain?.trim() || '';
    const adminDomain = values.httpsAdminDomain?.trim() || '';
    const domainError = !publicDomain || !adminDomain
      ? 'Enter the HTTPS domains of the user and admin sites first'
      : !HOSTNAME_PATTERN.test(publicDomain) || !HOSTNAME_PATTERN.test(adminDomain)
        ? 'Invalid HTTPS domain format'
        : publicDomain.toLowerCase() === adminDomain.toLowerCase()
          ? 'User and admin domains cannot be the same'
          : '';
    const port = Number(values.httpsPort);
    const portError = requirePort && (!Number.isInteger(port) || port < 1 || port > 65535)
      ? 'HTTPS port range must be 1-65535'
      : '';
    deploymentForm.setFields([
      { name: 'httpsPublicDomain', errors: domainError ? [domainError] : [] },
      { name: 'httpsAdminDomain', errors: domainError ? [domainError] : [] },
      { name: 'httpsPort', errors: portError ? [portError] : [] }
    ]);
    if (domainError || portError) {
      message.warning(domainError || portError);
      return false;
    }
    return true;
  };

  const handleSaveSource = async () => {
    if (sourceLoadError || sourceLoading) return;
    const values = await sourceForm.validateFields();
    setSourceSaving(true);
    try {
      await saveUpgradeSource({
        releaseChannel: values.releaseChannel,
        manifestUrl: values.manifestUrl?.trim() ?? ''
      });
      setSourceDirty(false);
      message.success('Upgrade configuration saved');
      await loadStatus(true);
    } finally {
      setSourceSaving(false);
    }
  };

  const handleValidateDeployment = async () => {
    const values = await deploymentForm.validateFields();
    setDeploymentSaving(true);
    try {
      const res: any = await validateDeploymentConfig(values);
      message.success(res?.msg || 'Config validation task accepted');
      beginTaskPolling('CONFIG_VALIDATE');
    } finally {
      setDeploymentSaving(false);
    }
  };

  const handleTestDeployment = async (
    target: 'config' | 'dns' | 'certificate' | 'https' | 'mysql' | 'redis' | 'rocketmq'
  ) => {
    const fieldsByTarget: Record<string, Array<keyof DeploymentConfigSaveParams>> = {
      config: ['configPath', 'httpPort', 'adminPort', 'backendPort'],
      dns: ['configPath', 'httpsPublicDomain', 'httpsAdminDomain'],
      certificate: ['configPath', 'httpsPublicDomain', 'httpsAdminDomain', 'httpsCertPath', 'httpsKeyPath'],
      https: ['configPath', 'httpsPort', 'httpsPublicDomain', 'httpsAdminDomain'],
      mysql: ['configPath', 'dbHost', 'dbPort', 'dbName', 'dbUsername', 'dbPassword'],
      redis: ['configPath', 'redisHost', 'redisPort', 'redisUsername', 'redisPassword', 'redisDatabase', 'clearRedisPassword'],
      rocketmq: ['configPath', 'rocketmqEnabled', 'rocketmqNameserver', 'rocketmqAccessKey', 'rocketmqSecretKey', 'clearRocketmqCredentials']
    };
    await deploymentForm.validateFields(fieldsByTarget[target]);
    const allValues = deploymentForm.getFieldsValue(true);
    if (['dns', 'certificate', 'https'].includes(target)
      && !validateHttpsActionFields(allValues, target === 'https')) return;
    const values = target === 'config'
      ? allValues
      : fieldsByTarget[target].reduce<DeploymentConfigSaveParams>((result, field) => {
          result[field] = allValues[field] as never;
          return result;
        }, {});
    values.composeProfiles = allValues.composeProfiles;
    values.httpsEnabled = allValues.httpsEnabled;
    values.dataRoot = allValues.dataRoot;
    if (target === 'mysql') {
      values.mysqlRootPassword = allValues.mysqlRootPassword;
      values.mysqlPort = allValues.mysqlPort;
    }
    setDeploymentTestTarget(target);
    try {
      const res: any = await testDeploymentConfig({ ...values, targets: [target] });
      message.success(res?.msg || 'Config diagnostics task accepted');
      beginTaskPolling('CONFIG_TEST');
    } catch (error) {
      setDeploymentTestTarget(undefined);
      throw error;
    }
  };

  const toggleDockerProfile = (profile: string, enabled: boolean) => {
    const profiles = composeProfiles
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
      .filter((item) => item !== profile);
    if (enabled) profiles.push(profile);
    deploymentForm.setFieldValue('composeProfiles', profiles.join(','));
    setDeploymentDirty(true);
  };

  const handleUploadCertificate = async () => {
    if (!certificateFile || !privateKeyFile) {
      message.warning('Select both the full certificate chain and private key');
      return;
    }
    const values = await deploymentForm.validateFields(['configPath', 'httpsPublicDomain', 'httpsAdminDomain']);
    if (!validateHttpsActionFields(values, false)) return;
    setCertificateUploading(true);
    setCertificateUploadProgress(0);
    try {
      const res: any = await installHttpsCertificate(certificateFile, privateKeyFile, values, setCertificateUploadProgress);
      message.success(res?.msg || 'Certificate install task accepted');
      beginTaskPolling('CERT_INSTALL');
    } catch (error) {
      setCertificateUploading(false);
      setCertificateUploadProgress(0);
      throw error;
    }
  };

  const handleApplyDeployment = async () => {
    const values = await deploymentForm.validateFields();
    Modal.confirm({
      title: 'Apply configuration and restart services?',
      icon: <ExclamationCircleOutlined />,
      content: 'The upgrader backs up the old config, then validates, writes atomically and restarts. If the health check fails the old config is restored automatically.',
      okText: 'Apply and restart',
      cancelText: 'Cancel',
      onOk: async () => {
        setDeploymentSaving(true);
        try {
          const res: any = await applyDeploymentConfig(values);
          message.success(res?.msg || 'Config apply task accepted');
          setDeploymentDirty(false);
          beginTaskPolling('CONFIG_APPLY');
        } finally {
          setDeploymentSaving(false);
        }
      }
    });
  };

  const handleRollbackDeployment = () => {
    Modal.confirm({
      title: 'Restore the previous deployment configuration?',
      icon: <ExclamationCircleOutlined />,
      content: 'The service restarts after restore. Only the backup from before the latest admin-applied config is restored.',
      okText: 'Restore and restart',
      okButtonProps: { danger: true },
      cancelText: 'Cancel',
      onOk: async () => {
        const res: any = await rollbackDeploymentConfig();
        message.success(res?.msg || 'Config restore task accepted');
        beginTaskPolling('CONFIG_ROLLBACK');
      }
    });
  };

  const handleStartUpgrade = () => {
    if (loading) {
      message.info('Syncing upgrade task status, please wait');
      return;
    }
    if (taskBusy) {
      message.warning('An upgrade task is already running; wait for it to finish');
      return;
    }
    const hostResources = status?.hostResources;
    const resourceRisk = Boolean(hostResources?.detected && hostResources.onlineUpgradeRisk);
    const resourceText = hostResources?.detected
      ? `${hostResources.cpuCores || '-'} cores / ${formatBytes(hostResources.totalMemoryBytes)}`
      : 'Not detected';
    Modal.confirm({
      title: resourceRisk ? 'High risk: current server configuration may cause downtime during upgrade' : 'Confirm system upgrade?',
      icon: <ExclamationCircleOutlined style={resourceRisk ? { color: '#ff4d4f' } : undefined} />,
      width: resourceRisk ? 600 : undefined,
      centered: resourceRisk,
      maskClosable: resourceRisk ? false : undefined,
      keyboard: resourceRisk ? false : undefined,
      content: (
        <div>
          {resourceRisk && (
            <Alert
              className="upgrade-page__resource-risk"
              type="error"
              showIcon
              message="CPU of 4 cores or fewer, or memory of 4 GiB or less, is a high-risk configuration for online upgrade"
              description="Online upgrade pulls and builds the server, admin and web apps locally, which may keep CPU and memory full, make SmartDrama unresponsive, get builds killed, and in severe cases crash the server."
            />
          )}
          <Descriptions size="small" column={1} className="upgrade-page__confirm-details">
            <Descriptions.Item label="Current version">v{status?.currentVersion || '-'}</Descriptions.Item>
            <Descriptions.Item label="Target version">v{status?.latestVersion || '-'}</Descriptions.Item>
            <Descriptions.Item label="Release channel">
              {status?.latestChannel === 'beta' ? 'Beta' : 'Stable'}
            </Descriptions.Item>
            <Descriptions.Item label="Server configuration">{resourceText}</Descriptions.Item>
            <Descriptions.Item label="Impact">The service restarts briefly; the upgrader creates a backup first</Descriptions.Item>
          </Descriptions>
          {resourceRisk && (
            <div className="upgrade-page__resource-risk-checklist">
              Before continuing confirm: database and config have an off-machine backup; no generation tasks are running; the server has enough swap
              or available memory. It is safer to upgrade the server first, then upgrade online.
            </div>
          )}
        </div>
      ),
      okText: resourceRisk ? 'I have backed up; upgrade anyway' : 'Start upgrade',
      okButtonProps: resourceRisk ? { danger: true } : undefined,
      cancelText: 'Cancel',
      onOk: async () => {
        const res: any = await startUpgrade();
        message.success(res?.msg || 'Upgrade task accepted');
        beginTaskPolling('UPGRADE');
      }
    });
  };

  const handleUpgradeUpdater = () => {
    if (taskBusy) {
      message.warning('An upgrade task is already running; wait for it to finish');
      return;
    }
    Modal.confirm({
      title: 'Confirm upgrader upgrade?',
      icon: <ExclamationCircleOutlined />,
      content: `Will upgrade from v${updater?.version || '-'} to v${updater?.latestVersion || '-'}; the upgrader restarts automatically.`,
      okText: 'Start upgrade',
      cancelText: 'Cancel',
      onOk: async () => {
        const res: any = await startUpdaterUpgrade();
        message.success(res?.msg || 'Upgrader upgrade task accepted');
        beginTaskPolling('UPDATER_UPGRADE');
      }
    });
  };

  const handleCancelUpgrade = () => {
    if (!canCancelVersionTask || cancelRequestPending) {
      message.warning('Cannot cancel at this stage');
      return;
    }
    Modal.confirm({
      title: 'Cancel the current upgrade?',
      icon: <ExclamationCircleOutlined />,
      content: 'The upgrader safely stops the current download, environment setup or source build and keeps the running old version. Cancelling is not allowed once database migration or version switch begins.',
      okText: 'Confirm cancel upgrade',
      okButtonProps: { danger: true },
      cancelText: 'Continue upgrade',
      onOk: async () => {
        setCancelSubmitting(true);
        try {
          const res: any = await cancelUpgrade();
          setCancelRequestedTaskId(lastTask?.taskId);
          message.success(res?.msg || 'Cancel request submitted');
          await loadStatus(false);
          loadUpdaterLogs(true).catch(() => undefined);
        } finally {
          setCancelSubmitting(false);
        }
      }
    });
  };

  const handleRollbackConfirm = async () => {
    if (!selectedRollback || rollbackConfirmText.trim() !== selectedRollback.version) return;
    if (taskBusy) {
      message.warning('An upgrade task is already running; wait for it to finish');
      return;
    }
    setRollbackSubmitting(true);
    try {
      const res: any = await rollbackSystem(selectedRollback.version, selectedLocalBackup?.id);
      message.success(res?.msg || 'Rollback task accepted');
      setRollbackConfirmOpen(false);
      setRollbackConfirmText('');
      beginTaskPolling('ROLLBACK');
    } finally {
      setRollbackSubmitting(false);
    }
  };

  const handleInstallAssets = async () => {
    if (!assetsFile) {
      message.warning('Select a resource package first');
      return;
    }
    const fileName = assetsFile.name.toLowerCase();
    if (!fileName.endsWith('.tar') && !fileName.endsWith('.tar.gz')) {
      message.warning('Only tar packages supported');
      return;
    }
    if (assetsStatus?.maxUploadBytes && assetsFile.size > assetsStatus.maxUploadBytes) {
      message.warning(`Package cannot exceed ${formatBytes(assetsStatus.maxUploadBytes)}`);
      return;
    }

    setAssetsInstalling(true);
    setAssetsUploadProgress(0);
    try {
      const res = await installOfficialAssets(assetsFile, setAssetsUploadProgress);
      setAssetsStatus(res.data || null);
      setAssetsUploadProgress(100);
      setAssetsFile(null);
      message.success(res.msg || 'Official resources initialized');
    } catch {
      message.error('Upload failed. Install with the command below');
    } finally {
      setAssetsInstalling(false);
    }
  };

  const releaseLinks = (
    <Space className="upgrade-page__release-links" wrap size={[16, 8]}>
      {ownLink(status?.giteeReleaseUrl) && (
        <a href={ownLink(status?.giteeReleaseUrl)} target="_blank" rel="noreferrer">
          <FileTextOutlined /> Gitee releases page
        </a>
      )}
      {ownLink(status?.githubReleaseUrl) && (
        <a href={ownLink(status?.githubReleaseUrl)} target="_blank" rel="noreferrer">
          <FileTextOutlined /> GitHub releases page
        </a>
      )}
      {ownLink(status?.docsUrl) && (
        <a href={ownLink(status?.docsUrl)} target="_blank" rel="noreferrer">
          <FileTextOutlined /> Tutorial
        </a>
      )}
      {ownLink(status?.promptDocsUrl) && (
        <a href={ownLink(status?.promptDocsUrl)} target="_blank" rel="noreferrer">
          <FileTextOutlined /> Prompt tutorial
        </a>
      )}
    </Space>
  );
  const hasReleaseLinks = Boolean(
    ownLink(status?.giteeReleaseUrl) || ownLink(status?.githubReleaseUrl) || ownLink(status?.docsUrl) || ownLink(status?.promptDocsUrl)
  );

  const releaseNotes = status?.releaseNotes?.trim() || '';
  const releaseNotesIsLong = releaseNotes.length > 1200 || releaseNotes.split(/\r?\n/).length > 18;
  const handleReleaseNotesToggle = () => {
    if (releaseNotesExpanded) {
      setReleaseNotesExpanded(false);
      window.requestAnimationFrame(() => {
        releaseNotesCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      return;
    }
    setReleaseNotesExpanded(true);
  };

  const releaseNotesCard = (
    <div className="upgrade-page__release-card-anchor" ref={releaseNotesCardRef}>
      <Card
        className="upgrade-page__release-card"
        bordered={false}
        title={
          <Space size={8}>
            <FileTextOutlined />
            <span>Release notes</span>
          </Space>
        }
      >
        <div className="upgrade-page__release-meta">
          <div>
            <Text type="secondary">Latest version</Text>
            <Text strong>{status?.latestVersion ? `v${status.latestVersion}` : '-'}</Text>
          </div>
          {status?.latestVersion && (
            <Tag color={status.latestChannel === 'beta' ? 'purple' : 'blue'}>
              {status.latestChannel === 'beta' ? 'Beta' : 'Stable'}
            </Tag>
          )}
          <Text className="upgrade-page__release-date" type="secondary">
            Released at: {status?.publishedAt || '-'}
          </Text>
        </div>

        {releaseNotes ? (
          <>
            <div
              className={`upgrade-page__release-viewport${releaseNotesExpanded ? ' upgrade-page__release-viewport--expanded' : ''}`}
            >
              <div className="upgrade-page__release-content">{renderReleaseNotes(releaseNotes)}</div>
              {releaseNotesIsLong && !releaseNotesExpanded && <div className="upgrade-page__release-fade" />}
            </div>
            {releaseNotesIsLong && (
              <Button
                className="upgrade-page__release-toggle"
                type="link"
                icon={releaseNotesExpanded ? <UpOutlined /> : <DownOutlined />}
                onClick={handleReleaseNotesToggle}
              >
                {releaseNotesExpanded ? 'Collapse release notes' : 'Show all'}
              </Button>
            )}
          </>
        ) : (
          <div className="empty-box">
            <div style={{ marginBottom: 6 }}>
              <FileTextOutlined style={{ fontSize: 24 }} />
            </div>
            <div>No release notes</div>
            <div className="help-text">Release notes will be shown here once added.</div>
          </div>
        )}

        {hasReleaseLinks && <div className="upgrade-page__release-footer">{releaseLinks}</div>}
      </Card>
    </div>
  );

  const componentLabels: Record<string, string> = {
    server: 'Server',
    admin: 'Admin console',
    web: 'Web client',
    sql: 'Database SQL',
    updater: 'Upgrader',
    deployment: 'Deployment scripts and runtime config templates'
  };
  const scopedUpdates = (status?.updateComponents ?? [])
    .map((component) => componentLabels[component])
    .filter(Boolean);
  const updateDescription = scopedUpdates.length > 0
    ? 'Components being updated are ' + scopedUpdates.join(', ') + '. Before upgrading it backs up and verifies artifacts automatically; the service restarts briefly.'
    : 'Before upgrading it backs up and verifies artifacts automatically; the service restarts briefly during the upgrade.';

  const statusNotice = (() => {
    if (!status) return null;
    if (status.checkError) {
      return (
        <Alert
          type="warning"
          showIcon
          message={`Update source unavailable: ${status.checkError}`}
          description="Check the server network and upgrade configuration, then check again."
          action={
            <Button size="small" loading={checking} onClick={() => loadStatus(true)}>
              Check again
            </Button>
          }
        />
      );
    }
    if (status.hasUpdate && updater?.hasUpdate) {
      return (
        <Alert
          type="warning"
          showIcon
          message="Upgrade the upgrader first"
          description="The upgrader has a new artifact. After it updates you can continue upgrading the system."
          action={
            <Button type="primary" disabled={taskBusy} onClick={handleUpgradeUpdater}>
              Upgrade the upgrader first
            </Button>
          }
        />
      );
    }
    if (status.hasUpdate && status.belowMinimumVersion) {
      return (
        <Alert
          type="warning"
          showIcon
          message={`Current version is below the minimum direct-upgrade version v${status.minimumVersion}`}
          description="Install the intermediate version first, then run one-click upgrade."
        />
      );
    }
    if (status.hasUpdate) {
      return (
        <Alert
          type="info"
          showIcon
          icon={<CloudDownloadOutlined />}
          message={
            <Space wrap size={6}>
              <Text strong>New version found v{status.latestVersion}</Text>
              <Tag color={status.latestChannel === 'beta' ? 'purple' : 'blue'}>
                {status.latestChannel === 'beta' ? 'Beta' : 'Stable'}
              </Tag>
              <Text type="secondary">{status.publishedAt || '-'}</Text>
            </Space>
          }
          description={updateDescription}
          action={
            <Button
              type="primary"
              icon={<RocketOutlined />}
              disabled={!updater?.ready || updater?.hasUpdate || taskBusy || loading}
              title={
                loading
                  ? 'Syncing upgrade task status'
                  : taskBusy
                  ? 'A task is already running'
                  : updater?.hasUpdate
                    ? 'The upgrader must be upgraded first'
                    : updater?.ready
                      ? undefined
                      : 'Install and start the upgrader first'
              }
              onClick={handleStartUpgrade}
            >
              Upgrade now
            </Button>
          }
        />
      );
    }
    return (
      <Alert
        type="success"
        showIcon
        icon={<CheckCircleOutlined />}
        message="Already on the latest version"
        description={`Last check: ${status.checkedAt || '-'}`}
      />
    );
  })();

  const updaterPanel = (
    <div className="upgrade-page__tab-panel">
      <div className="upgrade-page__section-toolbar">
        <div>
          <Text strong>Upgrader status</Text>
          <Text type="secondary"> · {updater?.message || 'Handles artifact verification, backup, upgrade and rollback'}</Text>
        </div>
        <Space wrap>
          {updater && !updater.ready && (
            <Button
              type="primary"
              danger={updater.status === 'NOT_INSTALLED'}
              icon={<DownloadOutlined />}
              onClick={() => setInstallOpen(true)}
            >
              {updater.status === 'NOT_INSTALLED' ? 'Install upgrader' : 'Repair guide'}
            </Button>
          )}
          <Button icon={<SyncOutlined />} loading={loading || taskPolling} onClick={() => loadStatus(false)}>
            Detect again
          </Button>
        </Space>
      </div>

      <Descriptions bordered size="small" column={{ xs: 1, sm: 2, lg: 4 }}>
        <Descriptions.Item label="Run status">
          <Tag color={updaterTag.color}>{updaterTag.text}</Tag>
        </Descriptions.Item>
        <Descriptions.Item label="Deployment method">
          {updater?.serviceManager === 'docker'
            ? 'Docker'
            : updater?.serviceManager === 'systemd'
              ? 'systemd'
              : 'Not reported'}
        </Descriptions.Item>
        <Descriptions.Item label="Current version">{updater?.version ? `v${updater.version}` : '-'}</Descriptions.Item>
        <Descriptions.Item label="Latest version">
          {updater?.latestVersion ? `v${updater.latestVersion}` : '-'}
        </Descriptions.Item>
      </Descriptions>

      {lastTask && lastTaskMeta && (
        <Alert
          className="upgrade-page__task-alert"
          type={lastTaskMeta.alert}
          showIcon
          icon={lastTask.state === 'RUNNING' || taskPolling ? <Spin size="small" /> : undefined}
          message={`${TASK_ACTION_TEXT[lastTask.action || ''] || lastTask.action || 'Upgrade task'} · ${lastTaskMeta.text}`}
          description={
            <Space direction="vertical" size={2}>
              {lastTask.message && <Text>{lastTask.message}</Text>}
              {lastTask.finishedAt && <Text type="secondary">Completed at: {lastTask.finishedAt}</Text>}
            </Space>
          }
        />
      )}

      {updater?.hasUpdate && (
        <Alert
          className="upgrade-page__task-alert"
          type="info"
          showIcon
          message={`Upgrader can be upgraded to v${updater.latestVersion}`}
          action={
            <Button type="primary" disabled={!updater.ready || taskBusy} onClick={handleUpgradeUpdater}>
              Online upgrade
            </Button>
          }
        />
      )}

      {updater && !updater.ready && (
        <Alert
          className="upgrade-page__task-alert"
          type="warning"
          showIcon
          message={updater.status === 'NOT_INSTALLED' ? 'Upgrader not installed' : 'Upgrader currently unavailable'}
          description="One-click upgrade and rollback unavailable; open the repair guide."
        />
      )}
    </div>
  );

  const rollbackPanel = (
    <div className="upgrade-page__tab-panel">
      {versionBackups.directory && (
        <>
          <Form layout="vertical" onFinish={async () => {
            const baseline = taskKey(useUpgradeStore.getState().status?.updater?.lastTask);
            setBackupSaving(true);
            try {
              const res = await saveVersionBackupSettings(backupDir.trim(), backupKeep);
              backupEdited.current = false;
              message.success(res.msg || 'Backup settings validation submitted');
              beginTaskPolling('BACKUP_SETTINGS', baseline);
            } finally {
              setBackupSaving(false);
            }
          }}>
            <Form.Item label="Local backup directory" extra="Use an existing absolute path on the server. For Docker the upgrader must be able to read and write the corresponding host mount.">
              <Input value={backupDir} disabled={backupSaving || taskBusy} onChange={(event) => {
                backupEdited.current = true;
                setBackupDir(event.target.value);
              }} />
            </Form.Item>
            <Space align="end">
              <Form.Item label="Backups to keep">
                <InputNumber value={backupKeep} min={1} max={50} precision={0} disabled={backupSaving || taskBusy} onChange={(value) => {
                  backupEdited.current = true;
                  setBackupKeep(value || 1);
                }} />
              </Form.Item>
              <Form.Item>
                <Button htmlType="submit" loading={backupSaving} disabled={!updater?.ready || taskBusy || !backupDir.trim()}>
                  Validate and save
                </Button>
              </Form.Item>
            </Space>
          </Form>
          <Text strong>Local version backups</Text>
          <Radio.Group value={rollbackVersion} onChange={(event) => setRollbackVersion(event.target.value)} className="upgrade-page__rollback-list">
            <Space direction="vertical" size={8}>
              {versionBackups.backups?.map((backup) => (
                <Radio key={backup.id} value={backup.id}>
                  <Space wrap>
                    <Text strong>v{backup.version}</Text>
                    <Text type="secondary">{backup.createdAt}</Text>
                    <Text type="secondary">{formatBytes(backup.sizeBytes)}</Text>
                    <Text type="secondary">{backup.path}</Text>
                  </Space>
                </Radio>
              ))}
              {!versionBackups.backups?.length && <Text type="secondary">No restorable local version backup yet</Text>}
            </Space>
          </Radio.Group>
        </>
      )}
      <div className="upgrade-page__section-toolbar">
        <div>
          <Text strong>Rollback versions</Text>
          <Text type="secondary"> · Verifies or backs up the three apps and database before running</Text>
        </div>
        {rollbackCount > 0 && (
          <Button
            danger
            disabled={!rollbackVersion || !updater?.ready || taskBusy}
            title={updater?.ready ? undefined : 'Install and start the upgrader first'}
            onClick={() => {
              setRollbackConfirmText('');
              setRollbackConfirmOpen(true);
            }}
          >
            Roll back to selected version
          </Button>
        )}
      </div>

      {releaseRollbackCount > 0 ? (
        <Radio.Group
          value={rollbackVersion}
          onChange={(event) => setRollbackVersion(event.target.value)}
          className="upgrade-page__rollback-list"
        >
          <Space direction="vertical" size={8} style={{ width: '100%' }}>
            {status?.rollbackReleases?.map((release) => (
              <Radio key={release.version} value={release.version}>
                <span className="upgrade-page__rollback-item">
                  <Text strong>v{release.version}</Text>
                  <Text type="secondary">{release.publishedAt || '-'}</Text>
                  <Tag color={release.databaseCompatible ? 'green' : 'orange'}>
                    {release.databaseCompatible ? 'Database compatible' : 'Database rollback required'}
                  </Tag>
                  {release.notes && <Text type="secondary">{release.notes}</Text>}
                </span>
              </Radio>
            ))}
          </Space>
        </Radio.Group>
      ) : rollbackCount === 0 ? (
        <div className="upgrade-page__empty">
          <HistoryOutlined />
          <span>No version available to roll back to</span>
        </div>
      ) : null}
    </div>
  );

  const settingsPanel = (
    <div className="upgrade-page__tab-panel">
      <div className="upgrade-page__section-toolbar">
        <Space>
          <Text strong>Upgrade settings</Text>
          {sourceDirty && <Tag color="gold">Unsaved changes</Tag>}
        </Space>
        <Space>
          <Button icon={<ReloadOutlined />} disabled={sourceLoading || sourceSaving} onClick={loadSource}>
            Reload
          </Button>
          <Button
            type="primary"
            icon={<SaveOutlined />}
            loading={sourceSaving}
            disabled={sourceLoading || sourceLoadError || !sourceDirty}
            onClick={handleSaveSource}
          >
            Save configuration
          </Button>
        </Space>
      </div>

      {sourceLoadError && (
        <Alert
          type="error"
          showIcon
          message="Failed to load upgrade settings"
          description="To avoid overwriting existing settings, saving is disabled until data recovers."
          action={
            <Button size="small" onClick={loadSource}>
              Retry
            </Button>
          }
        />
      )}

      <Spin spinning={sourceLoading}>
        <Form
          form={sourceForm}
          layout="vertical"
          className="upgrade-page__source-form"
          disabled={sourceLoading || sourceLoadError}
          onValuesChange={() => setSourceDirty(true)}
        >
          <Row gutter={24}>
            <Col xs={24} lg={14}>
              <Form.Item
                name="releaseChannel"
                label="Release channel"
                rules={[{ required: true, message: 'Select a release channel' }]}
                extra="Stable only reads the top level; stable + beta compares top level and beta and picks the higher version."
              >
                <Radio.Group>
                  <Space direction="vertical" size={8}>
                    <Radio value="stable">Stable only</Radio>
                    <Radio value="all">Stable + beta</Radio>
                  </Space>
                </Radio.Group>
              </Form.Item>
            </Col>
          </Row>

          <Collapse
            className="upgrade-page__advanced"
            ghost
            items={[
              {
                key: 'manifest',
                label: 'Advanced settings',
                children: (
                  <Form.Item
                    name="manifestUrl"
                    label="Version update manifest URL"
                    extra="Empty uses the official source. Save after changing, then click “Check for updates” at the top to verify connectivity."
                    rules={[{ type: 'url', message: 'Enter a valid http/https URL' }]}
                  >
                    <Input
                      placeholder="Empty uses the official default source"
                      allowClear
                      addonAfter={
                        <Button
                          type="link"
                          size="small"
                          onClick={() => {
                            sourceForm.setFieldValue('manifestUrl', '');
                            setSourceDirty(true);
                          }}
                        >
                          Restore official source
                        </Button>
                      }
                    />
                  </Form.Item>
                )
              }
            ]}
          />
        </Form>
      </Spin>
    </div>
  );

  const deploymentPanel = (
    <div className="upgrade-page__tab-panel">
      <div className="upgrade-page__section-toolbar">
        <Space>
          <Text strong>Run configuration</Text>
          {deploymentConfig && <Tag color="blue">{deploymentConfig.mode === 'docker' ? 'Docker' : 'systemd'}</Tag>}
          {deploymentDirty && <Tag color="gold">Unapplied changes</Tag>}
        </Space>
        <Space wrap>
          <Button icon={<ReloadOutlined />} loading={deploymentLoading} onClick={() => { setDeploymentCheckResults({}); loadDeployment(); }}>
            Reload
          </Button>
        </Space>
      </div>

      {!deploymentLoading && !deploymentConfig && (
        <Alert
          type="warning"
          showIcon
          message="Runtime configuration unavailable"
          description="Upgrade the upgrader to a version with configuration management and make sure it is running."
        />
      )}

      {deploymentConfig && !configProtocolReady && (
        <Alert
          type="error"
          showIcon
          message={configProtocolIncompatible ? 'Current upgrader protocol incompatible; upgrade first' : 'Configuration management unavailable'}
          description={configProtocolIncompatible
            ? 'The current aid-updater does not support the new config diagnostics and certificate management. To avoid wrong writes, test, certificate upload, save and rollback are disabled.'
            : 'aid-updater is not running properly. Repair it first; to avoid wrong writes, test, certificate upload, save and rollback are disabled.'}
        />
      )}

      {deploymentConfig && (
        <div className="upgrade-page__config-summary">
          <div>
            <span>Configuration source of truth</span>
            <strong>{deploymentConfig.mode === 'docker' ? 'Docker environment configuration' : 'Manual deployment configuration'}</strong>
            <Text ellipsis={{ tooltip: deploymentConfig.configPath }}>{deploymentConfig.configPath}</Text>
          </div>
          <div>
            <span>HTTPS</span>
            <strong>{httpsEnabled ? 'Enabled' : 'Disabled'}</strong>
            <Text type="secondary">HTTP/IP access kept after enabling</Text>
          </div>
          <div>
            <span>Data services</span>
            <strong>{deploymentConfig.mode === 'docker'
              ? usesInternalMysql ? 'Built-in MySQL' : 'External MySQL'
              : usesLocalManualMysql ? 'Local MySQL' : 'External MySQL'}</strong>
            <Text type="secondary">Secrets are written only to the config file and not shown on the page</Text>
          </div>
          <div>
            <span>Message queue</span>
            <strong>{mqActive ? 'Enabled' : rocketmqEnabled ? 'Components to enable' : 'Disabled'}</strong>
            <Text type="secondary">MQ not initialized while disabled</Text>
          </div>
        </div>
      )}

      <Spin spinning={deploymentLoading}>
        <Form
          form={deploymentForm}
          layout="vertical"
          disabled={!deploymentConfig || deploymentLoading || !configProtocolReady}
          onValuesChange={() => setDeploymentDirty(true)}
        >
          <Collapse
            className="upgrade-page__config-sections"
            defaultActiveKey={['network']}
            expandIconPosition="end"
            items={[
              {
                key: 'network',
                label: (
                  <div className="upgrade-page__config-section-title">
                    <CloudServerOutlined />
                    <div><strong>Base network</strong><span>Access ports and deployment components</span></div>
                  </div>
                ),
                children: (
                  <>
          <Row gutter={20}>
            <Col xs={24} md={8}>
              <Form.Item name="httpPort" label="User port" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="adminPort" label="Admin port" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="backendPort" label="Backend port" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
          </Row>

          {deploymentConfig?.mode === 'docker' && (
            <Form.Item
              name="dockerMirrors"
              label="Docker China mirror candidates"
              extra="Separate multiple registry prefixes with commas. The deployer speed-tests and tries them in order; do not include accounts, passwords or query parameters."
              rules={[{ max: 1024, message: 'Mirror candidates cannot exceed 1024 characters' }]}
            >
              <Input placeholder="docker.m.daocloud.io,dockerproxy.net" />
            </Form.Item>
          )}

          <Row gutter={20}>
            <Col xs={24} md={12}>
              <Form.Item
                name="dependencyInstallMode"
                label="Dependency handling"
                extra={
                  deploymentConfig?.mode === 'docker'
                    ? 'Auto mode pulls missing images and skips existing ones with matching digests; Docker Engine must be preinstalled.'
                    : 'Auto mode downloads pinned toolchains; system services are still installed by the distro package manager.'
                }
              >
                <Select
                  options={[
                    { label: 'Auto install or pull (recommended)', value: 'auto' },
                    { label: 'Check and notify only', value: 'manual' }
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item
                name="dependencyRegion"
                label="Dependency download route"
                extra="Chosen automatically by the server’s public egress; if the preferred source fails it switches to the other."
              >
                <Select
                  options={[
                    { label: 'Auto detect (recommended)', value: 'auto' },
                    { label: 'Prefer China mirrors', value: 'cn' },
                    { label: 'Prefer official addresses', value: 'global' }
                  ]}
                />
              </Form.Item>
            </Col>
          </Row>

          <Row gutter={20}>
            <Col xs={24} md={12}>
              <Form.Item name="dataRoot" label="Data root directory" extra="Cannot be migrated directly once running; the certificate directory is also bound to this path.">
                <Input disabled />
              </Form.Item>
            </Col>
            {deploymentConfig?.mode === 'docker' && (
              <Col xs={24} md={12}>
                <Form.Item
                  name="composeProfiles"
                  hidden
                >
                  <Input />
                </Form.Item>
                <div className="upgrade-page__component-switches">
                  <div><span><DatabaseOutlined /></span><div><Text strong>Built-in MySQL 5.7</Text><Text type="secondary">When off, uses the external database below</Text></div><Switch checked={Boolean(usesInternalMysql)} onChange={(checked) => toggleDockerProfile('mysql', checked)} /></div>
                  <div><span><DatabaseOutlined /></span><div><Text strong>Built-in Redis</Text><Text type="secondary">When off, enter an external Redis address</Text></div><Switch checked={Boolean(usesInternalRedis)} onChange={(checked) => toggleDockerProfile('redis', checked)} /></div>
                </div>
              </Col>
            )}
          </Row>

                  <div className="upgrade-page__section-test">
                    <div><Text strong>Basic config validation</Text><Text type="secondary">Checks field formats and Compose and Nginx templates; writes nothing.</Text></div>
                    <Button
                      icon={<CheckCircleOutlined />}
                      loading={deploymentTestTarget === 'config'}
                      disabled={taskBusy || !configProtocolReady}
                      onClick={() => handleTestDeployment('config')}
                    >Test configuration</Button>
                    {deploymentChecks.config && (
                      <Alert
                        showIcon
                        type={deploymentChecks.config.status === 'PASS' ? 'success' : deploymentChecks.config.status === 'SKIPPED' ? 'info' : 'error'}
                        message={deploymentChecks.config.message}
                        description={deploymentChecks.config.suggestion}
                      />
                    )}
                  </div>
                  </>
                )
              },
              {
                key: 'https',
                label: (
                  <div className="upgrade-page__config-section-title">
                    <SafetyCertificateOutlined />
                    <div><strong>Domain & HTTPS</strong><span>Domain, certificate, 443 and connectivity</span></div>
                    <Tag color={httpsEnabled ? 'green' : 'default'}>{httpsEnabled ? 'Enabled' : 'Disabled'}</Tag>
                  </div>
                ),
                children: (
                  <>
          <div className="upgrade-page__feature-switch">
            <div>
              <Text strong>Enable HTTPS entry</Text>
              <Text type="secondary">HTTPS coexists with the existing HTTP/IP entry; port 80 and the admin port are not closed automatically.</Text>
            </div>
            <Switch
              checked={httpsEnabled}
              onChange={(checked) => {
                if (deploymentConfig?.mode === 'docker') toggleDockerProfile('https', checked);
                else {
                  deploymentForm.setFieldValue('httpsEnabled', String(checked));
                  setDeploymentDirty(true);
                }
              }}
            />
          </div>
          <Alert
            type="info"
            showIcon
            message={deploymentConfig?.mode === 'docker' ? 'Docker built-in HTTPS' : 'Nginx HTTPS'}
            description={
              deploymentConfig?.mode === 'docker'
                ? 'Takes effect after adding https to Compose Profiles.'
                : 'After enabling, restarting regenerates and validates the Nginx site config.'
            }
            className="upgrade-page__modal-alert"
          />
          {deploymentConfig?.mode === 'systemd' && (
            <Form.Item name="httpsEnabled" hidden><Input /></Form.Item>
          )}
          <Row gutter={20}>
            <Col xs={24} md={8}>
              <Form.Item name="httpsPort" label="HTTPS port" rules={portRules(httpsEnabled)}>
                <Input placeholder="443" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="httpsPublicDomain"
                label="User site HTTPS domain"
                rules={[
                  { required: httpsEnabled, message: 'Enter the user site HTTPS domain' },
                  { pattern: HOSTNAME_PATTERN, message: 'Enter a valid domain without protocol or path' },
                  ({ getFieldValue }) => ({
                    validator: (_: unknown, value?: string) => value && value.toLowerCase() === String(getFieldValue('httpsAdminDomain') || '').toLowerCase()
                      ? Promise.reject(new Error('User and admin domains cannot be the same'))
                      : Promise.resolve()
                  })
                ]}
              >
                <Input placeholder="www.example.com" />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item
                name="httpsAdminDomain"
                label="Admin site HTTPS domain"
                dependencies={['httpsPublicDomain']}
                rules={[
                  { required: httpsEnabled, message: 'Enter the admin site HTTPS domain' },
                  { pattern: HOSTNAME_PATTERN, message: 'Enter a valid domain without protocol or path' },
                  ({ getFieldValue }) => ({
                    validator: (_: unknown, value?: string) => value && value.toLowerCase() === String(getFieldValue('httpsPublicDomain') || '').toLowerCase()
                      ? Promise.reject(new Error('Admin domain cannot be the same as the user domain'))
                      : Promise.resolve()
                  })
                ]}
              >
                <Input placeholder="admin.example.com" />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="httpsCertPath" label="Full certificate path" extra="Installed by the upgrader into the controlled ssl directory; the page cannot set an arbitrary path.">
                <Input readOnly />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="httpsKeyPath" label="Certificate private key path" extra="Private key content is never shown, nor written to database or logs.">
                <Input readOnly />
              </Form.Item>
            </Col>
          </Row>

          <div className="upgrade-page__certificate-upload">
            <div className="upgrade-page__certificate-upload-grid">
              <Upload
                accept=".pem"
                maxCount={1}
                fileList={certificateFile ? [certificateFile as any] : []}
                showUploadList={{ showPreviewIcon: false, showDownloadIcon: false }}
                beforeUpload={(file) => { setCertificateFile(file); return false; }}
                onRemove={() => { setCertificateFile(null); return true; }}
              >
                <Button icon={<FileTextOutlined />}>Choose fullchain.pem</Button>
              </Upload>
              <Upload
                accept=".pem"
                maxCount={1}
                fileList={privateKeyFile ? [privateKeyFile as any] : []}
                showUploadList={{ showPreviewIcon: false, showDownloadIcon: false }}
                beforeUpload={(file) => { setPrivateKeyFile(file); return false; }}
                onRemove={() => { setPrivateKeyFile(null); return true; }}
              >
                <Button icon={<SafetyCertificateOutlined />}>Choose privkey.pem</Button>
              </Upload>
              <Button
                type="primary"
                icon={<UploadOutlined />}
                disabled={!certificateFile || !privateKeyFile || taskBusy || !configProtocolReady}
                loading={certificateUploading}
                onClick={handleUploadCertificate}
              >Upload certificate securely</Button>
            </div>
            {certificateUploading && <Progress percent={certificateUploadProgress} size="small" status="active" />}
            <Text type="secondary">Both PEM files must be uploaded as a pair. The upgrader verifies the chain, validity, SAN and key match, and keeps a restorable backup.</Text>
            {lastTask?.action === 'CERT_INSTALL' && lastTask.state !== 'RUNNING' && (
              <Alert
                showIcon
                type={lastTask.state === 'SUCCESS' ? 'success' : 'error'}
                message={lastTask.state === 'SUCCESS' ? 'Certificate installed securely' : 'Certificate installation failed'}
                description={lastTask.message}
              />
            )}
          </div>

          <div className="upgrade-page__diagnostic-grid">
            {([
              ['dns', 'Test DNS', 'Check that both domains resolve'],
              ['certificate', 'Test certificate', 'Check validity, SAN and key pair'],
              ['https', 'Test HTTPS', 'Complete a TLS handshake from the server’s local entry']
            ] as const).map(([target, label, description]) => (
              <div className="upgrade-page__diagnostic-card" key={target}>
                <div><Text strong>{label}</Text><Text type="secondary">{description}</Text></div>
                <Button size="small" loading={deploymentTestTarget === target} disabled={taskBusy || !configProtocolReady} onClick={() => handleTestDeployment(target)}>Test now</Button>
                {deploymentChecks[target] && (
                  <Alert
                    showIcon
                    type={deploymentChecks[target].status === 'PASS' ? 'success' : deploymentChecks[target].status === 'SKIPPED' ? 'info' : 'error'}
                    message={deploymentChecks[target].message}
                    description={deploymentChecks[target].suggestion}
                  />
                )}
              </div>
            ))}
          </div>
                  </>
                )
              },
              {
                key: 'data',
                label: (
                  <div className="upgrade-page__config-section-title">
                    <DatabaseOutlined />
                    <div><strong>Data services</strong><span>MySQL and Redis connection settings</span></div>
                  </div>
                ),
                children: (
                  <>

          {deploymentConfig?.mode === 'docker' && (
            <Alert
              type={usesInternalMysql ? 'warning' : 'info'}
              showIcon
              message={usesInternalMysql ? 'Currently using built-in MySQL 5.7' : 'Currently using external MySQL 5.7'}
              description={
                usesInternalMysql
                  ? 'Database address is fixed to mysql:3306; database name and credentials of an existing container cannot be rotated by editing config.'
                  : 'The external database connection and version are verified before saving; on success aid-mysql is not started and the old container is removed with its data directory kept. For a Docker host database use host.docker.internal.'
              }
              className="upgrade-page__modal-alert"
            />
          )}
          <Row gutter={20}>
            <Col xs={24} md={8}>
              <Form.Item name="dbHost" label="Database address" rules={[{ required: true }]}>
                <Input disabled={Boolean(usesInternalMysql)} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="dbPort" label="Database port" rules={[{ required: true }]}>
                <Input disabled={Boolean(usesInternalMysql)} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="dbName" label="Database name" rules={[{ required: true }]}>
                <Input disabled={Boolean(usesInternalMysql)} />
              </Form.Item>
            </Col>
            <Col xs={24} md={8}>
              <Form.Item name="dbUsername" label="Database account" rules={[{ required: true }]}>
                <Input disabled={Boolean(usesInternalMysql)} />
              </Form.Item>
            </Col>
            {!usesInternalMysql && (
              <Col xs={24} md={8}>
                <Form.Item name="dbPassword" label="Database password">
                  <Input.Password
                    autoComplete="new-password"
                    placeholder={
                      deploymentConfig?.configuredSecrets.includes('DB_PASSWORD')
                        ? 'Configured; leave empty to keep'
                        : 'Enter the database password'
                    }
                  />
                </Form.Item>
              </Col>
            )}
          </Row>

          {usesInternalMysql && (
            <Row gutter={20}>
              <Col xs={24} md={12}>
                <Form.Item name="mysqlPort" label="Built-in MySQL host port">
                  <Input />
                </Form.Item>
              </Col>
              <Col xs={24} md={12}>
                <Form.Item
                  name="mysqlRootPassword"
                  label="Built-in MySQL root password"
                  extra="Empty keeps the current secret; used only for upgrader backup, restore and incremental SQL."
                >
                  <Input.Password
                    autoComplete="new-password"
                    placeholder={
                      deploymentConfig?.configuredSecrets.includes('MYSQL_ROOT_PASSWORD')
                        ? 'Configured; leave empty to keep'
                        : 'Required when first enabling built-in MySQL'
                    }
                  />
                </Form.Item>
              </Col>
            </Row>
          )}

          <Row gutter={20}>
            <Col xs={24} md={6}>
              <Form.Item name="redisHost" label="Redis address" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={4}>
              <Form.Item name="redisPort" label="Redis port" rules={[{ required: true }]}>
                <Input />
              </Form.Item>
            </Col>
            <Col xs={24} md={5}>
              <Form.Item name="redisUsername" label="Redis ACL username">
                <Input placeholder="Leave empty for legacy mode" />
              </Form.Item>
            </Col>
            <Col xs={24} md={4}>
              <Form.Item name="redisDatabase" label="Redis database">
                <Input placeholder="0" />
              </Form.Item>
            </Col>
            <Col xs={24} md={5}>
              <Form.Item name="redisPassword" label="Redis password">
                <Input.Password
                  autoComplete="new-password"
                  placeholder={
                    deploymentConfig?.configuredSecrets.includes('REDIS_PASSWORD')
                      ? 'Configured; leave empty to keep'
                      : 'Leave empty if none'
                  }
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="clearRedisPassword" valuePropName="checked">
            <Checkbox>Clear the current Redis password (only when the external Redis is confirmed to have no password)</Checkbox>
          </Form.Item>

          <div className="upgrade-page__diagnostic-grid upgrade-page__diagnostic-grid--two">
            {([
              ['mysql', 'Test MySQL', 'Check MySQL 5.7, network and account authentication'],
              ['redis', 'Test Redis', 'Check network, ACL/password and PING']
            ] as const).map(([target, label, description]) => (
              <div className="upgrade-page__diagnostic-card" key={target}>
                <div><Text strong>{label}</Text><Text type="secondary">{description}</Text></div>
                <Button size="small" loading={deploymentTestTarget === target} disabled={taskBusy || !configProtocolReady} onClick={() => handleTestDeployment(target)}>Test now</Button>
                {deploymentChecks[target] && (
                  <Alert showIcon type={deploymentChecks[target].status === 'PASS' ? 'success' : 'error'} message={deploymentChecks[target].message} description={deploymentChecks[target].suggestion} />
                )}
              </div>
            ))}
          </div>
                  </>
                )
              },
              {
                key: 'security',
                label: (
                  <div className="upgrade-page__config-section-title">
                    <SettingOutlined />
                    <div><strong>Application runtime parameters</strong><span>JWT secret and backend JVM</span></div>
                  </div>
                ),
                children: (
                  <>

          <Row gutter={20}>
            <Col xs={24} md={12}>
              <Form.Item name="tokenSecret" label="JWT secret" extra="Empty keeps the current secret; changing it invalidates existing logins.">
                <Input.Password
                  autoComplete="new-password"
                  placeholder={
                    deploymentConfig?.configuredSecrets.includes('TOKEN_SECRET')
                      ? 'Configured; leave empty to keep'
                      : 'Enter a strong random secret'
                  }
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="javaOpts" label="JVM options">
                <Input placeholder="-Xms1g -Xmx2g" />
              </Form.Item>
            </Col>
          </Row>

                  </>
                )
              },
              {
                key: 'mq',
                label: (
                  <div className="upgrade-page__config-section-title">
                    <RocketOutlined />
                    <div><strong>Message queue</strong><span>Off by default; RocketMQ is initialized only when enabled</span></div>
                    <Tag color={mqActive ? 'green' : rocketmqEnabled ? 'orange' : 'default'}>
                      {mqActive ? 'Enabled' : rocketmqEnabled ? 'Component not enabled' : 'Disabled'}
                    </Tag>
                  </div>
                ),
                children: (
                  <>

          <Row gutter={20}>
            <Col xs={24} md={8}>
              <Form.Item name="rocketmqEnabled" hidden><Input /></Form.Item>
              <Form.Item label="RocketMQ mode">
                <Select
                  value={!rocketmqEnabled ? 'disabled' : usesInternalRocketmq ? 'internal' : 'external'}
                  onChange={(value) => {
                    const enabled = value !== 'disabled';
                    deploymentForm.setFieldValue('rocketmqEnabled', String(enabled));
                    if (deploymentConfig?.mode === 'docker') toggleDockerProfile('mq', value === 'internal');
                    setDeploymentDirty(true);
                  }}
                  options={[
                    { label: 'Off (default)', value: 'disabled' },
                    ...(deploymentConfig?.mode === 'docker' ? [{ label: 'Built-in RocketMQ', value: 'internal' }] : []),
                    { label: 'External RocketMQ', value: 'external' }
                  ]}
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={16}>
              <Form.Item name="rocketmqNameserver" label="RocketMQ NameServer">
                <Input />
              </Form.Item>
            </Col>
            {usesInternalRocketmq && (
              <Col xs={24} md={12}>
                <Form.Item
                  name="rocketmqFlushDiskType"
                  label="RocketMQ broker flush"
                  extra="Async flush favors performance, sync flush durability. Business delivery always waits for broker acknowledgement."
                >
                  <Select
                    options={[
                      { label: 'Async flush (recommended)', value: 'ASYNC_FLUSH' },
                      { label: 'Sync flush', value: 'SYNC_FLUSH' }
                    ]}
                  />
                </Form.Item>
              </Col>
            )}
            <Col xs={24} md={12}>
              <Form.Item name="rocketmqAccessKey" label="RocketMQ AccessKey">
                <Input.Password
                  autoComplete="new-password"
                  placeholder={
                    deploymentConfig?.configuredSecrets.includes('ROCKETMQ_ACCESS_KEY')
                      ? 'Configured; leave empty to keep'
                      : 'Leave empty without ACL'
                  }
                />
              </Form.Item>
            </Col>
            <Col xs={24} md={12}>
              <Form.Item name="rocketmqSecretKey" label="RocketMQ SecretKey">
                <Input.Password
                  autoComplete="new-password"
                  placeholder={
                    deploymentConfig?.configuredSecrets.includes('ROCKETMQ_SECRET_KEY')
                      ? 'Configured; leave empty to keep'
                      : 'Leave empty without ACL'
                  }
                />
              </Form.Item>
            </Col>
          </Row>
          <Form.Item name="clearRocketmqCredentials" valuePropName="checked">
            <Checkbox>Clear current RocketMQ ACL credentials (AccessKey and SecretKey together)</Checkbox>
          </Form.Item>

          <div className="upgrade-page__section-test">
            <div><Text strong>RocketMQ connectivity</Text><Text type="secondary">Checked only after explicitly enabled; shows skipped when off.</Text></div>
            <Button loading={deploymentTestTarget === 'rocketmq'} disabled={taskBusy || !configProtocolReady} onClick={() => handleTestDeployment('rocketmq')}>Test now</Button>
            {deploymentChecks.rocketmq && (
              <Alert showIcon type={deploymentChecks.rocketmq.status === 'PASS' ? 'success' : deploymentChecks.rocketmq.status === 'SKIPPED' ? 'info' : 'error'} message={deploymentChecks.rocketmq.message} description={deploymentChecks.rocketmq.suggestion} />
            )}
          </div>
                  </>
                )
              },
              {
                key: 'advanced',
                label: (
                  <div className="upgrade-page__config-section-title">
                    <SettingOutlined />
                    <div><strong>Advanced settings</strong><span>Config source, download route and container resource tuning</span></div>
                  </div>
                ),
                children: (
                  <>

          <Form.Item
            name="configPath"
            label="Config file path"
            rules={[{ required: true, message: 'Enter the config file path' }]}
            extra={`The current deployment method is ${deploymentConfig?.mode === 'docker' ? 'Docker' : 'Manual deployment'}. Only the default path ${deploymentConfig?.defaultConfigPath || '-'}, or a ${deploymentConfig?.allowedConfigRoot || '-'} directory’s plain .env/.conf file is allowed; the server rejects symlinks and out-of-bounds paths.`}
          >
            <Input />
          </Form.Item>

          {deploymentConfig?.mode === 'docker' && (
            <Collapse
              ghost
              items={[
                {
                  key: 'docker-tuning',
                  label: 'Docker components and resource tuning',
                  children: (
                    <>
                      <Row gutter={20}>
                        <Col xs={24} md={12}>
                          <Form.Item name="mysqlBufferPool" label="MySQL buffer pool">
                            <Input placeholder="2G" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="mysqlMaxConnections" label="MySQL max connections">
                            <Input placeholder="500" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="redisMaxmemory" label="Redis memory limit">
                            <Input placeholder="1gb" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="redisMaxmemoryPolicy" label="Redis eviction policy">
                            <Input placeholder="noeviction" />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="webNodeOptions" label="Web Node options">
                            <Input />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="mqNamesrvJavaOpts" label="MQ NameServer JVM">
                            <Input />
                          </Form.Item>
                        </Col>
                        <Col xs={24} md={12}>
                          <Form.Item name="mqBrokerJavaOpts" label="MQ Broker JVM">
                            <Input />
                          </Form.Item>
                        </Col>
                      </Row>
                    </>
                  )
                }
              ]}
            />
          )}
                  </>
                )
              }
            ]}
          />

          <div className="upgrade-page__config-actions">
            <div>
              <Text strong>{deploymentDirty ? 'There are unapplied changes' : 'The form matches the loaded configuration'}</Text>
              <Text type="secondary">Tests write nothing; apply validates and backs up first, and restores automatically if restart fails.</Text>
            </div>
            <Space wrap>
              <Button disabled={!deploymentConfig || !configProtocolReady} loading={deploymentSaving} onClick={handleValidateDeployment}>Validate all configuration</Button>
              <Button danger disabled={!deploymentConfig || taskBusy || !configProtocolReady} onClick={handleRollbackDeployment}>Restore previous config</Button>
              <Button
                type="primary"
                icon={<SaveOutlined />}
                disabled={!deploymentConfig || !deploymentDirty || taskBusy || !configProtocolReady}
                loading={deploymentSaving}
                onClick={handleApplyDeployment}
              >Save and restart to apply</Button>
            </Space>
          </div>
        </Form>
      </Spin>
    </div>
  );

  const assetsPanel = (
    <div className="upgrade-page__tab-panel">
      <div className="upgrade-page__section-toolbar">
        <Space>
          <Text strong>Import official resources</Text>
          <Tag color={assetsStatus?.initialized ? 'green' : 'orange'}>
            {assetsStatus?.initialized ? 'Initialized' : 'Not initialized'}
          </Tag>
        </Space>
        <Button icon={<ReloadOutlined />} loading={assetsLoading} onClick={loadAssetsStatus}>
          Refresh status
        </Button>
      </div>

      <Spin spinning={assetsLoading}>
        <Alert
          type={assetsStatus?.initialized ? 'success' : 'warning'}
          showIcon
          message={assetsStatus?.initialized ? 'Local resources detected' : 'Import the official resource package'}
          description={assetsStatus?.message || 'After uploading the official resource package, the system verifies files and extracts to the local storage directory.'}
          className="upgrade-page__modal-alert"
        />

        <Descriptions bordered size="small" column={{ xs: 1, md: 2 }}>
          <Descriptions.Item label="Target directory">{assetsStatus?.targetDirectory || '-'}</Descriptions.Item>
          <Descriptions.Item label="Resource file count">{assetsStatus?.fileCount || 0}</Descriptions.Item>
          <Descriptions.Item label="Total resource size">{formatBytes(assetsStatus?.totalBytes)}</Descriptions.Item>
          <Descriptions.Item label="Recommended file name">
            {assetsStatus?.recommendedArchiveName || 'aid-official-assets_1.0.0-beta.2.tar.gz'}
          </Descriptions.Item>
        </Descriptions>

        <Alert
          type="info"
          showIcon
          message="Package structure"
          description=".tar and .tar.gz supported. The system verifies files/aid resources in the package. Re-importing fills missing files and keeps existing same-named files."
          className="upgrade-page__modal-alert"
        />

        <Upload.Dragger
          accept=".tar,.gz,application/x-tar,application/gzip"
          maxCount={1}
          disabled={assetsInstalling}
          beforeUpload={(file) => {
            setAssetsFile(file);
            setAssetsUploadProgress(0);
            return false;
          }}
          fileList={
            assetsFile
              ? [
                  {
                    uid: assetsFile.name,
                    name: assetsFile.name,
                    size: assetsFile.size,
                    status: 'done'
                  }
                ]
              : []
          }
          onRemove={() => {
            setAssetsFile(null);
            setAssetsUploadProgress(0);
          }}
        >
          <p className="ant-upload-drag-icon">
            <InboxOutlined />
          </p>
          <p className="ant-upload-text">Click or drag the official resource package here</p>
          <p className="ant-upload-hint">
            Max size per file  {formatBytes(assetsStatus?.maxUploadBytes || 1024 * 1024 * 1024)}; verified and installed automatically after upload
          </p>
        </Upload.Dragger>

        <div className="upgrade-page__assets-actions">
          <Button
            type="primary"
            icon={<DownloadOutlined />}
            disabled={!assetsFile}
            loading={assetsInstalling}
            onClick={handleInstallAssets}
          >
            Upload and initialize
          </Button>
          {assetsFile && (
            <Text type="secondary">
              {assetsFile.name} ({formatBytes(assetsFile.size)})
            </Text>
          )}
        </div>
        {(assetsInstalling || assetsUploadProgress > 0) && (
          <Progress
            percent={assetsUploadProgress}
            status={assetsInstalling ? 'active' : assetsUploadProgress === 100 ? 'success' : 'normal'}
          />
        )}

        <Alert
          type="warning"
          showIcon
          message="Full installation when the browser cannot upload"
          description={
            <div>
              <Paragraph>
                First download the official resource package from the current version’s release page and upload it to the server  <Text code>/data/aid/</Text>
                , then run the command below. It extracts  <Text code>files/aid</Text>  from the package to {' '}
                <Text code>/data/aid/uploadPath/aid</Text>.
              </Paragraph>
              {hasReleaseLinks && <div className="upgrade-page__assets-release-links">{releaseLinks}</div>}
              <Paragraph copyable code className="upgrade-page__assets-command">
                {assetsStatus?.manualCommand ||
                  "sudo mkdir -p /data/aid/uploadPath && sudo tar -xf /data/aid/aid-official-assets_1.0.0-beta.2.tar.gz -C /data/aid/uploadPath --strip-components=2 --wildcards '*/files/aid/*'"}
              </Paragraph>
              <Text type="secondary">
                If the downloaded file name ends in .tar, change .tar.gz in the command to
                .tar. After running, return here and click “Refresh status” to confirm file count and total size.
              </Text>
            </div>
          }
          className="upgrade-page__modal-alert"
        />
      </Spin>
    </div>
  );

  const awaitingTask = awaitingVersionTask;
  const terminalState = awaitingTask ? 'RUNNING' : lastTask?.state || 'RUNNING';
  const terminalStateMeta = TASK_STATE_META[terminalState] || TASK_STATE_META.RUNNING;
  const terminalProgress = awaitingTask
    ? 0
    : Math.max(0, Math.min(100, Number(lastTask?.progress ?? (terminalState === 'SUCCESS' ? 100 : 1))));
  const versionProgressPanel = showProgressTerminal ? (
    <Card className="upgrade-page__terminal-card" bordered={false}>
      <div className="upgrade-page__terminal-titlebar">
        <div className="upgrade-page__terminal-lights" aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <div className="upgrade-page__terminal-title">
          <CodeOutlined />
          <span>SmartDrama Upgrade Console</span>
          <Tag
            color={
              terminalStateMeta.alert === 'error' ? 'red' : terminalStateMeta.alert === 'success' ? 'green' : 'blue'
            }
          >
            {terminalStateMeta.text}
          </Tag>
        </div>
        <Space size={4}>
          {(canCancelVersionTask || (taskRunning && cancelRequestPending)) && (
            <Button
              danger
              size="small"
              icon={<StopOutlined />}
              loading={cancelRequestPending}
              disabled={cancelRequestPending}
              onClick={handleCancelUpgrade}
            >
              {cancelRequestPending ? 'Cancelling' : 'Cancel upgrade'}
            </Button>
          )}
          {taskRunning && isVersionTask && !lastTask?.cancellable && !cancelRequestPending && (
            <Tag color="orange">Cannot cancel during critical stage</Tag>
          )}
          <Button type="text" size="small" icon={<ReloadOutlined />} onClick={() => loadUpdaterLogs(false)}>
            Refresh
          </Button>
          {!taskBusy && (
            <Button
              type="text"
              size="small"
              icon={<CloseOutlined />}
              onClick={() => setDismissedTaskId(progressTaskId)}
            >
              Close
            </Button>
          )}
        </Space>
      </div>
      <div className="upgrade-page__terminal-progress">
        <div>
          <Text>{TASK_ACTION_TEXT[progressAction || ''] || 'Version task'}</Text>
          <Text>{awaitingTask ? 'Waiting for the upgrader to claim the task' : lastTask?.phase || lastTask?.message || 'Running'}</Text>
          <Text>{terminalProgress}%</Text>
        </div>
        <Progress
          percent={terminalProgress}
          showInfo={false}
          status={
            terminalState === 'FAILED'
              ? 'exception'
              : terminalState === 'SUCCESS'
                ? 'success'
                : terminalState === 'CANCELLED'
                  ? 'normal'
                  : 'active'
          }
          strokeColor={
            terminalState === 'FAILED'
              ? '#ff4d4f'
              : terminalState === 'SUCCESS'
                ? '#52c41a'
                : terminalState === 'CANCELLED'
                  ? '#94a3b8'
                  : '#22c55e'
          }
          trailColor="rgba(255,255,255,.12)"
        />
        <div className="upgrade-page__terminal-meta">
          <span>Task: {lastTask?.taskId || 'Submitting'}</span>
          <span>Started: {lastTask?.startedAt || '-'}</span>
          <span>Updated: {lastTask?.updatedAt || lastTask?.finishedAt || '-'}</span>
        </div>
      </div>
      <pre ref={terminalRef} className="upgrade-page__terminal-output">
        {updaterLogs?.lines?.length
          ? updaterLogs.lines.join('\n')
          : awaitingTask
            ? '$ Waiting for aid-updater to claim the task...'
            : updaterLogs?.message || '$ No task log yet'}
      </pre>
      <div className="upgrade-page__terminal-footer">
        <span className={taskBusy ? 'is-running' : ''} />
        {taskBusy ? 'Live log syncs every 1.2 s; during upgrade do not resubmit or shut down the server' : lastTask?.message || 'Task finished'}
      </div>
    </Card>
  ) : null;

  return (
    <div className="crud-page upgrade-page">
      <PageHeader
        title={
          <>
            <RocketOutlined />
            Project upgrade
          </>
        }
        desc={
          <>
            <span>Manage releases, upgrader status and runtime configuration in one place</span>
            <span style={{ marginLeft: 16 }}>Last check: {status?.checkedAt || '-'}</span>
          </>
        }
        extra={
          <Space wrap>
            <Button type="primary" icon={<SyncOutlined />} loading={checking} onClick={() => loadStatus(true)}>
              Check for updates
            </Button>
            <Button icon={<ReloadOutlined />} loading={loading} onClick={() => loadStatus(false)}>
              Refresh status
            </Button>
          </Space>
        }
      />

      <Spin spinning={loading && !status}>
        <section className="upgrade-page__status-strip">
          <StatCard
            label="Current version"
            value={status?.currentVersion ? `v${status.currentVersion}` : '-'}
            icon={<CheckCircleOutlined />}
            color="#16a34a"
          />
          <StatCard
            label="Live version"
            value={
              <Space size={8} wrap>
                <span>{status?.latestVersion ? `v${status.latestVersion}` : '-'}</span>
                {status?.latestVersion && (
                  <Tag color={status.latestChannel === 'beta' ? 'purple' : 'blue'}>
                    {status.latestChannel === 'beta' ? 'Beta' : 'Stable'}
                  </Tag>
                )}
              </Space>
            }
            icon={<CloudDownloadOutlined />}
          />
          <StatCard
            label="Upgrader"
            value={
              <Space size={8} wrap>
                <span>{updaterTag.text}</span>
                <Tag color={updaterTag.color}>{updater?.version ? `v${updater.version}` : '-'}</Tag>
              </Space>
            }
            icon={<ControlOutlined />}
            color="#6366f1"
          />
          <StatCard
            label="Rollback versions"
            value={rollbackCount}
            icon={<HistoryOutlined />}
            color="#d97706"
          />
        </section>

        {versionProgressPanel}

        <Row className="upgrade-page__overview-grid" gutter={[16, 16]}>
          <Col xs={24} lg={8}>
            <Card
              className="upgrade-page__status-card"
              bordered={false}
              title={
                <Space size={8}>
                  <SyncOutlined />
                  <span>Update status</span>
                </Space>
              }
            >
              <div className="upgrade-page__notice">
                {statusNotice || <Text type="secondary">Getting latest status…</Text>}
              </div>
            </Card>
          </Col>
          <Col xs={24} lg={16}>
            {releaseNotesCard}
          </Col>
        </Row>

        <Card className="upgrade-page__workspace" bordered={false}>
          <Tabs
            defaultActiveKey="updater"
            items={[
              {
                key: 'updater',
                label: (
                  <Space>
                    <ControlOutlined />
                    Upgrader
                  </Space>
                ),
                children: updaterPanel
              },
              {
                key: 'rollback',
                label: (
                  <Space>
                    <DatabaseOutlined />
                    Version rollback{rollbackCount > 0 && <Tag>{rollbackCount}</Tag>}
                  </Space>
                ),
                children: rollbackPanel
              },
              {
                key: 'settings',
                label: (
                  <Space>
                    <SettingOutlined />
                    Upgrade settings{sourceDirty && <span className="upgrade-page__dirty-dot" />}
                  </Space>
                ),
                children: settingsPanel
              },
              {
                key: 'deployment',
                label: (
                  <Space>
                    <SettingOutlined />
                    Runtime configuration{deploymentDirty && <span className="upgrade-page__dirty-dot" />}
                  </Space>
                ),
                children: deploymentPanel
              },
              {
                key: 'nginx',
                label: <Space><CloudServerOutlined />Nginx gateway</Space>,
                children: <NginxPanel config={deploymentConfig} ready={configProtocolReady} busy={taskBusy}
                  loading={deploymentLoading} lastTask={lastTask} onSubmitted={beginTaskPolling} onRefresh={loadDeployment} />
              },
              {
                key: 'assets',
                label: (
                  <Space>
                    <InboxOutlined />
                    Official resources
                  </Space>
                ),
                children: assetsPanel
              }
            ]}
          />
        </Card>
      </Spin>

      <Modal
        title={`Confirm rollback to v${selectedRollback?.version || '-'}?`}
        open={rollbackConfirmOpen}
        okText="Confirm rollback"
        cancelText="Cancel"
        okButtonProps={{
          danger: true,
          disabled: !selectedRollback || rollbackConfirmText.trim() !== selectedRollback.version
        }}
        confirmLoading={rollbackSubmitting}
        onOk={handleRollbackConfirm}
        onCancel={() => {
          setRollbackConfirmOpen(false);
          setRollbackConfirmText('');
        }}
      >
        <Alert
          type="warning"
          showIcon
          message="Rollback briefly stops the service"
          description="The upgrader verifies or backs up the three apps and database first, then switches to the target version."
          className="upgrade-page__modal-alert"
        />
        <Descriptions size="small" column={1}>
          <Descriptions.Item label="Target version">v{selectedRollback?.version || '-'}</Descriptions.Item>
          <Descriptions.Item label="Database">
            {selectedLocalBackup
              ? 'Restore to the database point of the selected backup'
              : selectedRollback?.databaseCompatible
              ? 'Compatible with current schema'
              : `Rollback script required ${selectedRollback?.databaseRollback || '(not provided)'}`}
          </Descriptions.Item>
        </Descriptions>
        <Text>Enter the target version number to confirm: </Text>
        <Input
          value={rollbackConfirmText}
          placeholder={selectedRollback?.version}
          onChange={(event) => setRollbackConfirmText(event.target.value)}
          className="upgrade-page__confirm-input"
        />
      </Modal>

      <Modal
        title={
          <Space>
            <DownloadOutlined />
            Install / repair upgrader
          </Space>
        }
        open={installOpen}
        width={680}
        footer={
          <Space>
            <Button onClick={() => setInstallOpen(false)}>Close</Button>
            <Button icon={<ReloadOutlined />} loading={logsLoading} onClick={() => loadUpdaterLogs(false)}>
              Refresh log
            </Button>
            <Button
              type="primary"
              icon={<SyncOutlined />}
              loading={loading}
              onClick={() => {
                Promise.all([loadStatus(false), loadUpdaterLogs()])
                  .then(() => message.success('Detected again'))
                  .catch(() => undefined);
              }}
            >
              Detect again
            </Button>
          </Space>
        }
        onCancel={() => setInstallOpen(false)}
      >
        <Alert
          type="info"
          showIcon
          message="Run the repair command in the deploy directory of the server release package"
          className="upgrade-page__modal-alert"
        />
        <Paragraph code copyable className="upgrade-page__command">
          sudo bash aid.sh setup-updater
        </Paragraph>
        <div className="upgrade-page__log-header">
          <FileTextOutlined />
          <Text strong>Upgrader run log</Text>
          {updaterLogs?.logFile && <Text type="secondary">{updaterLogs.logFile}</Text>}
        </div>
        <pre className="upgrade-page__log">
          {logsLoading
            ? 'Loading log...'
            : updaterLogs?.lines?.length
              ? updaterLogs.lines.join('\n')
              : updaterLogs?.message || 'No upgrader log'}
        </pre>
      </Modal>
    </div>
  );
}
