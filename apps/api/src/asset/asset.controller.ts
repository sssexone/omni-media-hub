import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import type { MediaType, Platform } from '@omni/shared';
import { AssetService } from './asset.service';
import { CurrentUser, Roles, type AuthContext } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('assets')
export class AssetController {
  constructor(private readonly assetService: AssetService) {}

  @Get()
  list(@CurrentUser() user: AuthContext) {
    return this.assetService.listAssets(user.tenantId);
  }

  @Roles('OWNER', 'ADMIN', 'EDITOR', 'OPERATOR')
  @Post()
  create(
    @CurrentUser() user: AuthContext,
    @Body()
    body: {
      title: string;
      mediaType: MediaType;
      mediaFiles?: string[];
      rawScript?: string;
      utmCampaign?: string;
    },
  ) {
    return this.assetService.createAsset(user.tenantId, user.memberId, body);
  }

  @Roles('OWNER', 'ADMIN', 'EDITOR', 'OPERATOR')
  @Put(':assetId/drafts')
  upsertDraft(
    @CurrentUser() user: AuthContext,
    @Param('assetId') assetId: string,
    @Body()
    body: {
      platform: Platform;
      title: string;
      body: string;
      tags?: string[];
      coverUrl?: string;
      extraParams?: Record<string, unknown>;
    },
  ) {
    return this.assetService.upsertDraft(user.tenantId, assetId, body);
  }
}
