import { Body, Controller, Delete, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import type { TenantRole } from '@omni/shared';
import { TenantService } from './tenant.service';
import { CurrentUser, Roles, type AuthContext } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';

@Controller('tenants')
export class TenantController {
  constructor(private readonly tenantService: TenantService) {}

  @Get('brand')
  getBrand(@Query('slug') slug?: string) {
    return this.tenantService.getPublicBrand(slug || 'default');
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Patch('brand')
  updateBrand(@CurrentUser() user: AuthContext, @Body() body: unknown) {
    return this.tenantService.updateBrandConfig(user.tenantId, body);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Get('settings')
  getSettings(@CurrentUser() user: AuthContext) {
    return this.tenantService.getTenantSettings(user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Get('members')
  listMembers(@CurrentUser() user: AuthContext) {
    return this.tenantService.listMembers(user.tenantId);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('members')
  createMember(
    @CurrentUser() user: AuthContext,
    @Body() body: { email: string; name: string; password: string; role: TenantRole },
  ) {
    return this.tenantService.createMember(user.tenantId, body);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Delete('members/:memberId')
  deleteMember(
    @CurrentUser() user: AuthContext,
    @Param('memberId') memberId: string,
  ) {
    return this.tenantService.deleteMember(user.tenantId, memberId, user.memberId);
  }
}
