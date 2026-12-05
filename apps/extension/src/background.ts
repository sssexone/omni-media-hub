import type { TaskDispatchPayload, TaskResultPayload } from '@omni/shared';

interface StoredConfig {
  apiBaseUrl: string;
  token: string;
  clientKey: string;
  deviceName: string;
}

async function getConfig(): Promise<StoredConfig | null> {
  const data = await chrome.storage.local.get([
    'apiBaseUrl',
    'token',
    'clientKey',
    'deviceName',
  ]);
  if (!data.token || !data.clientKey) return null;
  return {
    apiBaseUrl: (data.apiBaseUrl as string) || 'http://localhost:4000',
    token: data.token as string,
    clientKey: data.clientKey as string,
    deviceName: (data.deviceName as string) || 'Chrome 运营端',
  };
}

async function postApi(path: string, body: unknown) {
  const cfg = await getConfig();
  if (!cfg) return null;
  const res = await fetch(`${cfg.apiBaseUrl.replace(/\/$/, '')}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cfg.token}`,
    },
    body: JSON.stringify(body),
  });
  return res.ok ? res.json() : null;
}

async function dispatchTaskToTab(task: TaskDispatchPayload) {
  await postApi('/api/v1/extension/task-progress', {
    taskId: task.taskId,
    status: 'UPLOADING',
    message: `正在打开 ${task.platform} 创作者后台`,
  });

  const tab = await chrome.tabs.create({ url: task.creatorUrl, active: true });
  if (!tab.id) {
    await postApi('/api/v1/extension/task-result', {
      taskId: task.taskId,
      status: 'FAILED',
      errorCode: 'TAB_CREATE_FAILED',
      errorMessage: '无法打开目标平台标签页',
    });
    return;
  }

  chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
    if (tabId === tab.id && info.status === 'complete') {
      chrome.tabs.onUpdated.removeListener(listener);
      setTimeout(() => {
        chrome.tabs.sendMessage(tabId, { type: 'EXECUTE_PUBLISH', task });
      }, 1500);
    }
  });
}

async function pollHeartbeat(): Promise<{ ok: boolean; dispatched: number }> {
  const cfg = await getConfig();
  if (!cfg) return { ok: false, dispatched: 0 };

  const data = (await postApi('/api/v1/extension/heartbeat', {
    clientKey: cfg.clientKey,
    deviceName: cfg.deviceName,
  })) as { ok?: boolean; tasks?: TaskDispatchPayload[] } | null;

  const tasks = data?.tasks ?? [];
  for (const task of tasks) {
    await dispatchTaskToTab(task);
  }
  return { ok: Boolean(data?.ok), dispatched: tasks.length };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'POLL_NOW') {
    void pollHeartbeat().then(sendResponse);
    return true;
  }
  if (message?.type === 'REPORT_RESULT') {
    void postApi('/api/v1/extension/task-result', message.payload as TaskResultPayload).then(() =>
      sendResponse({ ok: true }),
    );
    return true;
  }
  return false;
});

chrome.alarms.create('omni-heartbeat', { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'omni-heartbeat') {
    void pollHeartbeat();
  }
});
