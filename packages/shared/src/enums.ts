export const TENANT_ROLES = [
  'OWNER',
  'ADMIN',
  'EDITOR',
  'REVIEWER',
  'OPERATOR',
] as const;
export type TenantRole = (typeof TENANT_ROLES)[number];

export const APPROVAL_STATUSES = [
  'DRAFT',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export const PUBLISH_TASK_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'REJECTED',
  'QUEUED',
  'DISPATCHED',
  'UPLOADING',
  'WAIT_MANUAL_CONFIRM',
  'PUBLISHING',
  'PUBLISHED',
  'LOGIN_EXPIRED',
  'RISK_BLOCKED',
  'FAILED',
] as const;
export type PublishTaskStatus = (typeof PUBLISH_TASK_STATUSES)[number];

/**
 * Transitions that must NEVER be automatically retried because a submission
 * might already have been sent to the platform.
 */
export const NON_RETRYABLE_STATUSES: ReadonlySet<PublishTaskStatus> = new Set([
  'PUBLISHING',
  'PUBLISHED',
  'RISK_BLOCKED',
]);

export const LOGIN_STATUSES = ['ACTIVE', 'EXPIRED', 'RISK_CHECK'] as const;
export type LoginStatus = (typeof LOGIN_STATUSES)[number];

export const EXTENSION_CLIENT_STATUSES = ['ONLINE', 'OFFLINE'] as const;
export type ExtensionClientStatus = (typeof EXTENSION_CLIENT_STATUSES)[number];
