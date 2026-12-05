import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { TenantModule } from './tenant/tenant.module';
import { AssetModule } from './asset/asset.module';
import { ApprovalModule } from './approval/approval.module';
import { PublishModule } from './publish/publish.module';
import { AiModule } from './ai/ai.module';
import { MediaModule } from './media/media.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { ExtensionModule } from './extension/extension.module';
import { HealthController } from './health.controller';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../../.env'],
    }),
    PrismaModule,
    AuthModule,
    TenantModule,
    AssetModule,
    ApprovalModule,
    PublishModule,
    AiModule,
    MediaModule,
    AnalyticsModule,
    ExtensionModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
