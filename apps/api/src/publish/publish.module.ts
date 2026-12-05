import { Module } from '@nestjs/common';
import { PublishController } from './publish.controller';
import { PublishGateway } from './publish.gateway';
import { PublishService } from './publish.service';

@Module({
  controllers: [PublishController],
  providers: [PublishService, PublishGateway],
  exports: [PublishService],
})
export class PublishModule {}
