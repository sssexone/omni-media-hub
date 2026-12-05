const loginCard = document.getElementById('login-card')!;
const actionCard = document.getElementById('action-card')!;
const connBadge = document.getElementById('conn-badge')!;
const userInfoEl = document.getElementById('user-info')!;
const statusMsg = document.getElementById('status-msg')!;

const apiUrlInput = document.getElementById('api-url') as HTMLInputElement;
const tenantSlugInput = document.getElementById('tenant-slug') as HTMLInputElement;
const emailInput = document.getElementById('email') as HTMLInputElement;
const passwordInput = document.getElementById('password') as HTMLInputElement;

function setStatus(msg: string) {
  statusMsg.textContent = msg;
}

async function refreshUI() {
  const data = await chrome.storage.local.get(['token', 'userName', 'userRole', 'apiBaseUrl']);
  if (data.token) {
    loginCard.classList.add('hidden');
    actionCard.classList.remove('hidden');
    connBadge.textContent = '已连接';
    userInfoEl.textContent = `当前员工：${data.userName || '运营'} (${data.userRole || 'OPERATOR'})`;
  } else {
    loginCard.classList.remove('hidden');
    actionCard.classList.add('hidden');
    connBadge.textContent = '未绑定';
  }
}

document.getElementById('btn-login')?.addEventListener('click', async () => {
  const apiBaseUrl = apiUrlInput.value.trim().replace(/\/$/, '');
  const tenantSlug = tenantSlugInput.value.trim() || 'yutai';
  const email = emailInput.value.trim();
  const password = passwordInput.value;

  setStatus('正在连接工作台...');
  try {
    const res = await fetch(`${apiBaseUrl}/api/v1/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, tenantSlug }),
    });
    const data = await res.json();
    if (!res.ok) {
      setStatus(data.message || '登录失败');
      return;
    }

    const existing = await chrome.storage.local.get(['clientKey']);
    const clientKey =
      (existing.clientKey as string) ||
      `chrome_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    await chrome.storage.local.set({
      apiBaseUrl,
      token: data.accessToken,
      userName: data.user.name,
      userRole: data.user.role,
      clientKey,
      deviceName: `${data.user.name}的Chrome`,
    });

    await refreshUI();
    setStatus('绑定成功！打开任意平台创作者后台即可一键同步账号。');
  } catch {
    setStatus('连接失败，请确认工作台后端 (http://localhost:4000) 已启动。');
  }
});

document.getElementById('btn-sync-account')?.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) {
    setStatus('未检测到活动标签页');
    return;
  }

  setStatus('正在识别当前页面的平台账号...');
  try {
    const resp = await chrome.tabs.sendMessage(tab.id, { type: 'DETECT_ACCOUNT' });
    if (!resp?.ok || !resp.account) {
      setStatus('当前页面不是支持的 10 大平台创作者后台，请先打开小红书/抖音/B站/视频号后台。');
      return;
    }

    const store = await chrome.storage.local.get(['apiBaseUrl', 'token', 'clientKey', 'deviceName']);
    const res = await fetch(`${store.apiBaseUrl}/api/v1/extension/sync-account`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${store.token}`,
      },
      body: JSON.stringify({
        clientKey: store.clientKey,
        deviceName: store.deviceName,
        platform: resp.account.platform,
        accountUid: resp.account.accountUid,
        nickname: resp.account.nickname,
        loginStatus: resp.account.loginStatus,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setStatus(
        `同步成功！已绑定 ${resp.account.platformLabel} 账号「${resp.account.nickname}」到羽泰矩阵。`,
      );
    } else {
      setStatus(data.message || '同步失败');
    }
  } catch {
    setStatus('无法读取当前页面，请刷新该平台创作者后台后再试。');
  }
});

document.getElementById('btn-poll')?.addEventListener('click', () => {
  setStatus('正在拉取待发布任务...');
  chrome.runtime.sendMessage({ type: 'POLL_NOW' }, (resp) => {
    if (resp?.ok) {
      setStatus(
        resp.dispatched > 0
          ? `已认领并打开 ${resp.dispatched} 条待发布任务！`
          : '当前暂无待发布的已审批任务。',
      );
    } else {
      setStatus('检查失败，请确认后端运行中。');
    }
  });
});

document.getElementById('btn-logout')?.addEventListener('click', async () => {
  await chrome.storage.local.remove(['token', 'userName', 'userRole']);
  await refreshUI();
  setStatus('已退出绑定。');
});

void refreshUI();
