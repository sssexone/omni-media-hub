import { Body, Controller, Delete, Get, Param, Post, UseGuards } from '@nestjs/common';
import type { Platform } from '@omni/shared';
import { PublishService } from './publish.service';
import { CurrentUser, Roles, type AuthContext } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('publish')
export class PublishController {
  constructor(private readonly publishService: PublishService) {}

  @Get('tasks')
  listTasks(@CurrentUser() user: AuthContext) {
    return this.publishService.listTasks(user.tenantId);
  }

  @Get('accounts')
  listAccounts(@CurrentUser() user: AuthContext) {
    return this.publishService.listAccounts(user.tenantId);
  }

  @Roles('OWNER', 'ADMIN', 'OPERATOR')
  @Post('accounts')
  createAccount(
    @CurrentUser() user: AuthContext,
    @Body() body: { platform: Platform; nickname: string; accountUid: string },
  ) {
    return this.publishService.createAccount(user.tenantId, body);
  }

  @Roles('OWNER', 'ADMIN')
  @Delete('accounts/:accountId')
  deleteAccount(
    @CurrentUser() user: AuthContext,
    @Param('accountId') accountId: string,
  ) {
    return this.publishService.deleteAccount(user.tenantId, accountId);
  }

  @Roles('OWNER', 'ADMIN', 'EDITOR', 'OPERATOR')
  @Post('batches')
  createBatch(
    @CurrentUser() user: AuthContext,
    @Body()
    body: {
      assetId: string;
      socialAccountIds: string[];
      scheduledAt?: string;
    },
  ) {
    return this.publishService.createBatch(user.tenantId, user.memberId, body);
  }

  @Roles('OWNER', 'ADMIN', 'OPERATOR')
  @Post('tasks/:taskId/retry')
  retry(@CurrentUser() user: AuthContext, @Param('taskId') taskId: string) {
    return this.publishService.retryTask(user.tenantId, taskId);
  }
}
