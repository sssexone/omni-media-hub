import { PrismaClient, type Platform } from '@prisma/client';
import { createHash } from 'node:crypto';

const prisma = new PrismaClient();

function hashPassword(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

async function seedTenant(slug: string, name: string, appName: string, primaryColor: string) {
  const tenant = await prisma.tenant.upsert({
    where: { slug },
    update: {
      name,
      brandConfig: {
        appName,
        primaryColor,
        logoUrl: '',
        copyright: `${name} · 企业自媒体中控平台`,
      },
    },
    create: {
      name,
      slug,
      brandConfig: {
        appName,
        primaryColor,
        logoUrl: '',
        copyright: `${name} · 企业自媒体中控平台`,
      },
    },
  });

  await prisma.tenantConfig.upsert({
    where: { tenantId: tenant.id },
    update: {},
    create: {
      tenantId: tenant.id,
      aiProviderConfig: {
        baseUrl: process.env.AI_BASE_URL ?? 'https://api.openai.com/v1',
        model: process.env.AI_MODEL ?? 'gpt-4o-mini',
        videoEndpoint: process.env.AI_VIDEO_BASE_URL ?? '',
      },
      storageConfig: {
        provider: 'local',
        bucket: process.env.S3_BUCKET ?? 'omni-media-assets',
      },
      notifyWebhooks: {},
    },
  });

  const existingWorkflow = await prisma.approvalWorkflow.findFirst({
    where: { tenantId: tenant.id, isDefault: true },
  });
  if (!existingWorkflow) {
    await prisma.approvalWorkflow.create({
      data: {
        tenantId: tenant.id,
        name: '标准内容发布审批流（一级审核）',
        isDefault: true,
        steps: [{ step: 1, role: 'REVIEWER', mode: 'ANY' }],
      },
    });
  }

  return tenant;
}

async function main() {
  await seedTenant('default', '默认企业工作台', 'OmniMedia Hub', '#2563eb');
  const yutai = await seedTenant(
    'yutai',
    '羽泰企业自媒体',
    '羽泰企业自媒体工作台',
    '#0f4c81',
  );

  // 1. 羽泰组织部门
  const prDept = await prisma.department.upsert({
    where: { id: 'dept-yutai-pr' },
    update: {},
    create: { id: 'dept-yutai-pr', tenantId: yutai.id, name: '品牌公关部' },
  });
  const mediaDept = await prisma.department.upsert({
    where: { id: 'dept-yutai-media' },
    update: {},
    create: { id: 'dept-yutai-media', tenantId: yutai.id, name: '新媒体运营部' },
  });

  // 2. 羽泰样板角色账号 (密码统一为 Yutai@123456)
  const pilotUsers = [
    {
      email: 'admin@yutai.local',
      name: '羽泰管理员',
      role: 'OWNER' as const,
      departmentId: prDept.id,
    },
    {
      email: 'reviewer@yutai.local',
      name: '羽泰品牌审核员',
      role: 'REVIEWER' as const,
      departmentId: prDept.id,
    },
    {
      email: 'operator@yutai.local',
      name: '羽泰新媒体运营',
      role: 'OPERATOR' as const,
      departmentId: mediaDept.id,
    },
  ];

  let operatorMemberId = '';
  for (const item of pilotUsers) {
    const user = await prisma.user.upsert({
      where: { email: item.email },
      update: { name: item.name },
      create: {
        email: item.email,
        name: item.name,
        passwordHash: hashPassword('Yutai@123456'),
      },
    });
    const member = await prisma.tenantMember.upsert({
      where: { tenantId_userId: { tenantId: yutai.id, userId: user.id } },
      update: { role: item.role, departmentId: item.departmentId },
      create: {
        tenantId: yutai.id,
        userId: user.id,
        role: item.role,
        departmentId: item.departmentId,
      },
    });
    if (item.role === 'OPERATOR') {
      operatorMemberId = member.id;
    }
  }

  // 3. 羽泰多账号矩阵（示例：小红书 6 个矩阵号 + 抖音 3 个 + 视频号 2 个 + B站 2 个 + 海外 2 个）
  const matrixAccounts: Array<{
    platform: Platform;
    accountUid: string;
    nickname: string;
    loginStatus: 'ACTIVE' | 'EXPIRED';
    metrics: { views: number; likes: number; comments: number; shares: number; followersDelta: number };
  }> = [
    { platform: 'XIAOHONGSHU', accountUid: 'yutai_xhs_01', nickname: '羽泰官方旗舰号', loginStatus: 'ACTIVE', metrics: { views: 128400, likes: 6820, comments: 412, shares: 930, followersDelta: 1240 } },
    { platform: 'XIAOHONGSHU', accountUid: 'yutai_xhs_02', nickname: '羽泰智造实验室', loginStatus: 'ACTIVE', metrics: { views: 84200, likes: 4310, comments: 289, shares: 615, followersDelta: 780 } },
    { platform: 'XIAOHONGSHU', accountUid: 'yutai_xhs_03', nickname: '羽泰产品经理阿哲', loginStatus: 'ACTIVE', metrics: { views: 63500, likes: 3190, comments: 204, shares: 410, followersDelta: 560 } },
    { platform: 'XIAOHONGSHU', accountUid: 'yutai_xhs_04', nickname: '羽泰客户案例精选', loginStatus: 'ACTIVE', metrics: { views: 41900, likes: 1920, comments: 118, shares: 340, followersDelta: 320 } },
    { platform: 'XIAOHONGSHU', accountUid: 'yutai_xhs_05', nickname: '羽泰探厂日记', loginStatus: 'EXPIRED', metrics: { views: 29800, likes: 1450, comments: 95, shares: 210, followersDelta: 215 } },
    { platform: 'XIAOHONGSHU', accountUid: 'yutai_xhs_06', nickname: '羽泰设计美学馆', loginStatus: 'ACTIVE', metrics: { views: 52100, likes: 2840, comments: 164, shares: 495, followersDelta: 490 } },
    { platform: 'DOUYIN', accountUid: 'yutai_dy_01', nickname: '羽泰官方抖音', loginStatus: 'ACTIVE', metrics: { views: 356000, likes: 18400, comments: 1260, shares: 3420, followersDelta: 3180 } },
    { platform: 'DOUYIN', accountUid: 'yutai_dy_02', nickname: '羽泰工厂直击', loginStatus: 'ACTIVE', metrics: { views: 192000, likes: 9200, comments: 640, shares: 1580, followersDelta: 1420 } },
    { platform: 'DOUYIN', accountUid: 'yutai_dy_03', nickname: '羽泰技术干货', loginStatus: 'ACTIVE', metrics: { views: 114000, likes: 5600, comments: 390, shares: 870, followersDelta: 890 } },
    { platform: 'WECHAT_CHANNELS', accountUid: 'yutai_wx_01', nickname: '羽泰视界', loginStatus: 'ACTIVE', metrics: { views: 148000, likes: 7100, comments: 480, shares: 2910, followersDelta: 1150 } },
    { platform: 'WECHAT_CHANNELS', accountUid: 'yutai_wx_02', nickname: '羽泰企业服务号', loginStatus: 'ACTIVE', metrics: { views: 67000, likes: 3120, comments: 215, shares: 1120, followersDelta: 510 } },
    { platform: 'BILIBILI', accountUid: 'yutai_bili_01', nickname: '羽泰官方频道', loginStatus: 'ACTIVE', metrics: { views: 96500, likes: 6200, comments: 530, shares: 1180, followersDelta: 940 } },
    { platform: 'BILIBILI', accountUid: 'yutai_bili_02', nickname: '羽泰极客工坊', loginStatus: 'ACTIVE', metrics: { views: 54200, likes: 3800, comments: 310, shares: 620, followersDelta: 610 } },
    { platform: 'KUAISHOU', accountUid: 'yutai_ks_01', nickname: '羽泰官方快手', loginStatus: 'ACTIVE', metrics: { views: 78000, likes: 3900, comments: 260, shares: 540, followersDelta: 620 } },
    { platform: 'WECHAT_OFFICIAL', accountUid: 'yutai_mp_01', nickname: '羽泰集团公众号', loginStatus: 'ACTIVE', metrics: { views: 43200, likes: 2150, comments: 185, shares: 1640, followersDelta: 730 } },
    { platform: 'YOUTUBE', accountUid: 'yutai_yt_01', nickname: 'Yutai Global Official', loginStatus: 'ACTIVE', metrics: { views: 64800, likes: 3420, comments: 245, shares: 780, followersDelta: 840 } },
    { platform: 'X', accountUid: 'yutai_x_01', nickname: '@YutaiTech', loginStatus: 'ACTIVE', metrics: { views: 38900, likes: 1680, comments: 132, shares: 490, followersDelta: 410 } },
  ];

  const accountRecords: Array<{ id: string; platform: Platform; metrics: (typeof matrixAccounts)[number]['metrics'] }> = [];
  for (const acc of matrixAccounts) {
    const rec = await prisma.socialAccount.upsert({
      where: {
        tenantId_platform_accountUid: {
          tenantId: yutai.id,
          platform: acc.platform,
          accountUid: acc.accountUid,
        },
      },
      update: { nickname: acc.nickname, loginStatus: acc.loginStatus },
      create: {
        tenantId: yutai.id,
        departmentId: mediaDept.id,
        platform: acc.platform,
        accountUid: acc.accountUid,
        nickname: acc.nickname,
        loginStatus: acc.loginStatus,
      },
    });
    accountRecords.push({ id: rec.id, platform: acc.platform, metrics: acc.metrics });
  }

  // 4. 样板内容资产 + 审批单 + 各账号数据快照
  let asset = await prisma.contentAsset.findFirst({
    where: { tenantId: yutai.id },
  });
  if (!asset && operatorMemberId) {
    asset = await prisma.contentAsset.create({
      data: {
        tenantId: yutai.id,
        creatorId: operatorMemberId,
        title: '羽泰 2026 智造新品发布会精彩回顾',
        mediaType: 'VIDEO',
        rawScript:
          '本期带你直击羽泰 2026 新品发布会现场，核心亮点包括新一代智能协同架构与企业级私有化部署能力。',
        utmCampaign: 'yutai_launch_2026',
      },
    });

    const workflow = await prisma.approvalWorkflow.findFirst({
      where: { tenantId: yutai.id, isDefault: true },
    });
    if (workflow) {
      await prisma.approvalInstance.create({
        data: {
          tenantId: yutai.id,
          assetId: asset.id,
          workflowId: workflow.id,
          status: 'PENDING',
          currentStep: 1,
        },
      });
    }
  }

  if (asset && operatorMemberId) {
    let batch = await prisma.publishBatch.findFirst({
      where: { tenantId: yutai.id, assetId: asset.id },
    });
    if (!batch) {
      batch = await prisma.publishBatch.create({
        data: {
          tenantId: yutai.id,
          assetId: asset.id,
          createdById: operatorMemberId,
        },
      });
    }

    const platformsSeen = new Set<Platform>();
    const draftMap = new Map<Platform, string>();
    for (const acc of accountRecords) {
      if (!platformsSeen.has(acc.platform)) {
        platformsSeen.add(acc.platform);
        const draft = await prisma.platformDraft.upsert({
          where: { assetId_platform: { assetId: asset.id, platform: acc.platform } },
          update: {},
          create: {
            tenantId: yutai.id,
            assetId: asset.id,
            platform: acc.platform,
            title: '羽泰2026新品发布会亮点',
            body: '直击羽泰新品发布会现场，新一代智能协同架构正式亮相。',
            tags: ['羽泰', '新品发布'],
            isValid: true,
          },
        });
        draftMap.set(acc.platform, draft.id);
      }

      const idempotencyKey = createHash('sha256')
        .update(`${yutai.id}:${asset.id}:${acc.id}:${acc.platform}`)
        .digest('hex');

      const task = await prisma.publishTask.upsert({
        where: { idempotencyKey },
        update: {},
        create: {
          tenantId: yutai.id,
          batchId: batch.id,
          draftId: draftMap.get(acc.platform)!,
          socialAccountId: acc.id,
          platform: acc.platform,
          idempotencyKey,
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      });

      const existingSnap = await prisma.metricSnapshot.findFirst({
        where: { publishTaskId: task.id },
      });
      if (!existingSnap) {
        await prisma.metricSnapshot.create({
          data: {
            tenantId: yutai.id,
            publishTaskId: task.id,
            platform: acc.platform,
            views: acc.metrics.views,
            likes: acc.metrics.likes,
            comments: acc.metrics.comments,
            shares: acc.metrics.shares,
            followersDelta: acc.metrics.followersDelta,
          },
        });
      }

      // 写入样板评论（含高意向询盘、好评、售后咨询）
      const sampleComments: Array<{
        extId: string;
        author: string;
        content: string;
        sentiment: 'HIGH_INTENT' | 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
        likes: number;
      }> =
        acc.platform === 'XIAOHONGSHU' && acc.metrics.views > 100000
          ? [
              {
                extId: 'c_xhs_1',
                author: '林总监｜智造供应链',
                content: '请问羽泰这套企业级私有化方案怎么报价？支持我们内网部署吗？求联系！',
                sentiment: 'HIGH_INTENT',
                likes: 34,
              },
              {
                extId: 'c_xhs_2',
                author: '设计小陈',
                content: '发布会现场的视觉和产品质感太棒了，已收藏！',
                sentiment: 'POSITIVE',
                likes: 18,
              },
            ]
          : acc.platform === 'DOUYIN' && acc.metrics.views > 300000
            ? [
                {
                  extId: 'c_dy_1',
                  author: '华东工业自动化老王',
                  content: '我们厂有 200 人团队，想约一下羽泰的技术顾问演示，怎么对接？',
                  sentiment: 'HIGH_INTENT',
                  likes: 56,
                },
                {
                  extId: 'c_dy_2',
                  author: '阿明同学',
                  content: '上一代老客户路过，请问老版本升级新架构需要停机多久？',
                  sentiment: 'NEGATIVE',
                  likes: 12,
                },
              ]
            : acc.platform === 'WECHAT_CHANNELS' && acc.metrics.views > 100000
              ? [
                  {
                    extId: 'c_wx_1',
                    author: '张总-新能源装备',
                    content: '干货很足，已转发给公司信息部同事评估合作。',
                    sentiment: 'HIGH_INTENT',
                    likes: 27,
                  },
                ]
              : acc.platform === 'BILIBILI' && acc.metrics.views > 80000
                ? [
                    {
                      extId: 'c_bili_1',
                      author: '硬核架构师Leo',
                      content: '三连支持！这个分布式协同架构拆解得很清晰，期待下一期实测视频。',
                      sentiment: 'POSITIVE',
                      likes: 41,
                    },
                  ]
                : [];

      for (const c of sampleComments) {
        await prisma.contentComment.upsert({
          where: {
            publishTaskId_externalCommentId: {
              publishTaskId: task.id,
              externalCommentId: c.extId,
            },
          },
          update: {},
          create: {
            tenantId: yutai.id,
            publishTaskId: task.id,
            platform: acc.platform,
            externalCommentId: c.extId,
            authorName: c.author,
            content: c.content,
            sentiment: c.sentiment,
            likeCount: c.likes,
          },
        });
      }
    }
  }

  console.log('Seed completed for Yutai multi-account matrix:', accountRecords.length, 'accounts');
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
