import type { Platform, PublishMode } from './platforms.js';
import type { LoginStatus, PublishTaskStatus } from './enums.js';

export interface TaskDispatchPayload {
  taskId: string;
  tenantId: string;
  platform: Platform;
  publishMode: PublishMode;
  socialAccountId: string;
  accountUid: string;
  creatorUrl: string;
  draft: {
    title: string;
    body: string;
    tags: string[];
    coverUrl?: string | null;
    mediaUrls: string[];
    extraParams?: Record<string, unknown>;
  };
}

export interface TaskProgressPayload {
  taskId: string;
  status: Extract<
    PublishTaskStatus,
    'UPLOADING' | 'WAIT_MANUAL_CONFIRM' | 'PUBLISHING'
  >;
  progressPercent?: number;
  message?: string;
}

export interface TaskResultPayload {
  taskId: string;
  status: Extract<
    PublishTaskStatus,
    'PUBLISHED' | 'LOGIN_EXPIRED' | 'RISK_BLOCKED' | 'FAILED'
  >;
  publishedUrl?: string;
  errorCode?: string;
  errorMessage?: string;
}

export interface AccountProbeResult {
  socialAccountId: string;
  platform: Platform;
  loginStatus: LoginStatus;
  checkedAt: string;
}
