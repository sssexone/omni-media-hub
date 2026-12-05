import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { brandConfigSchema, type BrandConfig, type TenantRole } from '@omni/shared';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class TenantService {
  constructor(private readonly prisma: PrismaService) {}

  private hashPassword(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  async getPublicBrand(slug = 'default') {
    const tenant = await this.prisma.tenant.findUnique({
      where: { slug },
      select: { id: true, name: true, slug: true, brandConfig: true },
    });
    if (!tenant) {
      throw new NotFoundException('租户不存在');
    }
    return tenant;
  }

  async updateBrandConfig(tenantId: string, rawConfig: unknown) {
    const parsed: BrandConfig = brandConfigSchema.parse(rawConfig);
    return this.prisma.tenant.update({
      where: { id: tenantId },
      data: { brandConfig: parsed },
      select: { id: true, name: true, slug: true, brandConfig: true },
    });
  }

  async getTenantSettings(tenantId: string) {
    return this.prisma.tenantConfig.findUnique({
      where: { tenantId },
    });
  }

  async listMembers(tenantId: string) {
    const members = await this.prisma.tenantMember.findMany({
      where: { tenantId },
      include: {
        user: { select: { id: true, email: true, name: true } },
      },
      orderBy: { createdAt: 'asc' },
    });
    return members.map((m) => ({
      id: m.id,
      role: m.role,
      userId: m.user.id,
      email: m.user.email,
      name: m.user.name,
      createdAt: m.createdAt,
    }));
  }

  async createMember(
    tenantId: string,
    input: { email: string; name: string; password: string; role: TenantRole },
  ) {
    const email = input.email?.trim().toLowerCase();
    const name = input.name?.trim();
    if (!email || !name || !input.password || input.password.length < 6) {
      throw new BadRequestException('请填写完整的姓名、邮箱以及至少 6 位密码');
    }

    let user = await this.prisma.user.findUnique({ where: { email } });
    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email,
          name,
          passwordHash: this.hashPassword(input.password),
        },
      });
    }

    const existingMember = await this.prisma.tenantMember.findUnique({
      where: { tenantId_userId: { tenantId, userId: user.id } },
    });
    if (existingMember) {
      throw new ConflictException('该邮箱账号已存在于当前企业工作台中');
    }

    const member = await this.prisma.tenantMember.create({
      data: {
        tenantId,
        userId: user.id,
        role: input.role,
      },
    });

    return {
      id: member.id,
      role: member.role,
      userId: user.id,
      email: user.email,
      name: user.name,
    };
  }

  async deleteMember(tenantId: string, memberId: string, currentMemberId: string) {
    if (memberId === currentMemberId) {
      throw new BadRequestException('不能删除当前正在登录的管理员账号');
    }
    const member = await this.prisma.tenantMember.findFirst({
      where: { id: memberId, tenantId },
    });
    if (!member) {
      throw new NotFoundException('目标成员不存在');
    }
    await this.prisma.tenantMember.delete({ where: { id: member.id } });
    return { deleted: true, id: member.id };
  }
}
