import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.module';

@Injectable()
export class ApprovalService {
  constructor(private readonly prisma: PrismaService) {}

  listPending(tenantId: string) {
    return this.prisma.approvalInstance.findMany({
      where: { tenantId },
      include: {
        asset: { include: { platformDrafts: true } },
        workflow: true,
        records: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async submitForApproval(tenantId: string, assetId: string, actorId: string) {
    const asset = await this.prisma.contentAsset.findFirst({
      where: { id: assetId, tenantId },
    });
    if (!asset) {
      throw new NotFoundException('内容资产不存在');
    }

    const workflow = await this.prisma.approvalWorkflow.findFirst({
      where: { tenantId, isDefault: true },
    });
    if (!workflow) {
      throw new BadRequestException('当前租户尚未配置默认审批流');
    }

    const instance = await this.prisma.approvalInstance.create({
      data: {
        tenantId,
        assetId,
        workflowId: workflow.id,
        status: 'PENDING',
        currentStep: 1,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        tenantId,
        actorId,
        action: 'APPROVAL_SUBMITTED',
        targetType: 'ApprovalInstance',
        targetId: instance.id,
        payload: { assetId },
      },
    });

    return instance;
  }

  async review(
    tenantId: string,
    instanceId: string,
    reviewerMemberId: string,
    action: 'APPROVE' | 'REJECT',
    comment?: string,
  ) {
    const instance = await this.prisma.approvalInstance.findFirst({
      where: { id: instanceId, tenantId },
      include: { workflow: true },
    });
    if (!instance) {
      throw new NotFoundException('审批单不存在');
    }
    if (instance.status !== 'PENDING') {
      throw new BadRequestException('该审批单已处理，无法重复审批');
    }

    const steps = (instance.workflow.steps as Array<{ step: number }>) ?? [];
    const nextStatus =
      action === 'REJECT'
        ? 'REJECTED'
        : instance.currentStep >= steps.length
          ? 'APPROVED'
          : 'PENDING';

    const nextStep =
      action === 'APPROVE' && nextStatus === 'PENDING'
        ? instance.currentStep + 1
        : instance.currentStep;

    const [updated] = await this.prisma.$transaction([
      this.prisma.approvalInstance.update({
        where: { id: instance.id },
        data: { status: nextStatus, currentStep: nextStep },
      }),
      this.prisma.approvalRecord.create({
        data: {
          tenantId,
          instanceId: instance.id,
          step: instance.currentStep,
          reviewerId: reviewerMemberId,
          action,
          comment,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          tenantId,
          actorId: reviewerMemberId,
          action: `APPROVAL_${action}`,
          targetType: 'ApprovalInstance',
          targetId: instance.id,
          payload: { comment, nextStatus },
        },
      }),
    ]);

    if (nextStatus === 'APPROVED') {
      await this.prisma.publishTask.updateMany({
        where: {
          tenantId,
          draft: { assetId: instance.assetId },
          status: 'PENDING_APPROVAL',
        },
        data: { status: 'QUEUED' },
      });
    } else if (nextStatus === 'REJECTED') {
      await this.prisma.publishTask.updateMany({
        where: {
          tenantId,
          draft: { assetId: instance.assetId },
          status: 'PENDING_APPROVAL',
        },
        data: { status: 'REJECTED' },
      });
    }

    return updated;
  }
}
