import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import type { Platform } from '@omni/shared';
import { AiService } from './ai.service';
import { CurrentUser, Roles, type AuthContext } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('ai')
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Roles('OWNER', 'ADMIN', 'EDITOR', 'OPERATOR')
  @Post('adapt')
  adapt(
    @CurrentUser() user: AuthContext,
    @Body()
    body: {
      rawTitle: string;
      rawScript: string;
      platforms: Platform[];
      tags?: string[];
    },
  ) {
    return this.aiService.adaptContent(user.tenantId, body);
  }

  @Roles('OWNER', 'ADMIN', 'EDITOR', 'OPERATOR')
  @Post('video/generate')
  generateVideo(
    @CurrentUser() user: AuthContext,
    @Body()
    body: {
      prompt: string;
      aspectRatio?: '9:16' | '16:9' | '1:1';
      durationSeconds?: number;
      referenceImageUrl?: string;
    },
  ) {
    return this.aiService.createVideoGenerationJob(user.tenantId, body);
  }
}
