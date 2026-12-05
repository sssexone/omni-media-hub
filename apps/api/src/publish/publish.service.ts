import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import {
  NON_RETRYABLE_STATUSES,
  PLATFORM_SPECS,
  type Platform,
  type PublishTaskStatus,
  type TaskDispatchPayload,
  type TaskProgressPayload,
  type TaskResultPayload,
} from '@omni/shared';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class PublishService {
  constructor(private readonly prisma: PrismaService) {}

  private buildIdempotencyKey(
    tenantId: string,
    assetId: string,
    socialAccountId: string,
    platform: Platform,
  ): string {
    return createHash('sha256')
      .update(`${tenantId}:${assetId}:${socialAccountId}:${platform}`)
      .digest('hex');
  }

  listTasks(tenantId: string) {
    return this.prisma.publishTask.findMany({
      where: { tenantId },
      include: {
        draft: true,
        socialAccount: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  listAccounts(tenantId: string) {
    return this.prisma.socialAccount.findMany({
      where: { tenantId },
      include: { boundClient: true },
      orderBy: [{ platform: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async createAccount(
    tenantId: string,
    input: { platform: Platform; nickname: string; accountUid: string },
  ) {
    if (!input.nickname?.trim() || !input.accountUid?.trim()) {
      throw new BadRequestException('账号昵称与账号 UID 不能为空');
    }
    const existing = await this.prisma.socialAccount.findUnique({
      where: {
        tenantId_platform_accountUid: {
          tenantId,
          platform: input.platform,
          accountUid: input.accountUid.trim(),
        },
      },
    });
    if (existing) {
      throw new ConflictException('该平台下已存在相同 UID 的账号');
    }

    return this.prisma.socialAccount.create({
      data: {
        tenantId,
        platform: input.platform,
        nickname: input.nickname.trim(),
        accountUid: input.accountUid.trim(),
        loginStatus: 'ACTIVE',
      },
    });
  }

  async deleteAccount(tenantId: string, accountId: string) {
    const account = await this.prisma.socialAccount.findFirst({
      where: { id: accountId, tenantId },
    });
    if (!account) {
      throw new NotFoundException('目标账号不存在');
    }
    await this.prisma.socialAccount.delete({ where: { id: account.id } });
    return { deleted: true, id: account.id };
  }

  async createBatch(
    tenantId: string,
    memberId: string,
    input: {
      assetId: string;
      socialAccountIds: string[];
      scheduledAt?: string;
    },
  ) {
    const asset = await this.prisma.contentAsset.findFirst({
      where: { id: input.assetId, tenantId },
      include: { platformDrafts: true },
    });
    if (!asset) {
      throw new NotFoundException('内容资产不存在');
    }

    const accounts = await this.prisma.socialAccount.findMany({
      where: { id: { in: input.socialAccountIds }, tenantId },
    });
    if (accounts.length === 0) {
      throw new BadRequestException('请至少选择一个有效的目标账号');
    }

    const approved = await this.prisma.approvalInstance.findFirst({
      where: { tenantId, assetId: asset.id, status: 'APPROVED' },
    });
    const initialStatus: PublishTaskStatus = approved ? 'QUEUED' : 'PENDING_APPROVAL';

    const batch = await this.prisma.publishBatch.create({
      data: {
        tenantId,
        assetId: asset.id,
        createdById: memberId,
        scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
      },
    });

    const createdTasks = [];
    for (const account of accounts) {
      const draft = asset.platformDrafts.find(
        (d: { platform: string }) => d.platform === account.platform,
      );
      if (!draft) {
        throw new BadRequestException(
          `平台 ${account.platform} 尚未配置适配文案草稿`,
        );
      }

      const idempotencyKey = this.buildIdempotencyKey(
        tenantId,
        asset.id,
        account.id,
        account.platform as Platform,
      );

      const existing = await this.prisma.publishTask.findUnique({
        where: { idempotencyKey },
      });
      if (existing) {
        throw new ConflictException(
          `防重拦截：内容已针对账号 ${account.nickname} (${account.platform}) 创建过发布任务`,
        );
      }

      const task = await this.prisma.publishTask.create({
        data: {
          tenantId,
          batchId: batch.id,
          draftId: draft.id,
          socialAccountId: account.id,
          platform: account.platform,
          idempotencyKey,
          status: initialStatus,
          scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : null,
        },
      });
      createdTasks.push(task);
    }

    return { batch, tasks: createdTasks };
  }

  async claimQueuedTasksForClient(
    tenantId: string,
    clientKey: string,
  ): Promise<TaskDispatchPayload[]> {
    const client = await this.prisma.extensionClient.findFirst({
      where: { tenantId, clientKey },
    });
    if (!client) return [];

    const tasks = await this.prisma.publishTask.findMany({
      where: {
        tenantId,
        status: 'QUEUED',
        socialAccount: { boundClientId: client.id },
        OR: [{ scheduledAt: null }, { scheduledAt: { lte: new Date() } }],
      },
      include: {
        draft: { include: { asset: true } },
        socialAccount: true,
      },
      take: 5,
    });

    const dispatches: TaskDispatchPayload[] = [];
    for (const task of tasks) {
      const updated = await this.prisma.publishTask.updateMany({
        where: { id: task.id, status: 'QUEUED' },
        data: { status: 'DISPATCHED', startedAt: new Date() },
      });
      if (updated.count === 0) continue;

      const platform = task.platform as Platform;
      const spec = PLATFORM_SPECS[platform];
      dispatches.push({
        taskId: task.id,
        tenantId: task.tenantId,
        platform,
        publishMode: spec.defaultPublishMode,
        socialAccountId: task.socialAccountId,
        accountUid: task.socialAccount.accountUid,
        creatorUrl: spec.creatorUrl,
        draft: {
          title: task.draft.title,
          body: task.draft.body,
          tags: (task.draft.tags as string[]) ?? [],
          coverUrl: task.draft.coverUrl,
          mediaUrls: (task.draft.asset.mediaFiles as string[]) ?? [],
          extraParams: (task.draft.extraParams as Record<string, unknown>) ?? {},
        },
      });
    }
    return dispatches;
  }

  async reportProgress(payload: TaskProgressPayload) {
    return this.prisma.publishTask.update({
      where: { id: payload.taskId },
      data: { status: payload.status },
    });
  }

  async reportResult(payload: TaskResultPayload) {
    const task = await this.prisma.publishTask.findUnique({
      where: { id: payload.taskId },
    });
    if (!task) return null;

    if (payload.status === 'LOGIN_EXPIRED') {
      await this.prisma.socialAccount.update({
        where: { id: task.socialAccountId },
        data: { loginStatus: 'EXPIRED', lastCheckedAt: new Date() },
      });
    }

    return this.prisma.publishTask.update({
      where: { id: task.id },
      data: {
        status: payload.status,
        publishedUrl: payload.publishedUrl,
        publishedAt: payload.status === 'PUBLISHED' ? new Date() : null,
        errorCode: payload.errorCode,
        errorMessage: payload.errorMessage,
      },
    });
  }

  async retryTask(tenantId: string, taskId: string) {
    const task = await this.prisma.publishTask.findFirst({
      where: { id: taskId, tenantId },
    });
    if (!task) {
      throw new NotFoundException('发布任务不存在');
    }
    if (NON_RETRYABLE_STATUSES.has(task.status as PublishTaskStatus)) {
      throw new BadRequestException(
        `当前状态 ${task.status} 禁止自动重试，请人工核对平台发布结果以防重复`,
      );
    }

    return this.prisma.publishTask.update({
      where: { id: task.id },
      data: {
        status: 'QUEUED',
        retryCount: { increment: 1 },
        errorCode: null,
        errorMessage: null,
      },
    });
  }
}
