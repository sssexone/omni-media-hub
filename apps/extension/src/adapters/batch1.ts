import type { Platform, TaskDispatchPayload } from '@omni/shared';

const HOST_TO_PLATFORM: Array<{ match: string; platform: Platform; label: string }> = [
  { match: 'xiaohongshu.com', platform: 'XIAOHONGSHU', label: '小红书' },
  { match: 'douyin.com', platform: 'DOUYIN', label: '抖音' },
  { match: 'channels.weixin.qq.com', platform: 'WECHAT_CHANNELS', label: '视频号' },
  { match: 'kuaishou.com', platform: 'KUAISHOU', label: '快手' },
  { match: 'bilibili.com', platform: 'BILIBILI', label: 'B站' },
  { match: 'mp.weixin.qq.com', platform: 'WECHAT_OFFICIAL', label: '微信公众号' },
  { match: 'youtube.com', platform: 'YOUTUBE', label: 'YouTube' },
  { match: 'x.com', platform: 'X', label: 'X (Twitter)' },
  { match: 'instagram.com', platform: 'INSTAGRAM', label: 'Instagram' },
  { match: 'facebook.com', platform: 'FACEBOOK', label: 'Facebook' },
];

export function detectPlatformByHost(hostname: string): { platform: Platform; label: string } | null {
  const found = HOST_TO_PLATFORM.find((item) => hostname.includes(item.match));
  return found ? { platform: found.platform, label: found.label } : null;
}

export function isLoginPage(url: string): boolean {
  const lower = url.toLowerCase();
  return lower.includes('/login') || lower.includes('passport') || lower.includes('signin');
}

export function detectAccountFromDom(): {
  platform: Platform;
  platformLabel: string;
  nickname: string;
  accountUid: string;
  loginStatus: 'ACTIVE' | 'EXPIRED';
} | null {
  const detected = detectPlatformByHost(window.location.hostname);
  if (!detected) return null;

  if (isLoginPage(window.location.href)) {
    return {
      platform: detected.platform,
      platformLabel: detected.label,
      nickname: `${detected.label}未登录账号`,
      accountUid: `${detected.platform.toLowerCase()}_unlogged`,
      loginStatus: 'EXPIRED',
    };
  }

  const candidateSelectors = [
    '.user-name',
    '.account-name',
    '.name-box',
    '.header-entry-mini .nickname',
    '.finder-nickname',
    '[class*="nickname"]',
    '[class*="userName"]',
  ];

  let nickname = '';
  for (const sel of candidateSelectors) {
    const el = document.querySelector<HTMLElement>(sel);
    const text = el?.innerText?.trim();
    if (text && text.length >= 2 && text.length <= 30) {
      nickname = text;
      break;
    }
  }

  if (!nickname) {
    nickname = `${detected.label}已登录账号`;
  }

  const uidSlug = nickname
    .replace(/\s+/g, '_')
    .replace(/[^\w\u4e00-\u9fa5-]/g, '')
    .slice(0, 24);

  return {
    platform: detected.platform,
    platformLabel: detected.label,
    nickname,
    accountUid: `${detected.platform.toLowerCase()}_${uidSlug || Date.now()}`,
    loginStatus: 'ACTIVE',
  };
}

function setNativeInputValue(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  const proto =
    el instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, value);
  } else {
    el.value = value;
  }
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function setEditableContent(el: HTMLElement, value: string) {
  el.focus();
  el.innerText = value;
  el.dispatchEvent(new Event('input', { bubbles: true }));
}

function formatBodyWithTags(body: string, tags: string[]): string {
  const tagLine = tags
    .map((t) => (t.startsWith('#') ? t : `#${t}`))
    .join(' ');
  return tagLine ? `${body}\n\n${tagLine}` : body;
}

export function injectDraftToPage(task: TaskDispatchPayload): {
  filledTitle: boolean;
  filledBody: boolean;
} {
  const fullBody = formatBodyWithTags(task.draft.body, task.draft.tags);
  let filledTitle = false;
  let filledBody = false;

  const titleSelectors: Record<string, string[]> = {
    XIAOHONGSHU: ['input[placeholder*="标题"]', '.c-input_inner'],
    DOUYIN: ['input[placeholder*="标题"]', 'input[placeholder*="作品标题"]'],
    BILIBILI: ['input[placeholder*="标题"]', '.input-val'],
    WECHAT_CHANNELS: ['input[placeholder*="标题"]'],
  };

  const bodySelectors: Record<string, string[]> = {
    XIAOHONGSHU: ['#post-textarea', '.ql-editor', '[contenteditable="true"]'],
    DOUYIN: ['.zone-container[contenteditable="true"]', '[contenteditable="true"]', 'textarea'],
    BILIBILI: ['textarea[placeholder*="简介"]', '.ql-editor', '[contenteditable="true"]'],
    WECHAT_CHANNELS: ['.input-editor[contenteditable="true"]', '[contenteditable="true"]'],
  };

  for (const sel of titleSelectors[task.platform] ?? ['input[placeholder*="标题"]']) {
    const input = document.querySelector<HTMLInputElement>(sel);
    if (input) {
      setNativeInputValue(input, task.draft.title);
      filledTitle = true;
      break;
    }
  }

  for (const sel of bodySelectors[task.platform] ?? ['[contenteditable="true"]', 'textarea']) {
    const el = document.querySelector<HTMLElement>(sel);
    if (el) {
      if (el instanceof HTMLTextAreaElement || el instanceof HTMLInputElement) {
        setNativeInputValue(el, fullBody);
      } else {
        setEditableContent(el, fullBody);
      }
      filledBody = true;
      break;
    }
  }

  showFloatingAssistantBanner(task, filledTitle || filledBody);
  return { filledTitle, filledBody };
}

function showFloatingAssistantBanner(task: TaskDispatchPayload, didFill: boolean) {
  const existing = document.getElementById('omni-media-floating-banner');
  existing?.remove();

  const banner = document.createElement('div');
  banner.id = 'omni-media-floating-banner';
  banner.style.cssText =
    'position:fixed;right:20px;bottom:20px;z-index:2147483647;width:320px;padding:14px 16px;border-radius:14px;background:#0f172a;color:#f8fafc;border:1px solid rgba(56,189,248,0.45);box-shadow:0 16px 40px rgba(0,0,0,0.45);font-family:system-ui,sans-serif;font-size:12px;line-height:1.5;';

  banner.innerHTML = `
    <div style="font-weight:700;font-size:13px;color:#38bdf8;margin-bottom:4px;">羽泰自媒体助手 · 安全半自动模式</div>
    <div style="color:#cbd5e1;margin-bottom:10px;">
      ${didFill ? '已自动填充标题与正文话题，请核对无误后手动点击页面「发布」按钮。' : '已打开创作者后台，请先上传视频/图文素材，再核对文案发布。'}
    </div>
    <div style="display:flex;gap:8px;">
      <button id="omni-btn-confirm" style="flex:1;background:#10b981;color:#fff;border:none;border-radius:8px;padding:7px 10px;font-weight:600;cursor:pointer;">我已发布 · 回传成功</button>
      <button id="omni-btn-close" style="background:#1e293b;color:#cbd5e1;border:1px solid #334155;border-radius:8px;padding:7px 10px;cursor:pointer;">关闭</button>
    </div>
  `;

  document.body.appendChild(banner);

  banner.querySelector('#omni-btn-confirm')?.addEventListener('click', () => {
    chrome.runtime.sendMessage({
      type: 'REPORT_RESULT',
      payload: {
        taskId: task.taskId,
        status: 'PUBLISHED',
        publishedUrl: window.location.href,
      },
    });
    banner.remove();
  });

  banner.querySelector('#omni-btn-close')?.addEventListener('click', () => {
    banner.remove();
  });
}
