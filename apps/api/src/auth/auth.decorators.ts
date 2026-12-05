import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import type { TenantRole } from '@omni/shared';

export interface AuthContext {
  userId: string;
  tenantId: string;
  memberId: string;
  role: TenantRole;
  email: string;
}

export const ROLES_KEY = 'roles';
export const Roles = (...roles: TenantRole[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthContext => {
    const req = ctx.switchToHttp().getRequest();
    return req.user as AuthContext;
  },
);
