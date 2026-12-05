import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApprovalService } from './approval.service';
import { CurrentUser, Roles, type AuthContext } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('approvals')
export class ApprovalController {
  constructor(private readonly approvalService: ApprovalService) {}

  @Get()
  list(@CurrentUser() user: AuthContext) {
    return this.approvalService.listPending(user.tenantId);
  }

  @Roles('OWNER', 'ADMIN', 'EDITOR', 'OPERATOR')
  @Post('submit/:assetId')
  submit(@CurrentUser() user: AuthContext, @Param('assetId') assetId: string) {
    return this.approvalService.submitForApproval(
      user.tenantId,
      assetId,
      user.memberId,
    );
  }

  @Roles('OWNER', 'ADMIN', 'REVIEWER')
  @Post(':instanceId/review')
  review(
    @CurrentUser() user: AuthContext,
    @Param('instanceId') instanceId: string,
    @Body() body: { action: 'APPROVE' | 'REJECT'; comment?: string },
  ) {
    return this.approvalService.review(
      user.tenantId,
      instanceId,
      user.memberId,
      body.action,
      body.comment,
    );
  }
}
