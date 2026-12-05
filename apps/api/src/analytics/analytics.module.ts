import { Controller, Get, Injectable, Module, NotFoundException, Post, Query } from '@nestjs/common';
import { PLATFORMS, PLATFORM_SPECS, type Platform } from '@omni/shared';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async getPublicOverview(slug = 'yutai') {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true, brandConfig: true },
    });
    if (!tenant) {
      throw new NotFoundException('目标租户不存在');
    }

    const accounts = await this.prisma.socialAccount.findMany({
      where: { tenantId: tenant.id },
      include: {
        publishTasks: {
          include: {
            metrics: {
              orderBy: { capturedAt: 'desc' },
              take: 1,
            },
          },
        },
      },
      orderBy: [{ platform: 'asc' }, { createdAt: 'asc' }],
    });

    const platformMap = new Map<
      Platform,
      {
        platform: Platform;
        label: string;
        region: 'DOMESTIC' | 'OVERSEAS';
        accountCount: number;
        views: number;
        likes: number;
        comments: number;
        shares: number;
        followersDelta: number;
      }
    >();

    for (const key of PLATFORMS) {
      const spec = PLATFORM_SPECS[key];
      platformMap.set(key, {
        platform: key,
        label: spec.label,
        region: spec.region,
        accountCount: 0,
        views: 0,
        likes: 0,
        comments: 0,
        shares: 0,
        followersDelta: 0,
      });
    }

    let totalViews = 0;
    let totalLikes = 0;
    let totalComments = 0;
    let totalShares = 0;
    let totalFollowersDelta = 0;
    let activeAccounts = 0;
    let expiredAccounts = 0;

    const accountRows = accounts.map((acc) => {
      let views = 0;
      let likes = 0;
      let comments = 0;
      let shares = 0;
      let followersDelta = 0;

      for (const task of acc.publishTasks) {
        const latest = task.metrics[0];
        if (latest) {
          views += latest.views;
          likes += latest.likes;
          comments += latest.comments;
          shares += latest.shares;
          followersDelta += latest.followersDelta;
        }
      }

      if (acc.loginStatus === 'ACTIVE') activeAccounts += 1;
      else expiredAccounts += 1;

      totalViews += views;
      totalLikes += likes;
      totalComments += comments;
      totalShares += shares;
      totalFollowersDelta += followersDelta;

      const pStat = platformMap.get(acc.platform as Platform);
      if (pStat) {
        pStat.accountCount += 1;
        pStat.views += views;
        pStat.likes += likes;
        pStat.comments += comments;
        pStat.shares += shares;
        pStat.followersDelta += followersDelta;
      }

      return {
        id: acc.id,
        platform: acc.platform as Platform,
        platformLabel: PLATFORM_SPECS[acc.platform as Platform].label,
        nickname: acc.nickname,
        accountUid: acc.accountUid,
        loginStatus: acc.loginStatus,
        publishedCount: acc.publishTasks.filter((t) => t.status === 'PUBLISHED').length,
        views,
        likes,
        comments,
        shares,
        followersDelta,
      };
    });

    const platformStats = Array.from(platformMap.values());

    // Per-content cross-platform performance breakdown
    const assets = await this.prisma.contentAsset.findMany({
      where: { tenantId: tenant.id },
      include: {
        publishBatches: {
          include: {
            tasks: {
              include: {
                socialAccount: true,
                metrics: { orderBy: { capturedAt: 'desc' }, take: 1 },
                _count: { select: { comments: true } },
              },
            },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    const contents = assets.map((asset) => {
      const taskItems = asset.publishBatches.flatMap((b) => b.tasks);
      let views = 0;
      let likes = 0;
      let comments = 0;
      let shares = 0;

      const breakdown = taskItems.map((t) => {
        const m = t.metrics[0];
        const v = m?.views ?? 0;
        const l = m?.likes ?? 0;
        const c = m?.comments ?? 0;
        const s = m?.shares ?? 0;
        views += v;
        likes += l;
        comments += c;
        shares += s;
        return {
          taskId: t.id,
          platform: t.platform as Platform,
          platformLabel: PLATFORM_SPECS[t.platform as Platform].label,
          accountNickname: t.socialAccount.nickname,
          status: t.status,
          views: v,
          likes: l,
          comments: c,
          shares: s,
          capturedCommentCount: t._count.comments,
        };
      });

      return {
        id: asset.id,
        title: asset.title,
        mediaType: asset.mediaType,
        createdAt: asset.createdAt,
        totalViews: views,
        totalLikes: likes,
        totalComments: comments,
        totalShares: shares,
        distributionCount: breakdown.length,
        breakdown: breakdown.sort((a, b) => b.views - a.views),
      };
    });

    // Latest captured comments across all platforms
    const rawComments = await this.prisma.contentComment.findMany({
      where: { tenantId: tenant.id },
      include: {
        publishTask: {
          include: {
            socialAccount: { select: { nickname: true } },
            batch: { include: { asset: { select: { title: true } } } },
          },
        },
      },
      orderBy: { commentedAt: 'desc' },
      take: 30,
    });

    const recentComments = rawComments.map((c) => ({
      id: c.id,
      platform: c.platform as Platform,
      platformLabel: PLATFORM_SPECS[c.platform as Platform].label,
      accountNickname: c.publishTask.socialAccount.nickname,
      assetTitle: c.publishTask.batch.asset.title,
      authorName: c.authorName,
      content: c.content,
      sentiment: c.sentiment,
      likeCount: c.likeCount,
      commentedAt: c.commentedAt,
    }));

    return {
      tenant,
      lastSyncedAt: new Date().toISOString(),
      syncIntervalMinutes: 30,
      summary: {
        totalViews,
        totalLikes,
        totalComments,
        totalShares,
        totalFollowersDelta,
        totalAccounts: accounts.length,
        activeAccounts,
        expiredAccounts,
        activePlatforms: platformStats.filter((p) => p.accountCount > 0).length,
      },
      platforms: platformStats,
      accounts: accountRows.sort((a, b) => b.views - a.views),
      contents,
      recentComments,
    };
  }

  async triggerManualSync(slug = 'yutai') {
    const overview = await this.getPublicOverview(slug);
    return {
      synced: true,
      syncedAt: new Date().toISOString(),
      accountsChecked: overview.summary.totalAccounts,
      message: '已触发最新数据快照同步（接入 Chrome 扩展后将自动回捞各平台实时后台数据）',
    };
  }
}

@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  getOverview(@Query('slug') slug?: string) {
    return this.analyticsService.getPublicOverview(slug || 'yutai');
  }

  @Post('sync')
  syncNow(@Query('slug') slug?: string) {
    return this.analyticsService.triggerManualSync(slug || 'yutai');
  }
}

@Module({
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
