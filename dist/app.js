// ═══ Tauri IPC 封装 ═══
const invoke = (() => {
  if (window.__TAURI__?.core?.invoke) {
    return (cmd, args) => window.__TAURI__.core.invoke(cmd, args);
  }
  if (window.__TAURI_INTERNALS__?.invoke) {
    return (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);
  }
  if (window.__TAURI__?.invoke) {
    return (cmd, args) => window.__TAURI__.invoke(cmd, args);
  }
  return null;
})();

// Tauri 事件监听
const listen = window.__TAURI__?.event?.listen
  || window.__TAURI__?.core?.event?.listen;

// ═══ DOM ═══
const $ = (sel) => document.querySelector(sel);
const configScreen = $('#config-screen');
const dashboardScreen = $('#dashboard-screen');
const configStatus = $('#config-status');
const skeleton = $('#skeleton');
const errorEl = $('#error-msg');
const dashboardData = $('#dashboard-data');
const cookieInput = $('#cookie-input');
const apikeyInput = $('#apikey-input');
const loginBtn = $('#login-btn');
const cookieExpiryEl = $('#cookie-expiry');
const clearCookieBtn = $('#clear-cookie-btn');
const saveBtn = $('#save-btn');
const configForm = $('#config-form');
const backBtn = $('#back-btn');
const settingsBtn = $('#settings-btn');
const statsScreen = $('#stats-screen');
const statsBtn = $('#stats-btn');
const statsBackBtn = $('#stats-back-btn');
const rangeStartInput = $('#range-start');
const rangeEndInput = $('#range-end');
const rangeErrorEl = $('#range-error');
const summaryTitleEl = $('#summary-title');
const trendNoteEl = $('#trend-note');
const trendErrorEl = $('#trend-error');
const modelErrorEl = $('#model-error');
const modelBasisNoteEl = $('#model-basis-note');
const modelListEl = $('#model-list');
const remainingBlock = $('#remaining-block');
const appVersionEl = $('#app-version');
const updateStatusEl = $('#update-status');
const checkUpdateBtn = $('#check-update-btn');
const applyUpdateBtn = $('#apply-update-btn');
const exportCsvBtn = $('#export-csv-btn');
const exportJsonBtn = $('#export-json-btn');
const exportXlsxBtn = $('#export-xlsx-btn');
const chNotification = $('#ch-notification');
const chMeow = $('#ch-meow');
const chMail = $('#ch-mail');
const channelStates = {
  notification: $('#ch-notification-state'),
  meow: $('#ch-meow-state'),
  mail: $('#ch-mail-state'),
};
const meowNicknameInput = $('#meow-nickname-input');
const smtpHost = $('#smtp-host');
const smtpPort = $('#smtp-port');
const smtpTls = $('#smtp-tls');
const smtpUser = $('#smtp-user');
const smtpTo = $('#smtp-to');
const smtpAuthCode = $('#smtp-auth-code');
const clearSmtpAuthCode = $('#clear-smtp-auth-code');
const channelNotices = $('#channel-notices');
const channelsStatus = $('#channels-status');
const saveChannelsBtn = $('#save-channels-btn');
const testNotificationBtn = $('#test-notification-btn');
const testMeowBtn = $('#test-meow-btn');
const testMailBtn = $('#test-mail-btn');
const deliveryLog = $('#delivery-log');
const deliverySummary = $('#delivery-summary');
const alertEnabledBox = $('#alert-enabled');
const ruleBoxes = {
  quota_low: $('#rule-quota-low'),
  runout_soon: $('#rule-runout-soon'),
  spike: $('#rule-spike'),
};
const alertParamInputs = {
  quota_percent: $('#alert-quota-percent'),
  runout_days: $('#alert-runout-days'),
  spike_multiplier: $('#alert-spike-multiplier'),
  max_fires_per_day: $('#alert-max-fires'),
};
const alertProgress = $('#alert-progress');
const alertSettingsStatus = $('#alert-settings-status');
const saveAlertSettingsBtn = $('#save-alert-settings-btn');

let hasDashboardData = false;
let hasSavedCookie = false;
let lastUpdatedAt = null;
let updateTimeTimer = null;
let dashboardRequest = null;
let canReturnToDashboard = false;
let configBaseline = { cookie: '', apiKey: '' };
let isSavingConfig = false;
let loginPending = false;

// ═══ 工具 ═══
function formatTokens(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

// Rust 侧命令以 { code, message } 结构体 reject（见 src-tauri/src/error.rs）：
// 分支判定一律用 code，message 只用于展示
function getErrorCode(error) {
  return error && typeof error === 'object' && typeof error.code === 'string'
    ? error.code
    : null;
}

function getErrorMessage(error) {
  if (typeof error === 'string') return error;
  return error?.message || error?.toString?.() || '未知错误';
}

const screenRegistry = { config: configScreen, dashboard: dashboardScreen, stats: statsScreen };
function showScreen(screen) {
  for (const [name, el] of Object.entries(screenRegistry)) {
    const hidden = name !== screen;
    el.classList.toggle('hidden', hidden);
    el.setAttribute('aria-hidden', String(hidden));
  }
}

function setConfigBusy(isBusy) {
  isSavingConfig = isBusy;
  saveBtn.disabled = isBusy;
  loginBtn.disabled = isBusy || loginPending;
  backBtn.disabled = isBusy;
  configForm.setAttribute('aria-busy', String(isBusy));
}

function setLoginPending(pending) {
  loginPending = pending;
  loginBtn.disabled = pending || isSavingConfig;
  loginBtn.textContent = pending ? '等待登录…' : '使用官网登录获取';
}

function resetCredentialForm() {
  cookieInput.value = '';
  apikeyInput.value = '';
  configBaseline = { cookie: '', apiKey: '' };
  configStatus.classList.add('hidden');
  clearCookieBtn.classList.add('hidden');
}

// 进入/离开设置页时凭据、告警、渠道一起清空；但「保存并验证」成功只清凭据区——
// 顺手清掉用户刚改到一半的告警参数或渠道输入等于替他做了决定
function resetConfigForm() {
  resetCredentialForm();
  resetAlertForm();
  resetChannelForm();
}

function isConfigDirty() {
  return cookieInput.value !== configBaseline.cookie
    || apikeyInput.value !== configBaseline.apiKey
    || isAlertFormDirty()
    || isChannelFormDirty();
}

function leaveSettings() {
  if (!canReturnToDashboard || isSavingConfig) return;
  if (isConfigDirty() && !window.confirm('放弃未保存的修改并返回吗？')) return;
  resetConfigForm();
  showScreen('dashboard');
  settingsBtn.focus();
}

function showSkeleton() {
  skeleton.classList.remove('hidden');
  dashboardData.classList.add('hidden');
  errorEl.classList.add('hidden');
}

function showError(msg) {
  errorEl.textContent = msg;
  errorEl.classList.remove('hidden');
  skeleton.classList.add('hidden');
  if (!hasDashboardData) dashboardData.classList.add('hidden');
}

function formatRelativeTime(date) {
  const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (seconds < 60) return '刚刚更新';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} 分钟前`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} 小时前`;
  return `${Math.floor(hours / 24)} 天前`;
}

function updateLastUpdated() {
  const el = $('#last-updated');
  if (!lastUpdatedAt) {
    el.textContent = '等待同步';
    el.removeAttribute('title');
    return;
  }
  el.textContent = formatRelativeTime(lastUpdatedAt);
  el.title = '最后更新: ' + lastUpdatedAt.toLocaleString('zh-CN');
}

function markUpdated() {
  lastUpdatedAt = new Date();
  updateLastUpdated();
  if (!updateTimeTimer) {
    updateTimeTimer = window.setInterval(updateLastUpdated, 30_000);
  }
}

function showConfigError(msg) {
  configStatus.className = 'status error';
  configStatus.textContent = msg;
  configStatus.classList.remove('hidden');
}

function toDateStr(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
function todayStr() { return toDateStr(new Date()); }
function daysAgoStr(days) {
  const date = new Date();
  date.setDate(date.getDate() - (days - 1)); // 含当日，7 天即今天往前 6 天
  return toDateStr(date);
}
// ═══ 配置页 ═══
// 认证失败统一指向登录按钮：一键重登复用 open_login_window 与 login:// 事件状态机
function authHint(msg) { return msg + '。请点击「使用官网登录获取」'; }

function focusRelogin(msg) {
  canReturnToDashboard = false;
  backBtn.classList.add('hidden');
  showScreen('config');
  setLoginPending(false);
  setConfigBusy(false);
  showConfigError(authHint(msg));
  loginBtn.focus();
}

// 只展示服务端真实下发的到期时间；无值时明确说明失效由官网判定，不做本地倒计时
function renderCookieExpiry(config) {
  if (!config || !config.has_cookie) {
    cookieExpiryEl.classList.add('hidden');
    cookieExpiryEl.textContent = '';
    clearCookieBtn.classList.add('hidden');
    return;
  }
  const when = config.cookie_expires_at ? new Date(config.cookie_expires_at) : null;
  cookieExpiryEl.textContent = when && !Number.isNaN(when.getTime())
    ? `凭据有效期至 ${when.toLocaleString('zh-CN')}（官网下发，仅供展示）`
    : '官网未下发过期时间，失效由服务端判定';
  cookieExpiryEl.classList.remove('hidden');
  clearCookieBtn.classList.remove('hidden');
}

configForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  let cookie = cookieInput.value.trim();
  if (!cookie && !hasSavedCookie) { showConfigError('请填写 Session Cookie'); return; }
  if (cookie && !cookie.toLowerCase().startsWith('session=')) {
    cookie = 'session=' + cookie;
    cookieInput.value = cookie;
  }
  if (cookie && cookie.length < 50) {
    showConfigError('Cookie 太短（少于 50 个字符），请确认已完整复制。\n\n获取方式：浏览器 F12 → Application → Cookies → 双击 session 的 Value 列 → Ctrl+C');
    return;
  }

  configStatus.className = 'status loading';
  configStatus.textContent = '正在验证并获取数据...';
  configStatus.classList.remove('hidden');
  setConfigBusy(true);

  try {
    // 手动粘贴取不到到期时间，传 null 清掉上一次登录留下的值
    await invoke('save_config', { cookie, apiKey: apikeyInput.value.trim(), expiresAt: null });
    if (cookie) hasSavedCookie = true;
    renderCookieExpiry({ has_cookie: hasSavedCookie, cookie_expires_at: null });
    if (await loadDashboard()) {
      setConfigBusy(false);
      resetCredentialForm();
    }
  } catch (e) {
    setConfigBusy(false);
    const msg = getErrorMessage(e);
    showConfigError(getErrorCode(e) === 'auth' ? authHint(msg) : '连接失败：' + msg);
  }
});

// ═══ 告警规则 ═══
// 数值区间只由后端 param_ranges() 提供一份，这里只登记「配置键 ↔ 表单控件 ↔ 视图字段」的对应关系
const ALERT_PARAMS = [
  { key: 'quota_percent', field: 'quotaPercent', label: '剩余额度阈值（%）' },
  { key: 'runout_days', field: 'runoutDays', label: '可用天数（天）', integer: true },
  { key: 'spike_multiplier', field: 'spikeMultiplier', label: '花费倍数（倍）' },
  { key: 'max_fires_per_day', field: 'maxFiresPerDay', label: '每日最多通知（次）', integer: true },
];
const ALERT_STATE_LABELS = { disabled: '已停用', armed: '待触发', cap_hit: '今日已达上限' };

let alertBaseline = null;

function alertFormKey() {
  return JSON.stringify([
    alertEnabledBox.checked,
    ...Object.values(ruleBoxes).map((box) => box.checked),
    ...ALERT_PARAMS.map((param) => alertParamInputs[param.key].value),
  ]);
}

function isAlertFormDirty() {
  return alertBaseline !== null && alertFormKey() !== alertBaseline;
}

function resetAlertForm() {
  alertEnabledBox.checked = false;
  Object.values(ruleBoxes).forEach((box) => { box.checked = false; });
  ALERT_PARAMS.forEach((param) => { alertParamInputs[param.key].value = ''; });
  alertProgress.textContent = '--';
  hideAlertSettingsStatus();
  alertBaseline = null;
}

function setAlertSettingsStatus(kind, message) {
  alertSettingsStatus.className = 'status'
    + (kind === 'error' ? ' error' : kind === 'loading' ? ' loading' : '');
  alertSettingsStatus.textContent = message;
}

function hideAlertSettingsStatus() {
  alertSettingsStatus.className = 'status hidden';
  alertSettingsStatus.textContent = '';
}

// 三种状态的负载字段一致，直接按固定字段渲染；账本读不到时留白，不拿 0 假装「今天还没投过」
function applyAlertStatus(status) {
  if (!status) {
    alertProgress.textContent = '今日次数不可读';
    return;
  }
  const state = ALERT_STATE_LABELS[status.state] ?? status.state;
  alertProgress.textContent = `${state} · 今天 ${status.firedToday}/${status.cap} 次`;
}

function applyAlertSettings(data) {
  const settings = data?.settings ?? {};
  const enabledRules = Array.isArray(data?.rulesEnabled) ? data.rulesEnabled : [];
  alertEnabledBox.checked = !!settings.enabled;
  for (const [key, box] of Object.entries(ruleBoxes)) {
    box.checked = enabledRules.includes(key);
  }
  for (const param of ALERT_PARAMS) {
    const value = settings[param.field];
    alertParamInputs[param.key].value = value === undefined || value === null ? '' : String(value);
  }
  for (const range of data?.paramRanges ?? []) {
    const input = alertParamInputs[range.key];
    if (!input) continue;
    input.min = String(range.min);
    input.max = String(range.max);
  }
  applyAlertStatus(data?.status);
}

// 空框提交会被后端夹成区间下限，用户看到的数字就此消失，所以在前端先挡住；
// 天数与次数在库里是整数，带小数提交会被 serde 判成类型错误，那条提示用户读不懂
function readAlertSettings() {
  const settings = { enabled: alertEnabledBox.checked };
  const missing = [];
  const fractional = [];
  for (const param of ALERT_PARAMS) {
    const raw = alertParamInputs[param.key].value.trim();
    const value = Number(raw);
    if (raw === '' || !Number.isFinite(value)) {
      missing.push(param.label);
      continue;
    }
    if (param.integer && !Number.isInteger(value)) {
      fractional.push(param.label);
      continue;
    }
    settings[param.field] = value;
  }
  const parts = [];
  if (missing.length) parts.push(`请填写：${missing.join('、')}`);
  if (fractional.length) parts.push(`需为整数：${fractional.join('、')}`);
  return parts.length ? { error: parts.join('；') } : { settings };
}

async function saveAlertSettings() {
  const { error, settings } = readAlertSettings();
  if (error) {
    setAlertSettingsStatus('error', error);
    return false;
  }
  saveAlertSettingsBtn.disabled = true;
  setAlertSettingsStatus('loading', '正在保存告警设置…');
  try {
    const saved = await invoke('set_alert_settings', {
      settings,
      rulesEnabled: Object.entries(ruleBoxes)
        .filter(([, box]) => box.checked)
        .map(([key]) => key),
    });
    // 以库里的夹取结果回读：越界输入会被后端收敛，界面必须显示真正生效的那个数
    applyAlertSettings(saved);
    alertBaseline = alertFormKey();
    setAlertSettingsStatus('', '已保存。下一次后台刷新生效。');
    return true;
  } catch (err) {
    setAlertSettingsStatus('error', '保存失败：' + getErrorMessage(err));
    return false;
  } finally {
    saveAlertSettingsBtn.disabled = false;
  }
}

async function loadAlertSettings() {
  try {
    applyAlertSettings(await invoke('get_alert_settings'));
  } catch (err) {
    setAlertSettingsStatus('error', '告警设置读取失败：' + getErrorMessage(err));
  } finally {
    alertBaseline = alertFormKey();
  }
}

saveAlertSettingsBtn.addEventListener('click', saveAlertSettings);

// ═══ 通知渠道 ═══
// 后端只回显打码值（见 src-tauri/src/deliver.rs 的 view()），所以两个凭据输入框读回来一律是空的：
// 提交时「留空 = 保持原值」，只有点「清除」才真的删。把打码值原样提交回去会把真凭据覆盖掉。
const CHANNEL_LABELS = { notification: '系统通知', meow: 'MeoW 推送', mail: '邮件' };
const CHANNEL_STATE_LABELS = { ready: '可用', incomplete: '缺配置', off: '未开启' };
const ALERT_RULE_LABELS = {
  quota_low: '额度低于阈值',
  runout_soon: '即将耗尽',
  spike: '用量突增',
  test: '测试投递',
};

let channelsBaseline = null;

function channelFormKey() {
  return JSON.stringify([
    chNotification.checked, chMeow.checked, chMail.checked,
    meowNicknameInput.value, smtpHost.value, smtpPort.value, smtpTls.value,
    smtpUser.value, smtpTo.value, smtpAuthCode.value,
  ]);
}

function isChannelFormDirty() {
  return channelsBaseline !== null && channelFormKey() !== channelsBaseline;
}

function resetChannelForm() {
  [chNotification, chMeow, chMail].forEach((box) => { box.checked = false; });
  meowNicknameInput.value = '';
  smtpHost.value = '';
  smtpPort.value = '';
  smtpTls.value = 'implicit';
  smtpUser.value = '';
  smtpTo.value = '';
  smtpAuthCode.value = '';
  smtpAuthCode.placeholder = '邮箱服务商签发的授权码';
  clearSmtpAuthCode.classList.add('hidden');
  Object.values(channelStates).forEach((el) => { el.textContent = ''; });
  channelNotices.textContent = '';
  channelNotices.classList.add('hidden');
  hideChannelsStatus();
  deliveryLog.textContent = '';
  deliveryLog.classList.add('hidden');
  deliverySummary.textContent = '--';
  channelsBaseline = null;
}

function setChannelsStatus(kind, message) {
  channelsStatus.className = 'status'
    + (kind === 'error' ? ' error' : kind === 'loading' ? ' loading' : '');
  channelsStatus.textContent = message;
}

function hideChannelsStatus() {
  channelsStatus.className = 'status hidden';
  channelsStatus.textContent = '';
}

function applyChannelView(view) {
  if (!view) return;
  const nodes = {
    notification: view.notification ?? {},
    meow: view.meow ?? {},
    mail: view.mail ?? {},
  };
  chNotification.checked = !!nodes.notification.enabled;
  chMeow.checked = !!nodes.meow.enabled;
  chMail.checked = !!nodes.mail.enabled;
  for (const [key, node] of Object.entries(nodes)) {
    channelStates[key].textContent = CHANNEL_STATE_LABELS[node.available] ?? '';
  }
  // 昵称是明文配置，原样回显；只有授权码走「不留底」的凭据口径
  meowNicknameInput.value = nodes.meow.nickname ?? '';

  const mail = nodes.mail;
  smtpHost.value = mail.host ?? '';
  smtpPort.value = mail.port ? String(mail.port) : '';
  smtpTls.value = mail.tls ?? 'implicit';
  smtpUser.value = mail.user ?? '';
  smtpTo.value = mail.to ?? '';
  smtpAuthCode.placeholder = mail.authCodeConfigured ? '已保存，不修改请留空' : '邮箱服务商签发的授权码';
  clearSmtpAuthCode.classList.toggle('hidden', !mail.authCodeConfigured);

  const notices = [
    nodes.meow.notice,
    mail.notice,
    ...(Array.isArray(view.problems) ? view.problems : []),
  ].filter(Boolean);
  channelNotices.textContent = notices.join('\n');
  channelNotices.classList.toggle('hidden', notices.length === 0);
}

function renderDeliveries(rows) {
  const list = Array.isArray(rows) ? rows : [];
  deliverySummary.textContent = list.length ? `今日 ${list.length} 条投递` : '今日无投递';
  deliveryLog.textContent = list.map((row) => {
    const time = String(row.at ?? '').slice(11, 16);
    const rule = ALERT_RULE_LABELS[row.rule] ?? row.rule;
    const channel = CHANNEL_LABELS[row.channel] ?? row.channel;
    return row.ok
      ? `${time} ${rule} · ${channel} · 已送达`
      : `${time} ${rule} · ${channel} · 失败：${row.error || '未知原因'}`;
  }).join('\n');
  deliveryLog.classList.toggle('hidden', list.length === 0);
}

function channelPayload({ clearAuthCode = false } = {}) {
  const authCode = smtpAuthCode.value.trim();
  const smtpUntouched = !smtpHost.value.trim() && !smtpUser.value.trim()
    && !smtpTo.value.trim() && !authCode && !clearAuthCode;
  return {
    notification: chNotification.checked,
    meow: chMeow.checked,
    mail: chMail.checked,
    // 整体覆盖：留空就是清空昵称，不像凭据那样有「不提交=保持原值」的语义
    meowNickname: meowNicknameInput.value.trim(),
    // 邮件没开且整块没填时提交 null：既不触发主机校验，也让后端保持原值
    smtp: (chMail.checked || !smtpUntouched) ? {
      host: smtpHost.value.trim(),
      port: Number(smtpPort.value) || 0,
      tls: smtpTls.value,
      user: smtpUser.value.trim(),
      to: smtpTo.value.trim(),
      authCode: clearAuthCode ? '' : (authCode || null),
    } : null,
  };
}

async function saveChannels({ clearAuthCode = false } = {}) {
  saveChannelsBtn.disabled = true;
  setChannelsStatus('loading', '正在保存渠道设置…');
  try {
    const view = await invoke('set_alert_channels', {
      channels: channelPayload({ clearAuthCode }),
    });
    smtpAuthCode.value = '';
    applyChannelView(view);
    // 基线只在写库成功后推进：失败时输入框里的仍是未保存的修改，得让返回时弹出确认
    channelsBaseline = channelFormKey();
    setChannelsStatus('', clearAuthCode
      ? '已保存，邮件授权码已清除。'
      : '已保存。渠道设置对下一次后台刷新生效。');
    return true;
  } catch (error) {
    setChannelsStatus('error', '保存失败：' + getErrorMessage(error));
    return false;
  } finally {
    saveChannelsBtn.disabled = false;
  }
}

async function refreshDeliveries() {
  try {
    const data = await invoke('get_alert_channels');
    renderDeliveries(data?.deliveries);
  } catch {
    deliverySummary.textContent = '投递记录不可读';
  }
}

async function loadAlertChannels() {
  try {
    const data = await invoke('get_alert_channels');
    applyChannelView(data?.channels);
    renderDeliveries(data?.deliveries);
  } catch (error) {
    setChannelsStatus('error', '渠道设置读取失败：' + getErrorMessage(error));
  } finally {
    // 凭据输入框不参与基线：读回来就该是空的
    channelsBaseline = channelFormKey();
  }
}

async function testChannel(channel, button) {
  button.disabled = true;
  saveChannelsBtn.disabled = true;
  setChannelsStatus('loading', `正在通过${CHANNEL_LABELS[channel]}发送测试消息…`);
  try {
    const result = await invoke('test_alert_channel', { channel });
    const label = CHANNEL_LABELS[channel];
    if (result?.ok) setChannelsStatus('', `${label}：测试消息已送达`);
    else setChannelsStatus('error', `${label}测试失败：${result?.error || getErrorMessage(result)}`);
  } catch (error) {
    setChannelsStatus('error', `${CHANNEL_LABELS[channel]}测试失败：` + getErrorMessage(error));
  } finally {
    button.disabled = false;
    saveChannelsBtn.disabled = false;
    await refreshDeliveries();
  }
}

saveChannelsBtn.addEventListener('click', () => saveChannels());
clearSmtpAuthCode.addEventListener('click', () => saveChannels({ clearAuthCode: true }));

// 清除已保存的 Cookie：保存时留空表示「不修改」，换号或重新登录后旧凭据会一直留在库里，
// 必须显式删除才能回到未配置状态
clearCookieBtn.addEventListener('click', async () => {
  if (!window.confirm('清除已保存的 Session Cookie？清除后需重新登录。')) return;
  clearCookieBtn.disabled = true;
  try {
    await invoke('clear_cookie');
    hasSavedCookie = false;
    resetCredentialForm();
    showScreen('config');
    renderCookieExpiry({ has_cookie: false, cookie_expires_at: null });
  } catch (e) {
    showConfigError('清除失败：' + getErrorMessage(e));
  } finally {
    clearCookieBtn.disabled = false;
  }
});
testNotificationBtn.addEventListener('click', () => testChannel('notification', testNotificationBtn));
testMeowBtn.addEventListener('click', () => testChannel('meow', testMeowBtn));
testMailBtn.addEventListener('click', () => testChannel('mail', testMailBtn));

// ═══ 自动更新 ═══
// 后端只做「检查 → 下载 → 验签」，安装会结束本进程并拉起新版本（Windows 走 msiexec，
// Linux AppImage 替换文件后重启）；deb 安装进程无权改写自身，后端只推 manual 状态提示手动升级。
// 安装时机由「后端空闲判定 + 这里的活动上报」共同决定，用户正在用时不会被打断。
function renderUpdateStatus(status) {
  if (!status || !status.state) return;
  const { state, message } = status;
  const version = status.version ? ' v' + status.version : '';
  updateStatusEl.classList.remove('hidden');
  // 只有「已下载待安装」时给出抢先执行的入口；安装失败后暂存已被取走，按钮自然消失
  applyUpdateBtn.classList.toggle('hidden', state !== 'staged');
  switch (state) {
    case 'checking': updateStatusEl.textContent = '正在检查更新…'; break;
    case 'up_to_date': updateStatusEl.textContent = '已是最新版本'; break;
    case 'downloading': updateStatusEl.textContent = `发现新版本${version}，正在后台下载并验签…`; break;
    case 'staged': updateStatusEl.textContent = message || `发现新版本${version}`; break;
    case 'manual': updateStatusEl.textContent = message || `发现新版本${version}，请手动下载升级`; break;
    case 'installing': updateStatusEl.textContent = `正在安装${version}，应用即将重启…`; break;
    case 'disabled': updateStatusEl.textContent = message || '当前构建不检查更新'; break;
    default: updateStatusEl.textContent = `更新：${message || state}`;
  }
}

checkUpdateBtn.addEventListener('click', async () => {
  checkUpdateBtn.disabled = true;
  try {
    await invoke('check_for_updates_now');
  } catch (e) {
    renderUpdateStatus({ state: 'error', message: getErrorMessage(e) });
  } finally {
    checkUpdateBtn.disabled = false;
  }
});

applyUpdateBtn.addEventListener('click', async () => {
  applyUpdateBtn.disabled = true;
  try {
    // 成功路径不会 resolve：安装进程接管后本窗口随旧进程一起关闭
    await invoke('apply_update_now');
  } catch (e) {
    renderUpdateStatus({ state: 'error', message: getErrorMessage(e) });
  }
});

// 活动上报节流到 5 秒一次：后端要求 IDLE_AFTER 内无上报才算空闲，粗粒度足够
let lastActivityPing = 0;
function pingUserActivity() {
  const now = Date.now();
  if (now - lastActivityPing < 5000) return;
  lastActivityPing = now;
  invoke('report_user_activity').catch(() => { });
}
['pointerdown', 'keydown', 'wheel'].forEach((type) =>
  document.addEventListener(type, pingUserActivity, { passive: true }));

async function loadAppVersion() {
  try {
    appVersionEl.textContent = 'v' + await invoke('get_app_version');
  } catch {
    appVersionEl.textContent = '版本未知';
  }
}

// ═══ 看板 ═══
async function loadDashboard() {
  if (dashboardRequest) return dashboardRequest;

  dashboardRequest = (async () => {
    showScreen('dashboard');
    if (!hasDashboardData) showSkeleton();
    errorEl.classList.add('hidden');
    const refreshBtn = $('#refresh-btn');
    refreshBtn.classList.add('is-loading');
    refreshBtn.disabled = true;

    try {
      const data = await invoke('fetch_dashboard');
      renderDashboard(data);
      return true;
    } catch (e) {
      const code = getErrorCode(e);
      const msg = getErrorMessage(e);
      if (code === 'auth') {
        focusRelogin(msg);
      } else if (code === 'network') {
        showError((hasDashboardData ? '刷新失败，当前显示上次数据：' : '网络连接失败：') + msg);
      } else {
        showError((hasDashboardData ? '刷新失败，当前显示上次数据：' : '获取数据失败：') + msg);
      }
      return false;
    } finally {
      refreshBtn.classList.remove('is-loading');
      refreshBtn.disabled = false;
    }
  })();

  try {
    return await dashboardRequest;
  } finally {
    dashboardRequest = null;
  }
}

function renderDashboard(d) {
  hasDashboardData = true;
  canReturnToDashboard = true;
  skeleton.classList.add('hidden');
  dashboardData.classList.remove('hidden');
  errorEl.classList.add('hidden');

  $('#user-name').textContent = d.display_name + ' 的今日用量';
  $('#user-requests').textContent = d.request_count.toLocaleString() + ' REQUESTS · 数据已同步';
  $('#today-yuan').textContent = d.logs_available ? '¥' + d.today_yuan.toFixed(6) : '暂不可用';
  $('#log-count').textContent = d.logs_available
    ? (d.log_count == null ? '成功请求汇总' : d.log_count + ' 次请求')
    : '日志接口暂不可用';
  $('#today-tokens').textContent = d.logs_available ? formatTokens(d.today_tokens) : '暂不可用';
  $('#token-detail').textContent = d.logs_available
    ? formatTokens(d.today_input) + ' / ' + formatTokens(d.today_output)
    : '额度信息仍可正常查看';
  $('#quota-percent').textContent = d.percent.toFixed(1) + '%';
  const percent = Math.min(Math.max(d.percent, 0), 100);
  $('#progress-fill').style.width = percent.toFixed(1) + '%';
  $('.progress-bar').setAttribute('aria-valuenow', percent.toFixed(1));
  $('#quota-remaining').textContent = '剩余 ¥' + d.remaining.toFixed(2);
  $('#quota-total').textContent = 'TOTAL ¥' + d.total.toFixed(2);
  $('#quota-used').textContent = 'USED ¥' + d.used.toFixed(2);
  markUpdated();
}

// ═══ 按钮 ═══
$('#refresh-btn').addEventListener('click', () => loadDashboard());
backBtn.addEventListener('click', leaveSettings);

loginBtn.addEventListener('click', async () => {
  configStatus.classList.add('hidden');
  setLoginPending(true);
  configStatus.className = 'status loading';
  configStatus.textContent = '已打开官网登录窗口，请在窗口中完成登录…';
  configStatus.classList.remove('hidden');
  try {
    // 总是重新登录：旧 Cookie 可能已失效或属于另一个账号，留着会让新登录结果被旧值覆盖
    await invoke('clear_cookie');
    hasSavedCookie = false;
    renderCookieExpiry({ has_cookie: false, cookie_expires_at: null });
    await invoke('open_login_window');
  } catch (e) {
    setLoginPending(false);
    showConfigError('无法打开登录窗口：' + getErrorMessage(e));
  }
});

async function openSettings() {
  try {
    const cfg = await invoke('get_config');
    resetConfigForm();
    renderCookieExpiry(cfg);
    cookieInput.placeholder = cfg.has_cookie
      ? '已安全保存；不修改请留空'
      : 'session=MTc4MzQyOTkyN3xE...';
    apikeyInput.placeholder = cfg.has_api_key
      ? '已安全保存；不修改请留空'
      : 'sk-...';
    setConfigBusy(false);
    backBtn.classList.toggle('hidden', !canReturnToDashboard);
    showScreen('config');
    cookieInput.focus();
    // 两个区块读不到都不该挡住凭据配置，各自内部已带降级提示
    await loadAlertSettings();
    await loadAlertChannels();
  } catch (error) {
    showError('无法打开设置：' + getErrorMessage(error));
  }
}

settingsBtn.addEventListener('click', openSettings);

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !configScreen.classList.contains('hidden')) {
    leaveSettings();
  }
});

// ═══ 后台刷新事件 ═══
async function setupEventListener() {
  if (!listen || window._unlistenDashboard) return;

  try {
    window._unlistenDashboard = await listen('dashboard-updated', (event) => {
      if (event.payload && hasDashboardData) renderDashboard(event.payload);
    });

    // 官网 WebView 登录：Rust 侧提取 Cookie 成功后，走现有保存验证链路
    window._unlistenLoginSuccess = await listen('login://success', async (event) => {
      if (!loginPending) return;
      const payload = event.payload || {};
      const cookie = payload.cookie;
      if (!cookie) { setLoginPending(false); showConfigError('登录成功但未取到 Cookie，请重试或改用手动粘贴'); return; }
      configStatus.className = 'status loading';
      configStatus.textContent = '已获取 Cookie，正在验证并获取数据...';
      setConfigBusy(true);
      try {
        await invoke('save_config', {
          cookie,
          apiKey: apikeyInput.value.trim(),
          // 官网未下发 Expires 时为 null，配置页显示"未提供"
          expiresAt: payload.expires_at || null,
        });
        hasSavedCookie = true;
        setLoginPending(false);
        renderCookieExpiry({ has_cookie: true, cookie_expires_at: payload.expires_at || null });
        if (await loadDashboard()) { setConfigBusy(false); resetConfigForm(); }
      } catch (e) {
        setConfigBusy(false);
        setLoginPending(false);
        const msg = getErrorMessage(e);
        showConfigError(getErrorCode(e) === 'auth' ? authHint(msg) : '连接失败：' + msg);
      }
    });

    window._unlistenLoginCancelled = await listen('login://cancelled', () => {
      if (!loginPending) return;
      setLoginPending(false);
      configStatus.className = 'status';
      configStatus.textContent = '已取消登录。可重新点击上方按钮，或改为手动粘贴。';
      configStatus.classList.remove('hidden');
    });

    window._unlistenLoginTimeout = await listen('login://timeout', () => {
      if (!loginPending) return;
      setLoginPending(false);
      showConfigError('登录超时，请重新发起或改为手动粘贴。');
    });

    // 定时/托盘后台刷新撞上凭据失效：前端否则无从得知，看板会长期停在陈旧数据
    window._unlistenAuthExpired = await listen('auth://expired', () => {
      if (loginPending || isSavingConfig) return;
      if (!configScreen.classList.contains('hidden')) return; // 已在配置页，保留更具体的状态
      hasSavedCookie = false;
      focusRelogin('登录状态已失效');
    });

    // 后台检查/下载/安装各阶段的状态：设置页状态行与「现在重启并安装」按钮的唯一来源
    window._unlistenUpdateStatus = await listen('update://status', (event) => {
      renderUpdateStatus(event.payload);
    });

    // 当日告警额度：后端只在内容变化时推，这里据此刷新「今天 x / cap 次」与状态词
    window._unlistenAlertStatus = await listen('alert://status', (event) => {
      applyAlertStatus(event.payload);
    });
  } catch (e) {
    console.error('监听后台刷新事件失败:', e);
  }
}

// ═══ 统计页依赖按需加载 ═══
// chart.umd.js（206KB）与 xlsx.full.min.js（952KB）只在统计页使用，
// 启动时不再同步加载，进入统计页 / 首次导出时动态注入（同源脚本符合 CSP script-src 'self'）
const scriptPromises = {};
function loadScript(src) {
  if (!scriptPromises[src]) {
    scriptPromises[src] = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.onload = () => resolve();
      script.onerror = () => { delete scriptPromises[src]; reject(new Error('加载 ' + src + ' 失败')); };
      document.head.appendChild(script);
    });
  }
  return scriptPromises[src];
}
const ensureChartLib = () => loadScript('vendor/chart.umd.js');
const ensureXlsxLib = () => loadScript('vendor/xlsx.full.min.js');

// ═══ 统计页 ═══
const statsCharts = { trend: null, requests: null, model: null, remaining: null };
let statsUsage = null;   // fetch_usage_stats 结果
let statsLocal = null;   // get_local_stats 结果
let statsSource = 'official'; // 'official' | 'local_estimate'
let statsRange = null;   // { startDate, endDate }，内部状态用驼峰键，invoke 入参须为 camelCase
let statsLoadSeq = 0;    // 加载序号：快速切换区间时丢弃过期响应，防止旧数据覆盖新区间

function chartTheme() {
  return {
    font: { family: '"Cascadia Mono", "SFMono-Regular", Consolas, monospace', size: 10 },
    muted: '#5a6460',
    grid: 'rgba(190, 201, 193, .5)',
    accent: '#2c6b4b',
  };
}

function destroyStatsCharts() {
  for (const key of Object.keys(statsCharts)) {
    if (statsCharts[key]) { statsCharts[key].destroy(); statsCharts[key] = null; }
  }
}

function showRangeError(msg) { rangeErrorEl.textContent = msg; rangeErrorEl.classList.remove('hidden'); }
function hideRangeError() { rangeErrorEl.classList.add('hidden'); }
function showBlockError(el, msg) { el.textContent = msg; el.classList.remove('hidden'); }
function hideBlockError(el) { el.classList.add('hidden'); }

function setActivePreset(daysOrNull) {
  document.querySelectorAll('.range-preset').forEach((btn) => {
    btn.classList.toggle('is-active', daysOrNull !== null && Number(btn.dataset.days) === daysOrNull);
  });
}

function syncRangeInputs() {
  const today = todayStr();
  rangeStartInput.max = today;
  rangeEndInput.max = today;
  rangeStartInput.value = statsRange.startDate;
  rangeEndInput.value = statsRange.endDate;
}

async function enterStats() {
  if (!statsRange) {
    statsRange = { startDate: daysAgoStr(7), endDate: todayStr() };
    setActivePreset(7);
    syncRangeInputs();
  }
  showScreen('stats');
  try {
    await ensureChartLib();
  } catch (e) {
    showBlockError(trendErrorEl, '图表库加载失败：' + getErrorMessage(e));
    return;
  }
  await loadStats();
}

function applyPreset(days) {
  statsRange = { startDate: daysAgoStr(days), endDate: todayStr() };
  setActivePreset(days);
  syncRangeInputs();
  hideRangeError();
  loadStats();
}

function applyCustomRange() {
  const start = rangeStartInput.value;
  const end = rangeEndInput.value;
  if (!start || !end) return;
  setActivePreset(null);
  if (start > end) { showRangeError('起始日期不能晚于结束日期'); return; }
  if (end > todayStr()) { showRangeError('结束日期不能超过今天'); return; }
  if (rangeSpanDays(start, end) > 1096) { showRangeError('区间跨度不能超过 1096 天'); return; }
  statsRange = { startDate: start, endDate: end };
  hideRangeError();
  loadStats();
}

// 'YYYY-MM-DD' 字符串相差天数（UTC 构造避免夏令时误差）
function rangeSpanDays(start, end) {
  const [sy, sm, sd] = start.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  return Math.round((Date.UTC(ey, em - 1, ed) - Date.UTC(sy, sm - 1, sd)) / 86_400_000);
}

statsBtn.addEventListener('click', enterStats);
statsBackBtn.addEventListener('click', () => {
  destroyStatsCharts();
  showScreen('dashboard');
  statsBtn.focus();
});
document.querySelectorAll('.range-preset').forEach((btn) =>
  btn.addEventListener('click', () => applyPreset(Number(btn.dataset.days))));
rangeStartInput.addEventListener('change', applyCustomRange);
rangeEndInput.addEventListener('change', applyCustomRange);

async function loadStats() {
  const seq = ++statsLoadSeq;
  const range = statsRange;
  if (!statsScreen.classList.contains('hidden')) {
    trendNoteEl.textContent = '加载中…';
  }
  const [usageResult, localResult] = await Promise.allSettled([
    invoke('fetch_usage_stats', range),
    invoke('get_local_stats', range),
  ]);

  // 期间已发起更新的加载、区间已被改写，或已返回看板 → 丢弃过期结果
  if (seq !== statsLoadSeq || range !== statsRange || statsScreen.classList.contains('hidden')) {
    return;
  }

  statsLocal = localResult.status === 'fulfilled' ? localResult.value : null;

  if (usageResult.status === 'fulfilled') {
    statsUsage = usageResult.value;
    statsSource = 'official';
    hideBlockError(trendErrorEl);
    hideBlockError(modelErrorEl);
    renderSummary(statsUsage.summary, 'official');
    renderModelBlock(statsUsage);
  } else {
    statsUsage = null;
    statsSource = 'local_estimate';
    const msg = getErrorMessage(usageResult.reason);
    const authHintText = getErrorCode(usageResult.reason) === 'auth'
      ? '，可在设置页点「使用官网登录获取」重新登录'
      : '';
    showBlockError(trendErrorEl, '官方数据获取失败：' + msg + authHintText + '。趋势与汇总已切换为本地估算。');
    showBlockError(modelErrorEl, '官方数据不可用：' + msg + authHintText);
    renderSummary(statsLocal ? statsLocal.summary : null, 'local_estimate');
    renderModelBlock(null);
  }

  renderTrendChart();
  renderRequestsChart();
  renderRemainingChart();
  updateExportButtons();
}

function renderSummary(summary, source) {
  summaryTitleEl.textContent = source === 'local_estimate'
    ? 'RANGE SUMMARY（本地估算）'
    : 'RANGE SUMMARY';
  const set = (id, text) => { $(id).textContent = text; };
  if (!summary) {
    ['#sum-total-yuan', '#sum-avg-yuan', '#sum-peak', '#sum-days', '#sum-requests']
      .forEach((id) => set(id, '--'));
    return;
  }
  set('#sum-total-yuan', '¥' + summary.total_yuan.toFixed(6));
  set('#sum-avg-yuan', '¥' + summary.avg_yuan.toFixed(6));
  set('#sum-peak', summary.peak_date
    ? '¥' + summary.peak_yuan.toFixed(6) + '（' + summary.peak_date + '）'
    : '--');
  const days = source === 'official' ? summary.days_with_usage : summary.days_with_data;
  set('#sum-days', String(days));
  set('#sum-requests', summary.request_count != null ? String(summary.request_count) : '--');
}

function renderTrendChart() {
  const theme = chartTheme();
  if (statsCharts.trend) { statsCharts.trend.destroy(); statsCharts.trend = null; }

  let labels = [];
  let yuanData = [];
  let tokensData = [];
  let dashed = false;

  if (statsUsage) {
    labels = statsUsage.daily.map((d) => d.date);
    yuanData = statsUsage.daily.map((d) => d.yuan);
    tokensData = statsUsage.daily.map((d) => d.tokens);
    trendNoteEl.textContent = '';
  } else if (statsLocal && statsLocal.daily.length) {
    labels = statsLocal.daily.map((d) => d.date);
    yuanData = statsLocal.daily.map((d) => d.yuan);
    tokensData = statsLocal.daily.map((d) => d.tokens);
    dashed = true;
    trendNoteEl.textContent = '本地估算（快照日末累计值）';
  } else {
    trendNoteEl.textContent = '暂无数据';
  }

  const datasets = [
    { label: '费用 ¥', data: yuanData, yAxisID: 'yYuan', borderColor: theme.accent, borderDash: dashed ? [5, 4] : [], tension: .25, pointRadius: 2, fill: false },
    { label: 'Tokens (M)', data: tokensData, yAxisID: 'yTokens', borderColor: '#7a8a80', borderDash: dashed ? [5, 4] : [], tension: .25, pointRadius: 2, fill: false },
  ];

  // 官方模式下叠加本地对比数据集（默认隐藏，图例点击开启）
  if (statsUsage && statsLocal && statsLocal.daily.length) {
    const localByDate = new Map(statsLocal.daily.map((d) => [d.date, d]));
    datasets.push({
      label: '本地费用 ¥', data: labels.map((date) => localByDate.get(date)?.yuan ?? null),
      yAxisID: 'yYuan', borderColor: 'rgba(44, 107, 75, .55)', borderDash: [3, 3],
      tension: .25, pointRadius: 1, hidden: true, spanGaps: true,
    });
    datasets.push({
      label: '本地 Tokens (M)', data: labels.map((date) => localByDate.get(date)?.tokens ?? null),
      yAxisID: 'yTokens', borderColor: 'rgba(122, 138, 128, .55)', borderDash: [3, 3],
      tension: .25, pointRadius: 1, hidden: true, spanGaps: true,
    });
  }

  statsCharts.trend = new Chart($('#trend-chart'), {
    type: 'line',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      interaction: { mode: 'index', intersect: false },
      scales: {
        x: { ticks: { color: theme.muted, font: theme.font, maxTicksLimit: 8, maxRotation: 0 }, grid: { color: theme.grid } },
        yYuan: { position: 'left', ticks: { color: theme.muted, font: theme.font }, grid: { color: theme.grid }, title: { display: true, text: '¥', color: theme.muted, font: theme.font } },
        yTokens: { position: 'right', ticks: { color: theme.muted, font: theme.font, callback: (value) => (value / 1e6).toFixed(1) + 'M' }, grid: { drawOnChartArea: false }, title: { display: true, text: 'Tokens (M)', color: theme.muted, font: theme.font } },
      },
      plugins: {
        legend: { labels: { color: theme.muted, font: theme.font, boxWidth: 14 } },
        // 仅显示层换算：Tokens 轴以百万（M）为单位，费用轴保持原始数值；导出走 buildCsv/buildExportData，不受影响
        tooltip: {
          callbacks: {
            label: (item) => item.dataset.yAxisID === 'yTokens'
              ? `${item.dataset.label}: ${(item.parsed.y / 1e6).toFixed(2)}M`
              : `${item.dataset.label}: ${item.parsed.y != null ? item.parsed.y.toFixed(6) : '--'}`,
          },
        },
      },
    },
  });
}

const MODEL_PALETTE = ['#2c6b4b', '#7a8a80', '#b08d57', '#5a6460', '#a3544f', '#4f6d7a', '#8b3e3e', '#6b7d5e'];

function renderModelBlock(usage) {
  if (statsCharts.model) { statsCharts.model.destroy(); statsCharts.model = null; }
  modelListEl.innerHTML = '';

  if (!usage || !usage.models.length) {
    modelBasisNoteEl.textContent = usage ? '暂无模型数据' : '';
    return;
  }

  modelBasisNoteEl.textContent = usage.percent_basis === 'tokens'
    ? '占比口径：Tokens（quota 全为 0）'
    : '占比口径：quota';

  const basisValue = (m) => (usage.percent_basis === 'tokens' ? m.tokens : m.yuan);

  statsCharts.model = new Chart($('#model-chart'), {
    type: 'doughnut',
    data: {
      labels: usage.models.map((m) => m.model),
      datasets: [{
        data: usage.models.map(basisValue),
        backgroundColor: usage.models.map((_, i) => MODEL_PALETTE[i % MODEL_PALETTE.length]),
        borderColor: '#e8ece8',
        borderWidth: 1,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '62%',
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            label: (item) => {
              const m = usage.models[item.dataIndex];
              return `${m.model}: ${m.percent.toFixed(1)}%`;
            },
          },
        },
      },
    },
  });

  usage.models.forEach((m) => {
    const li = document.createElement('li');
    const name = document.createElement('span');
    name.className = 'model-name';
    name.textContent = m.model;
    name.title = m.model;
    const nums = document.createElement('span');
    nums.className = 'model-nums';
    nums.textContent = '¥' + m.yuan.toFixed(4) + ' / ' + m.percent.toFixed(1) + '% / ' + m.request_count + ' 次';
    li.append(name, nums);
    modelListEl.appendChild(li);
  });
}

function renderRequestsChart() {
  const theme = chartTheme();
  if (statsCharts.requests) { statsCharts.requests.destroy(); statsCharts.requests = null; }

  const rows = (statsLocal && statsLocal.daily) || [];
  // 无任何有效差分（全为 null，如全新安装或老数据）时整块隐藏
  const block = $('#requests-chart').closest('.stats-block');
  if (!rows.some((d) => d.new_requests != null)) {
    block.classList.add('hidden');
    return;
  }
  block.classList.remove('hidden');

  statsCharts.requests = new Chart($('#requests-chart'), {
    type: 'line',
    data: {
      labels: rows.map((d) => d.date),
      datasets: [{
        label: '新增请求数',
        data: rows.map((d) => d.new_requests), // null 点自动留空
        borderColor: theme.accent,
        tension: .25,
        pointRadius: 2,
        fill: false,
        spanGaps: false, // 缺档日断开，避免误导
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: theme.muted, font: theme.font, maxTicksLimit: 8, maxRotation: 0 }, grid: { color: theme.grid } },
        y: { beginAtZero: true, ticks: { color: theme.muted, font: theme.font, precision: 0 }, grid: { color: theme.grid } },
      },
      plugins: { legend: { display: false } },
    },
  });
}

function renderRemainingChart() {
  const theme = chartTheme();
  if (statsCharts.remaining) { statsCharts.remaining.destroy(); statsCharts.remaining = null; }

  const rows = (statsLocal && statsLocal.daily) || [];
  if (!rows.length) {
    remainingBlock.classList.add('hidden');
    return;
  }
  remainingBlock.classList.remove('hidden');

  statsCharts.remaining = new Chart($('#remaining-chart'), {
    type: 'line',
    data: {
      labels: rows.map((d) => d.date),
      datasets: [{
        label: '剩余额度 ¥',
        data: rows.map((d) => d.remaining),
        borderColor: '#b08d57',
        tension: .25,
        pointRadius: 2,
        fill: false,
        spanGaps: true, // 余额为状态量，缺口连接
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      scales: {
        x: { ticks: { color: theme.muted, font: theme.font, maxTicksLimit: 8, maxRotation: 0 }, grid: { color: theme.grid } },
        y: { ticks: { color: theme.muted, font: theme.font }, grid: { color: theme.grid } },
      },
      plugins: { legend: { display: false } },
    },
  });
}

// ═══ 数据导出（CSV / JSON / XLSX） ═══

function updateExportButtons() {
  const hasData = Boolean(statsUsage || (statsLocal && statsLocal.daily.length));
  [exportCsvBtn, exportJsonBtn, exportXlsxBtn].forEach((btn) => { btn.disabled = !hasData; });
}

// 汇总官方与本地数据为统一导出结构
function buildExportData() {
  const official = statsSource === 'official' && statsUsage;
  const localByDate = new Map((statsLocal && statsLocal.daily || []).map((d) => [d.date, d]));
  const baseDaily = official ? statsUsage.daily : (statsLocal && statsLocal.daily || []);
  return {
    app: 'amax-dashboard',
    exported_at: new Date().toISOString(),
    // 导出格式遵循 spec 保持 snake_case，不随内部驼峰状态改变
    range: { start_date: statsRange.startDate, end_date: statsRange.endDate },
    source: statsSource,
    percent_basis: official ? statsUsage.percent_basis : null,
    summary: official ? statsUsage.summary : (statsLocal ? statsLocal.summary : null),
    daily: baseDaily.map((d) => ({
      date: d.date,
      yuan: d.yuan,
      tokens: d.tokens,
      input_tokens: official ? d.input_tokens : null,
      output_tokens: official ? d.output_tokens : null,
      new_requests: localByDate.has(d.date) ? localByDate.get(d.date).new_requests : null,
      remaining: localByDate.has(d.date) ? localByDate.get(d.date).remaining : null,
    })),
    models: official ? statsUsage.models : [],
  };
}

function exportFileName(ext) {
  return `amax-stats_${statsRange.startDate}_to_${statsRange.endDate}.${ext}`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvEscape(value) {
  const text = value == null ? '' : String(value);
  return /[",\n\r]/.test(text) ? '"' + text.replace(/"/g, '""') + '"' : text;
}

function buildCsv(data) {
  const lines = [];
  lines.push('[区间汇总]');
  lines.push('指标,值');
  if (data.summary) {
    const s = data.summary;
    lines.push(`累计费用(元),${csvEscape(s.total_yuan)}`);
    lines.push(`日均费用(元),${csvEscape(s.avg_yuan)}`);
    lines.push(`单日峰值(元),${csvEscape(s.peak_yuan)}`);
    lines.push(`峰值日期,${csvEscape(s.peak_date)}`);
    lines.push(`累计Tokens,${csvEscape(s.total_tokens)}`);
    if (s.request_count != null) lines.push(`区间总请求数,${csvEscape(s.request_count)}`);
  }
  lines.push(`数据来源,${data.source}`);
  lines.push('');
  lines.push('[每日趋势]');
  lines.push('date,yuan,tokens,input_tokens,output_tokens,new_requests,remaining');
  data.daily.forEach((d) => lines.push(
    [d.date, d.yuan, d.tokens, d.input_tokens, d.output_tokens, d.new_requests, d.remaining]
      .map(csvEscape).join(',')));
  lines.push('');
  lines.push('[模型分布]');
  lines.push('model,yuan,tokens,request_count,percent,percent_basis');
  data.models.forEach((m) => lines.push(
    [m.model, m.yuan, m.tokens, m.request_count, m.percent, data.percent_basis]
      .map(csvEscape).join(',')));
  // BOM（U+FEFF）防 Excel 中文乱码；用 fromCharCode 避免源码中不可见字符
  return String.fromCharCode(0xFEFF) + lines.join('\r\n');
}

exportCsvBtn.addEventListener('click', () => {
  const data = buildExportData();
  downloadBlob(new Blob([buildCsv(data)], { type: 'text/csv;charset=utf-8' }), exportFileName('csv'));
});

exportJsonBtn.addEventListener('click', () => {
  const data = buildExportData();
  downloadBlob(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' }),
    exportFileName('json'));
});

exportXlsxBtn.addEventListener('click', async () => {
  try {
    await ensureXlsxLib();
  } catch (e) {
    showBlockError(modelErrorEl, 'XLSX 库加载失败：' + getErrorMessage(e));
    return;
  }
  const data = buildExportData();
  const wb = XLSX.utils.book_new();

  const summaryRows = [['指标', '值']];
  if (data.summary) {
    const s = data.summary;
    summaryRows.push(['累计费用(元)', s.total_yuan], ['日均费用(元)', s.avg_yuan],
      ['单日峰值(元)', s.peak_yuan], ['峰值日期', s.peak_date], ['累计Tokens', s.total_tokens]);
    if (s.request_count != null) summaryRows.push(['区间总请求数', s.request_count]);
  }
  summaryRows.push(['数据来源', data.source], ['区间起', data.range.start_date], ['区间止', data.range.end_date]);
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summaryRows), '区间汇总');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    data.daily.length ? data.daily : [{ date: '', yuan: '', tokens: '' }]), '每日趋势');

  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(
    data.models.length ? data.models : [{ model: '', yuan: '', tokens: '', request_count: '', percent: '' }]), '模型分布');

  XLSX.writeFile(wb, exportFileName('xlsx'));
});

// ═══ 启动 ═══
async function init() {
  if (!invoke) {
    document.body.innerHTML =
      '<div style="display:flex;align-items:center;justify-content:center;height:100vh;color:#888;font-family:sans-serif">请在 Tauri 环境中运行此应用</div>';
    return;
  }

  await setupEventListener();
  await loadAppVersion();

  try {
    const cfg = await invoke('get_config');
    canReturnToDashboard = false;
    backBtn.classList.add('hidden');
    hasSavedCookie = cfg.has_cookie;
    renderCookieExpiry(cfg);
    if (cfg.has_cookie) {
      await loadDashboard();
    } else {
      /* 首次使用 */
      showScreen('config');
    }
  } catch (e) {
    showScreen('config');
    showConfigError('初始化失败：' + getErrorMessage(e));
  }
}

init();
