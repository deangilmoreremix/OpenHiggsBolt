/** 分类名称映射 */
export const CATEGORY_NAMES: Record<string, string> = {
  script: "Script length limit",
  realtime: 'Real-time connection',
  mail: 'Email settings',
  wxLogin: 'WeChat Official Account settings',
  alipay: 'Alipay settings',
  wxpay: 'WeChat Pay settings',
  security: 'Security settings',
  upload: 'Upload settings',
  sms: 'SMS settings',
  wx_notify: 'WeChat Official Account push',
  payment: 'Payment settings',
  storage: 'Storage settings',
  realAuth: 'Identity verification settings',
  oss: 'File storage',
  mq: 'Message queue settings',
  media: 'Media generation',
  mps: 'Media processing',
  tencent_asr: 'Tencent Cloud speech recognition',
  agent_model: 'Agent default models',
  voice: 'Dubbing settings',
  referenceAudio: 'Reference audio settings',
  captcha: 'Captcha settings',
  api_crypto: 'API encryption settings',
  taskq: 'Task queue',
  storyboard: 'Storyboard settings',
  project_gen_config: 'Project generation settings',
  image_moderation: 'Image content moderation',
  image_object_detection: 'Image recognition / vision service',
  tencent_media_cos: 'Tencent Cloud object storage',
  tencent_media_portrait: 'Video portrait segmentation',
  tencent_media_voice: 'Voice / background separation',
  tencent_media_subtitle: 'Video subtitle removal',
  login_policy: 'Login & online policy',
  account_security: 'Account security',
  admin_entry: 'Admin login entry',
  default_avatar: 'Default avatar',
  admin_brand: 'Admin brand images',
  basic: 'Basic settings',
  register_bonus: 'Sign-up credits',
  invite: 'Invite incentives',
  system_upgrade: 'Project upgrade settings',
  official_gateway: 'Official unified gateway'
};

/**
 * 系统配置「分区」模型：左侧菜单按业务域分区，右侧顶部用 Tab 在同一分区下的多个配置分类间切换。
 * - categories 仅 1 个时：不显示 Tab，直接展示该分类。
 * - categories 多个时：左侧显示分区名，右侧顶部出现 Tab 栏（如「支付管理」下的 支付宝 / 微信支付）。
 * 实际渲染时会按数据库里真实存在的分类做过滤，不存在的分类自动跳过。
 */
export interface ConfigSection {
  key: string;
  name: string;
  categories: string[];
}

export const CONFIG_SECTIONS: ConfigSection[] = [
  { key: 'realtime', name: 'Real-time connection', categories: ['realtime'] },
  { key: 'basic', name: 'Basic settings', categories: ['basic', 'admin_brand'] },
  { key: 'storage', name: 'File storage', categories: ['oss'] },
  { key: 'payment', name: 'Payment management', categories: ['alipay', 'wxpay'] },
  { key: 'notify', name: 'Notifications', categories: ['sms', 'mail', 'wx_notify'] },
  {
    key: 'account',
    name: 'Login & authentication',
    categories: ['account_security', 'login_policy', 'admin_entry', 'default_avatar', 'wxLogin', 'captcha', 'api_crypto', 'security']
  },
  { key: 'task', name: 'Tasks & concurrency', categories: ['media', 'tencent_asr', 'taskq', 'mq'] },
  { key: 'tencent-media', name: 'Tencent Cloud media services', categories: ['tencent_media_cos', 'image_object_detection', 'tencent_media_portrait', 'tencent_media_voice', 'tencent_media_subtitle', 'mps'] },
  { key: 'ai', name: 'AI & generation', categories: ['agent_model', 'project_gen_config', 'storyboard'] },
  { key: 'voice', name: 'Dubbing settings', categories: ['voice'] },
  { key: 'moderation', name: 'Content safety', categories: ['image_moderation'] },
  { key: 'promotion', name: 'Marketing campaigns', categories: ['register_bonus', 'invite'] }
];

/** 需要「重启应用后才生效」的字段（凭证类 Bean 启动时一次性构建）。在状态区展示「重启生效」提示。 */
export const RESTART_REQUIRED_FIELDS: Record<string, string[]> = {
  oss: ['endpoint', 'accessKeyId', 'accessKeySecret', 'cosRegion', 'cosSecretId', 'cosSecretKey']
};

export function isRestartRequired(category: string | undefined, name: string): boolean {
  if (!category) return false;
  return (RESTART_REQUIRED_FIELDS[category] || []).includes(name);
}

/**
 * 按分类隔离的字段中文标签（优先级高于全局 CONFIG_NAME_MAP / 后端 configDict）。
 * 用于像 captcha 这种存在通用字段名（如 type）的分类，避免与其它分类的同名字段冲突。
 */
export const CATEGORY_FIELD_LABELS: Record<string, Record<string, string>> = {
  script: {
    script_series_max_chars: 'Full script length limit',
    script_episode_max_chars: 'Single episode script length limit',
  },
  realtime: { allowed_origins: 'Allowed website origins' },
  account_security: {
    cancel_re_registration_enabled: 'Restrict deleted accounts from re-registering',
    cancel_re_registration_days: 'Re-registration restriction days'
  },
  // 登录与在线策略（need10）
  login_policy: {
    allow_multi_online: 'Allow multi-device sessions',
    max_online_count: 'Max concurrent sessions'
  },
  // 营销活动：注册送积分
  register_bonus: {
    enabled: 'Sign-up credits master switch',
    amount: 'Credits granted on sign-up',
    sms_enabled: 'Phone sign-up eligible',
    email_enabled: 'Email sign-up eligible',
    wechat_enabled: 'WeChat sign-up eligible'
  },
  // 营销活动：邀请激励（充值返佣）
  invite: {
    enabled: 'Invite incentive master switch',
    rebate_ratio: 'Top-up rebate rate (%)',
    rebate_max_per_order: 'Max rebate credits per order (0 = unlimited)'
  },
  // 微信支付（V3）：字段名按 V3 证书体系明确标注，便于运营对照商户平台下载的证书文件
  wxpay: {
    enabled: 'Enable WeChat Pay',
    appId: 'App identifier',
    mchId: 'Merchant ID',
    apiV3Key: 'APIv3 key',
    privateKey: 'App private key (apiclient_key.pem)',
    serialNo: 'Certificate serial (apiclient_cert.pem)',
    publicKeyId: 'WeChat Pay public key ID',
    publicKey: 'WeChat Pay public key (pub_key.pem)',
    notifyUrl: 'Async notification URL'
  },
  // 基础配置：协议/隐私政策/备案号/交流二维码等合规与首屏展示内容
  basic: {
    site_name: 'Website name',
    site_description: 'Website description',
    site_keywords: 'Website keywords',
    personal_information_collection_list: 'Personal information collection list',
    app_permissions_description: 'App permissions',
    third_party_sdk_and_information_sharing_list: 'Third-party SDK and information sharing list',
    terms_of_service: 'User agreement',
    membership_agreement: 'Membership agreement',
    privacy_policy: 'Privacy policy',
    record_filing_number: 'Filing number',
    exchange_image_url: 'Community QR code image URL',
    tutorial_url: 'Tutorial link',
    open_source_git_url: 'Open source URL (GitHub)',
    open_source_gitee_url: 'Open source URL (AtomGit)'
  },
  // 短信服务：通用策略 + 当前厂商专属参数
  sms: {
    enabled: 'Enable SMS service',
    providerType: 'SMS channel',
    accessKeyId: 'AccessKey ID / SecretId',
    accessKeySecret: 'AccessKey Secret / SecretKey',
    endpoint: 'Cloud SMS API endpoint',
    signName: 'SMS signature',
    sdkAppId: 'Tencent Cloud SMS app ID',
    defaultTemplateId: 'Verification template ID',
    codeParamName: 'Verification parameter name',
    smsBaoUsername: 'SMSBao username',
    smsBaoApiKey: 'SMSBao API Key',
    smsBaoProductId: 'SMSBao product ID (optional)',
    smsBaoContentTemplate: 'SMS content template (with signature)',
    code_length: 'Verification code length',
    code_expire_minutes: 'Verification code validity (min)',
    send_interval_seconds: 'Min send interval per phone/IP (s)',
    daily_limit: 'Daily send limit per phone/IP'
  },
  // 后台品牌图片：平台 LOGO / 页签图标（专用 AdminBrandSection 渲染）
  admin_brand: {
    platform_logo_url: 'Platform logo URL',
    favicon_url: 'Browser tab icon URL'
  },
  // 图片内容安全审查（image_moderation）：渲染走专用 ImageModerationSection 区块，
  // 不再走通用字段表，因此不需要在此声明字段标签。
  oss: {
    // ===== 公共字段（页面顶部）=====
    enabled: 'Enable file storage',
    uploadMode: 'Storage mode',
    uploadTypeLimits: 'Upload limits by type',
    maxFileSize: 'Max file size (bytes; fallback when no per-type limit)',
    allowedExtensions: 'Allowed file types (fallback when no per-type limit)',
    maxBatchCount: 'Max files per upload',
    imageUrlWhitelist: 'Image URL domain allowlist',
    resourceAccessDomain: 'Resource access URL',
    modelSignedUrlExpireHours: 'Model temporary link validity (hours)',
    // ===== 本地存储（旧 localDomain 仅兼容历史数据，不再展示）=====
    localDomain: 'Old site access domain',
    // ===== 阿里云 OSS（凭证类改后需重启）=====
    endpoint: 'OSS Endpoint',
    accessKeyId: 'AccessKey ID',
    accessKeySecret: 'AccessKey Secret',
    bucketName: 'Bucket name',
    prefix: 'Path prefix',
    cdnDomain: 'Old public access domain',
    // ===== 腾讯云 COS（去掉 COS 前缀；凭证类改后需重启）=====
    cosRegion: 'Region',
    cosSecretId: 'SecretId',
    cosSecretKey: 'SecretKey',
    cosBucketName: 'Bucket name',
    cosPrefix: 'Path prefix',
    cosCdnDomain: 'COS origin domain (optional)',
    // ===== 七牛云 Kodo =====
    qiniuAccessKey: 'AccessKey',
    qiniuSecretKey: 'SecretKey',
    qiniuBucketName: 'Bucket name',
    qiniuPrefix: 'Path prefix'
  },
  captcha: {
    enabled: 'Enabled',
    type: 'Captcha type',
    protected_scenes: 'Protected scenes',
    background_urls: 'Background images',
    token_expire_seconds: 'Verification token validity (s)',
    captcha_expire_seconds: 'Captcha validity (s)'
  },
  api_crypto: {
    enabled: 'API encryption master switch',
    gzip_enabled: 'Response GZIP compression',
    gzip_threshold: 'GZIP threshold (bytes)',
    max_plain_size: 'Max bytes per encryption',
    timestamp_window_ms: 'Anti-replay time window (ms)',
    public_key: 'RSA public key',
    private_key: 'RSA private key'
  },
  storyboard: {
    shot_density_floor: 'Storyboard shot count floor anchor'
  },
  voice: {
    voice_preview_max_seconds: 'Preview duration limit (s)'
  },
  project_gen_config: {
    main_character_extract: 'Character extraction',
    main_scene_extract: 'Scene extraction',
    main_prop_extract: 'Prop extraction',
    main_character_form: 'Character variant extraction',
    main_scene_form: 'Scene variant extraction',
    main_prop_form: 'Prop variant extraction',
    main_character_image: 'Generate character image',
    main_scene_image: 'Generate scene image',
    main_prop_image: 'Generate prop image',
    main_character_card_image: 'Character setting sheet',
    main_storyboard_script: 'Storyboard script extraction',
    main_storyboard_stylist: 'Storyboard image prompt',
    main_storyboard_video_prompt: 'Video prompt - multi-reference',
    main_storyboard_video_prompt_image: 'Video prompt - image to video',
    main_storyboard_image: 'Storyboard image generation'
  }
};

/**
 * 按分类隔离的下拉选项（仅在对应分类下生效）。
 */
export const CATEGORY_SELECT_OPTIONS: Record<string, Record<string, Array<{ label: string; value: string }>>> = {
  captcha: {
    type: [
      { label: 'Slider', value: 'SLIDER' },
      { label: 'Rotation', value: 'ROTATE' },
      { label: 'Click text', value: 'WORD_IMAGE_CLICK' },
      { label: 'Slide to restore', value: 'CONCAT' },
      { label: 'Random', value: 'RANDOM' }
    ]
  },
  oss: {
    // 腾讯云 COS 地域：固定可选，避免手填出错
    cosRegion: [
      { label: 'Beijing ap-beijing', value: 'ap-beijing' },
      { label: 'Shanghai ap-shanghai', value: 'ap-shanghai' },
      { label: 'Guangzhou ap-guangzhou', value: 'ap-guangzhou' },
      { label: 'Chengdu ap-chengdu', value: 'ap-chengdu' },
      { label: 'Chongqing ap-chongqing', value: 'ap-chongqing' },
      { label: 'Nanjing ap-nanjing', value: 'ap-nanjing' },
      { label: 'Hong Kong ap-hongkong', value: 'ap-hongkong' },
      { label: 'Singapore ap-singapore', value: 'ap-singapore' },
      { label: 'Silicon Valley na-siliconvalley', value: 'na-siliconvalley' },
      { label: 'Frankfurt eu-frankfurt', value: 'eu-frankfurt' }
    ]
  },
  image_moderation: {
    // 图片审查走专用 ImageModerationSection 区块（PageCard + Form），
    // 这里保留为空表，避免通用 ValueField 误读到下拉/布尔字段定义。
  }
};

/** 支持一键同步到内存的分类 */
export const SYNCABLE_CATEGORIES = ['sms', 'mail', 'wxLogin', 'alipay', 'wxpay', 'realAuth', 'oss', 'mq'];

/** 配置显示名（优先级最高，覆盖后端 configDict） */
export const CONFIG_NAME_MAP: Record<string, string> = {
  enabled: 'Enabled',
  providerType: 'Provider type',
  endpoint: 'API endpoint',
  accessKeyId: 'AccessKey ID',
  accessKeySecret: 'AccessKey Secret',
  signName: 'SMS signature',
  sdkAppId: 'Tencent Cloud AppId',
  defaultTemplateId: 'Default template ID',
  codeParamName: 'Verification parameter name',
  host: 'SMTP server',
  port: 'Port',
  user: 'Email account',
  pass: 'Authorization code',
  from: 'Sender address',
  wxLoginAppId: 'AppID',
  wxLoginSecret: 'AppSecret',
  wxLoginToken: 'Token',
  wxLoginEncodingAESKey: 'EncodingAESKey',
  encodingAESKey: 'EncodingAESKey',
  wxLoginSubscribeReply: 'Auto reply on follow',
  qrcodeExpireSeconds: 'QR code validity (s)',
  appId: 'App ID',
  privateKey: 'App private key',
  publicKeyId: 'WeChat Pay public key ID',
  publicKey: 'WeChat Pay public key',
  alipayPublicKey: 'Alipay public key',
  notifyUrl: 'Async notification URL',
  returnUrl: 'Return URL',
  sandbox: 'Sandbox environment',
  signType: 'Signature type',
  charset: 'Charset',
  format: 'Return format',
  appCode: 'Alibaba Cloud AppCode',
  authType: 'Auth type',
  bucketName: 'Bucket name',
  prefix: 'Path prefix',
  cdnDomain: 'CDN domain',
  resourceAccessDomain: 'Resource access URL',
  modelSignedUrlExpireHours: 'Model temporary link validity (hours)',
  maxFileSize: 'Max file size (bytes)',
  allowedExtensions: 'Allowed file types',
  // 腾讯云COS 专属字段（兜底，oss 分类已用 CATEGORY_FIELD_LABELS 覆盖为去前缀短标签）
  cosRegion: 'Region',
  cosSecretId: 'SecretId',
  cosSecretKey: 'SecretKey',
  cosBucketName: 'Bucket name',
  cosPrefix: 'Path prefix',
  cosCdnDomain: 'COS origin domain',
  qiniuAccessKey: 'Qiniu AccessKey',
  qiniuSecretKey: 'Qiniu SecretKey',
  qiniuBucketName: 'Qiniu bucket name',
  qiniuPrefix: 'Qiniu path prefix',
  // agent_model 类
  text_economy_model_code: 'Text model · Economy mode',
  text_performance_model_code: 'Text model · Performance mode',
  image_economy_model_code: 'Image model · Economy mode',
  image_performance_model_code: 'Image model · Performance mode',
  // media 类（媒体生成管线：图片/视频/音频/文本生成）
  ai_billing_global_multiplier: 'Model base multiplier (credits/CNY)',
  media_concurrent_limit_global: 'Media generation · global concurrency limit',
  media_concurrent_limit_user: 'Media generation · per-user concurrency limit',
  // taskq 类（任务排队 + 多维并发调度 v2.59，作用于通用抽取任务中心）
  taskq_concurrent_limit_global: 'Task queue · global concurrency limit',
  taskq_concurrent_limit_user: 'Task queue · default per-user concurrency limit',
  // mq 类
  mqType: 'Message queue type'
};

/** 下拉选择字段 */
export const SELECT_FIELD_OPTIONS: Record<string, Array<{ label: string; value: string }>> = {
  providerType: [
    { label: 'Alibaba Cloud', value: 'aliyun' },
    { label: 'Tencent Cloud', value: 'tencent' },
    { label: 'SMSBao', value: 'smsbao' }
  ],
  authType: [
    { label: 'Two-factor (name + ID)', value: 'twoFactor' },
    { label: 'Three-factor (name + ID + phone)', value: 'threeFactor' }
  ],
  mqType: [
    { label: 'RocketMQ', value: 'rocketmq' },
    { label: 'Redis', value: 'redis' }
  ],
  uploadMode: [
    { label: 'Alibaba Cloud OSS', value: 'oss' },
    { label: 'Tencent Cloud COS', value: 'cos' },
    { label: 'Qiniu Kodo', value: 'qiniu' },
    { label: 'Local storage', value: 'local' }
  ]
};

/** 敏感字段（脱敏 + 密码框） */
export const SENSITIVE_KEYWORDS = [
  'pass',
  'password',
  'secret',
  'key',
  'token',
  'credential',
  'accessKeySecret',
  'privateKey',
  'alipayPublicKey',
  'appCode',
  'secretKey'
];

export const NON_SENSITIVE_FIELDS = ['publicKeyId'];

/** 服务商相关配置项 */
export const PROVIDER_SPECIFIC_FIELDS: Record<string, { common: string[]; [key: string]: string[] }> = {
  sms: {
    common: ['enabled', 'providerType', 'code_length', 'code_expire_minutes', 'send_interval_seconds', 'daily_limit'],
    aliyun: ['endpoint', 'accessKeyId', 'accessKeySecret', 'signName', 'defaultTemplateId', 'codeParamName'],
    tencent: [
      'endpoint',
      'accessKeyId',
      'accessKeySecret',
      'signName',
      'sdkAppId',
      'defaultTemplateId',
      'codeParamName'
    ],
    smsbao: ['smsBaoUsername', 'smsBaoApiKey', 'smsBaoProductId', 'smsBaoContentTemplate']
  },
  // 文件存储：按"存储模式(uploadMode)"动态显示字段。
  // 公共字段（顶部）：所有模式共用的开关与限制项。
  // 模式字段（底部）：凭证按服务商隔离；云存储共用公共访问域名。
  oss: {
    common: [
      'enabled',
      'uploadMode',
      'resourceAccessDomain',
      'modelSignedUrlExpireHours',
      'uploadTypeLimits',
      'maxFileSize',
      'allowedExtensions',
      'maxBatchCount',
      'imageUrlWhitelist'
    ],
    // 本地存储不需要厂商凭证；资源访问地址已在公共字段配置。
    local: [],
    // 阿里云OSS 模式
    oss: ['endpoint', 'accessKeyId', 'accessKeySecret', 'bucketName', 'prefix'],
    // 腾讯云COS 模式
    cos: ['cosRegion', 'cosSecretId', 'cosSecretKey', 'cosBucketName', 'cosPrefix'],
    // 七牛云 Kodo 模式
    qiniu: ['qiniuAccessKey', 'qiniuSecretKey', 'qiniuBucketName', 'qiniuPrefix']
  }
};

/** 按分类指定"驱动字段过滤"的字段名与默认值（sms 看 providerType，oss 看 uploadMode） */
export const PROVIDER_FILTER_DRIVER: Record<string, { field: string; default: string }> = {
  sms: { field: 'providerType', default: 'aliyun' },
  oss: { field: 'uploadMode', default: 'oss' }
};

/**
 * 明确声明数值型配置，禁止根据当前值猜测类型。
 *
 * 账号、AppId、商户号、模板 ID 等业务标识即使全是数字，本质仍是字符串；
 * 使用显式白名单可以保留前导零，也能保证空值配置仍渲染为正确的数值输入框。
 */
const NUMBER_FIELDS_BY_CATEGORY: Record<string, string[]> = {
  script: ['script_series_max_chars', 'script_episode_max_chars'],
  account_security: ['cancel_re_registration_days'],
  admin_entry: ['rate_limit_per_min'],
  api_crypto: ['gzip_threshold', 'max_plain_size', 'timestamp_window_ms'],
  captcha: ['captcha_expire_seconds', 'token_expire_seconds'],
  image_moderation: ['logRetentionDays'],
  invite: ['rebate_max_per_order', 'rebate_ratio'],
  login_policy: ['max_online_count'],
  mail: ['port', 'code_length', 'code_expire_minutes', 'send_interval_seconds', 'daily_limit'],
  media: ['ai_billing_global_multiplier', 'media_concurrent_limit_global', 'media_concurrent_limit_user'],
  mps: ['creditRate', 'profitMultiplier'],
  oss: ['maxBatchCount', 'maxFileSize', 'modelSignedUrlExpireHours'],
  referenceAudio: ['maxDurationSeconds', 'maxPerProject', 'minDurationSeconds'],
  register_bonus: ['amount'],
  sms: ['code_length', 'code_expire_minutes', 'send_interval_seconds', 'daily_limit'],
  system_upgrade: ['keep_backups'],
  taskq: ['taskq_concurrent_limit_global', 'taskq_concurrent_limit_user'],
  tencent_asr: ['maxAttempts', 'sentenceMaxLength', 'speakerDiarization', 'timeoutSeconds'],
  voice: ['voice_preview_max_seconds']
};

/** agent_model 类特殊字段：值是 JSON 串，编辑时需要拆成 modelCode + defaultParams */
export const AGENT_MODEL_JSON_FIELDS = [
  'text_economy_model_code',
  'text_performance_model_code',
  'image_economy_model_code',
  'image_performance_model_code'
];

/** 每个 agent_model 字段对应的模型类型过滤 */
export const AGENT_MODEL_FIELD_TYPE: Record<string, 'text' | 'image' | 'video'> = {
  text_economy_model_code: 'text',
  text_performance_model_code: 'text',
  image_economy_model_code: 'image',
  image_performance_model_code: 'image'
};

/** 图片 / 视频字段是否要求支持"图生图" / "图生视频" */
export const AGENT_MODEL_FIELD_REQUIRE_I2X: Record<string, boolean> = {
  image_economy_model_code: true,
  image_performance_model_code: true
};

/** 是否为 agent_model 的 JSON 字段 */
export function isAgentModelJson(name: string): boolean {
  return AGENT_MODEL_JSON_FIELDS.includes(name);
}

/** 通用 JSON 值判定（以 { 或 [ 开头、以 } 或 ] 结尾） */
export function isJsonLike(v: any): boolean {
  if (v === null || v === undefined) return false;
  const s = String(v).trim();
  return (s.startsWith('{') && s.endsWith('}')) || (s.startsWith('[') && s.endsWith(']'));
}

/** 工具函数 */
export function isSensitive(name: string): boolean {
  if (NON_SENSITIVE_FIELDS.includes(name)) return false;
  const lower = name.toLowerCase();
  return SENSITIVE_KEYWORDS.some((s) => lower.includes(s.toLowerCase()));
}

export function isBooleanLike(v: any): boolean {
  return v === 'true' || v === 'false';
}

export function isNumericField(category: string | undefined, name: string): boolean {
  if (category === 'taskq' && /^taskq_concurrent_limit_user_\d+$/.test(name)) {
    return true;
  }
  return Boolean(category && NUMBER_FIELDS_BY_CATEGORY[category]?.includes(name));
}

export function isLongText(v: any): boolean {
  if (!v) return false;
  const s = String(v);
  return s.length > 100 || s.includes('\n');
}

export function formatConfigLabel(item: any): string {
  // 分类内显式标签优先级最高（覆盖后端可能乱码的 configDict）
  if (item.category && CATEGORY_FIELD_LABELS[item.category]?.[item.configName]) {
    return CATEGORY_FIELD_LABELS[item.category][item.configName];
  }
  // taskq 用户专属并发：taskq_concurrent_limit_user_{userId}
  const m = /^taskq_concurrent_limit_user_(\d+)$/.exec(item.configName || '');
  if (m) return `User dedicated concurrency limit (user ID: ${m[1]})`;
  if (CONFIG_NAME_MAP[item.configName]) return CONFIG_NAME_MAP[item.configName];
  if (item.configDict && !item.configDict.includes('(') && !item.configDict.includes('/')) return item.configDict;
  if (item.configDict) return item.configDict.replace(/\([^)]*\)/g, '').trim();
  return item.configName;
}

export function formatCurrentValue(name: string, value: any): string {
  if (value === null || value === undefined || value === '') return '(empty)';
  if (SELECT_FIELD_OPTIONS[name]) {
    const hit = SELECT_FIELD_OPTIONS[name].find((o) => o.value === value);
    return hit ? hit.label : String(value);
  }
  // agent_model JSON：显示 modelCode + 关键参数
  if (isAgentModelJson(name) || isJsonLike(value)) {
    try {
      const obj = typeof value === 'string' ? JSON.parse(value) : value;
      if (obj && typeof obj === 'object') {
        const parts: string[] = [];
        if (obj.modelCode) parts.push(obj.modelCode);
        if (obj.defaultParams) {
          const p = obj.defaultParams;
          if (p.size) parts.push(p.size);
          if (p.outputCount) parts.push(`×${p.outputCount}`);
        }
        if (parts.length) return parts.join(' · ');
      }
    } catch {
      /* fallthrough */
    }
  }
  if (isSensitive(name) && String(value).length > 2) {
    return String(value).substring(0, 2) + '****';
  }
  if (value === 'true') return 'On';
  if (value === 'false') return 'Off';
  const s = String(value);
  return s.length > 24 ? s.substring(0, 24) + '...' : s;
}
