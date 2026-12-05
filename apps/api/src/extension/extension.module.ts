import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Module,
  NotFoundException,
  Post,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { LoginStatus, Platform, TaskProgressPayload, TaskResultPayload } from '@omni/shared';
import { PrismaService } from '../prisma/prisma.module';
import { PublishModule } from '../publish/publish.module';
import { PublishService } from '../publish/publish.service';
import { CurrentUser, type AuthContext } from '../auth/auth.decorators';
import { JwtAuthGuard } from '../auth/auth.guards';

@Controller('extension')
export class ExtensionController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly publishService: PublishService,
  ) {}

  /**
   * Public download endpoint for internal-pilot / private-deployment Chrome Extension (.zip)
   */
  @Get('download')
  downloadZip(@Res() res: Response) {
    const zipPath = join(
      process.cwd(),
      '..',
      'extension',
      'release',
      'omni-extension.zip',
    );
    if (!existsSync(zipPath)) {
      throw new NotFoundException('插件安装包尚未构建，请先执行 pnpm --filter @omni/extension build');
    }
    res.download(zipPath, 'yutai-omni-extension.zip');
  }

  @UseGuards(JwtAuthGuard)
  @Post('heartbeat')
  async heartbeat(
    @CurrentUser() user: AuthContext,
    @Body() body: { clientKey: string; deviceName?: string },
  ) {
    if (!body.clientKey?.trim()) {
      throw new BadRequestException('缺少 clientKey');
    }

    await this.prisma.extensionClient.upsert({
      where: { clientKey: body.clientKey },
      update: {
        status: 'ONLINE',
        deviceName: body.deviceName || 'Chrome Extension',
        lastHeartbeatAt: new Date(),
      },
      create: {
        tenantId: user.tenantId,
        memberId: user.memberId,
        clientKey: body.clientKey,
        deviceName: body.deviceName || 'Chrome Extension',
        status: 'ONLINE',
        lastHeartbeatAt: new Date(),
      },
    });

    const tasks = await this.publishService.claimQueuedTasksForClient(
      user.tenantId,
      body.clientKey,
    );

    return {
      ok: true,
      serverTime: new Date().toISOString(),
      tasks,
    };
  }

  @UseGuards(JwtAuthGuard)
  @Post('sync-account')
  async syncAccount(
    @CurrentUser() user: AuthContext,
    @Body()
    body: {
      clientKey: string;
      deviceName?: string;
      platform: Platform;
      accountUid: string;
      nickname: string;
      loginStatus?: LoginStatus;
    },
  ) {
    if (!body.clientKey || !body.platform || !body.accountUid || !body.nickname) {
      throw new BadRequestException('账号同步参数不完整');
    }

    const client = await this.prisma.extensionClient.upsert({
      where: { clientKey: body.clientKey },
      update: {
        status: 'ONLINE',
        deviceName: body.deviceName || 'Chrome Extension',
        lastHeartbeatAt: new Date(),
      },
      create: {
        tenantId: user.tenantId,
        memberId: user.memberId,
        clientKey: body.clientKey,
        deviceName: body.deviceName || 'Chrome Extension',
        status: 'ONLINE',
        lastHeartbeatAt: new Date(),
      },
    });

    const account = await this.prisma.socialAccount.upsert({
      where: {
        tenantId_platform_accountUid: {
          tenantId: user.tenantId,
          platform: body.platform,
          accountUid: body.accountUid.trim(),
        },
      },
      update: {
        nickname: body.nickname.trim(),
        boundClientId: client.id,
        loginStatus: body.loginStatus ?? 'ACTIVE',
        lastCheckedAt: new Date(),
      },
      create: {
        tenantId: user.tenantId,
        platform: body.platform,
        accountUid: body.accountUid.trim(),
        nickname: body.nickname.trim(),
        boundClientId: client.id,
        loginStatus: body.loginStatus ?? 'ACTIVE',
        lastCheckedAt: new Date(),
      },
    });

    return { ok: true, account };
  }

  @UseGuards(JwtAuthGuard)
  @Post('task-progress')
  async taskProgress(@Body() payload: TaskProgressPayload) {
    await this.publishService.reportProgress(payload);
    return { ok: true };
  }

  @UseGuards(JwtAuthGuard)
  @Post('task-result')
  async taskResult(@Body() payload: TaskResultPayload) {
    await this.publishService.reportResult(payload);
    return { ok: true };
  }

  @UseGuards(JwtAuthGuard)
  @Post('sync-comments')
  async syncComments(
    @CurrentUser() user: AuthContext,
    @Body()
    body: {
      publishTaskId: string;
      platform: Platform;
      comments: Array<{
        externalCommentId: string;
        authorName: string;
        content: string;
        likeCount?: number;
        commentedAt?: string;
      }>;
    },
  ) {
    if (!body.publishTaskId || !Array.isArray(body.comments)) {
      throw new BadRequestException('评论同步参数不完整');
    }

    let syncedCount = 0;
    for (const item of body.comments) {
      const text = item.content ?? '';
      const sentiment = /报价|价格|怎么买|合作|联系|部署|演示|咨询/.test(text)
        ? 'HIGH_INTENT'
        : /卡顿|报错|太贵|不好|停机|差评|失望/.test(text)
          ? 'NEGATIVE'
          : /棒|支持|三连|收藏|厉害|干货|优秀/.test(text)
            ? 'POSITIVE'
            : 'NEUTRAL';

      await this.prisma.contentComment.upsert({
        where: {
          publishTaskId_externalCommentId: {
            publishTaskId: body.publishTaskId,
            externalCommentId: item.externalCommentId,
          },
        },
        update: {
          content: text,
          likeCount: item.likeCount ?? 0,
          sentiment,
        },
        create: {
          tenantId: user.tenantId,
          publishTaskId: body.publishTaskId,
          platform: body.platform,
          externalCommentId: item.externalCommentId,
          authorName: item.authorName,
          content: text,
          likeCount: item.likeCount ?? 0,
          sentiment,
          commentedAt: item.commentedAt ? new Date(item.commentedAt) : new Date(),
        },
      });
      syncedCount += 1;
    }

    return { ok: true, syncedCount };
  }
}

@Module({
  imports: [PublishModule],
  controllers: [ExtensionController],
})
export class ExtensionModule {}
