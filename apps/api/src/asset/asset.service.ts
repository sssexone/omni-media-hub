import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { validatePlatformDraft, type MediaType, type Platform } from '@omni/shared';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class AssetService {
  constructor(private readonly prisma: PrismaService) {}

  listAssets(tenantId: string) {
    return this.prisma.contentAsset.findMany({
      where: { tenantId },
      include: {
        platformDrafts: true,
        approvalInstances: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  createAsset(
    tenantId: string,
    creatorId: string,
    input: {
      title: string;
      mediaType: MediaType;
      mediaFiles?: string[];
      rawScript?: string;
      utmCampaign?: string;
    },
  ) {
    return this.prisma.contentAsset.create({
      data: {
        tenantId,
        creatorId,
        title: input.title,
        mediaType: input.mediaType,
        mediaFiles: input.mediaFiles ?? [],
        rawScript: input.rawScript,
        utmCampaign: input.utmCampaign,
      },
    });
  }

  async upsertDraft(
    tenantId: string,
    assetId: string,
    input: {
      platform: Platform;
      title: string;
      body: string;
      tags?: string[];
      coverUrl?: string;
      extraParams?: Record<string, unknown>;
    },
  ) {
    const asset = await this.prisma.contentAsset.findFirst({
      where: { id: assetId, tenantId },
    });
    if (!asset) {
      throw new NotFoundException('内容资产不存在');
    }

    const tags = input.tags ?? [];
    const validation = validatePlatformDraft(input.platform, {
      title: input.title,
      body: input.body,
      tags,
    });
    if (!validation.valid) {
      throw new BadRequestException(validation.errors.join('；'));
    }

    return this.prisma.platformDraft.upsert({
      where: {
        assetId_platform: {
          assetId,
          platform: input.platform,
        },
      },
      update: {
        title: input.title,
        body: input.body,
        tags,
        coverUrl: input.coverUrl,
        extraParams: (input.extraParams ?? {}) as object,
        isValid: true,
      },
      create: {
        tenantId,
        assetId,
        platform: input.platform,
        title: input.title,
        body: input.body,
        tags,
        coverUrl: input.coverUrl,
        extraParams: (input.extraParams ?? {}) as object,
        isValid: true,
      },
    });
  }
}
