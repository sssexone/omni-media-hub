import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.module';
import type { AuthContext } from './auth.decorators';
import type { TenantRole } from '@omni/shared';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  private hashPassword(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  async login(email: string, password: string, tenantSlug = 'default') {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (!user || user.passwordHash !== this.hashPassword(password)) {
      throw new UnauthorizedException('邮箱或密码错误');
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { slug: tenantSlug },
    });
    if (!tenant) {
      throw new UnauthorizedException('目标工作台租户不存在');
    }

    const membership = await this.prisma.tenantMember.findUnique({
      where: {
        tenantId_userId: {
          tenantId: tenant.id,
          userId: user.id,
        },
      },
    });
    if (!membership) {
      throw new UnauthorizedException('该账号未加入当前租户工作台');
    }

    const payload: AuthContext = {
      userId: user.id,
      tenantId: tenant.id,
      memberId: membership.id,
      role: membership.role as TenantRole,
      email: user.email,
    };

    const accessToken = await this.jwt.signAsync(payload);
    return {
      accessToken,
      user: {
        id: user.id,
        email: user.email,
        name: user.name,
        role: membership.role,
      },
      tenant: {
        id: tenant.id,
        name: tenant.name,
        slug: tenant.slug,
        brandConfig: tenant.brandConfig,
      },
    };
  }
}
