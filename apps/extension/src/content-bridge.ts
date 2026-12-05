import type { TaskDispatchPayload } from '@omni/shared';
import {
  detectAccountFromDom,
  injectDraftToPage,
  isLoginPage,
} from './adapters/batch1';

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === 'DETECT_ACCOUNT') {
    const account = detectAccountFromDom();
    sendResponse({ ok: Boolean(account), account });
    return true;
  }

  if (message?.type === 'EXECUTE_PUBLISH') {
    const task = message.task as TaskDispatchPayload;
    if (isLoginPage(window.location.href)) {
      chrome.runtime.sendMessage({
        type: 'REPORT_RESULT',
        payload: {
          taskId: task.taskId,
          status: 'LOGIN_EXPIRED',
          errorCode: 'SESSION_EXPIRED',
          errorMessage: '检测到平台登录态已失效，请重新扫码登录',
        },
      });
      sendResponse({ ok: false, reason: 'LOGIN_EXPIRED' });
      return true;
    }

    const result = injectDraftToPage(task);
    sendResponse({ ok: true, result });
    return true;
  }

  return false;
});
