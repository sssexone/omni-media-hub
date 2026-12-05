import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import type { TaskProgressPayload, TaskResultPayload } from '@omni/shared';
import { PrismaService } from '../prisma/prisma.module';
import { PublishService } from './publish.service';

@WebSocketGateway({
  namespace: '/ws/extension',
  cors: { origin: '*' },
})
export class PublishGateway implements OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly socketToClient = new Map<
    string,
    { tenantId: string; clientKey: string }
  >();

  constructor(
    private readonly prisma: PrismaService,
    private readonly publishService: PublishService,
  ) {}

  async handleDisconnect(client: Socket) {
    const info = this.socketToClient.get(client.id);
    if (!info) return;
    this.socketToClient.delete(client.id);

    await this.prisma.extensionClient.updateMany({
      where: { clientKey: info.clientKey },
      data: { status: 'OFFLINE' },
    });
  }

  @SubscribeMessage('CLIENT_REGISTER')
  async handleRegister(
    @ConnectedSocket() socket: Socket,
    @MessageBody()
    body: { tenantId: string; memberId: string; clientKey: string; deviceName: string },
  ) {
    await this.prisma.extensionClient.upsert({
      where: { clientKey: body.clientKey },
      update: {
        status: 'ONLINE',
        deviceName: body.deviceName,
        lastHeartbeatAt: new Date(),
      },
      create: {
        tenantId: body.tenantId,
        memberId: body.memberId,
        clientKey: body.clientKey,
        deviceName: body.deviceName,
        status: 'ONLINE',
        lastHeartbeatAt: new Date(),
      },
    });

    this.socketToClient.set(socket.id, {
      tenantId: body.tenantId,
      clientKey: body.clientKey,
    });

    const tasks = await this.publishService.claimQueuedTasksForClient(
      body.tenantId,
      body.clientKey,
    );
    for (const task of tasks) {
      socket.emit('TASK_DISPATCH', task);
    }

    return { ok: true, dispatchedCount: tasks.length };
  }

  @SubscribeMessage('HEARTBEAT')
  async handleHeartbeat(@ConnectedSocket() socket: Socket) {
    const info = this.socketToClient.get(socket.id);
    if (!info) return { ok: false };

    await this.prisma.extensionClient.updateMany({
      where: { clientKey: info.clientKey },
      data: { status: 'ONLINE', lastHeartbeatAt: new Date() },
    });

    const tasks = await this.publishService.claimQueuedTasksForClient(
      info.tenantId,
      info.clientKey,
    );
    for (const task of tasks) {
      socket.emit('TASK_DISPATCH', task);
    }

    return { ok: true, dispatchedCount: tasks.length };
  }

  @SubscribeMessage('TASK_PROGRESS')
  async handleProgress(@MessageBody() payload: TaskProgressPayload) {
    await this.publishService.reportProgress(payload);
    return { ok: true };
  }

  @SubscribeMessage('TASK_RESULT')
  async handleResult(@MessageBody() payload: TaskResultPayload) {
    await this.publishService.reportResult(payload);
    return { ok: true };
  }
}
