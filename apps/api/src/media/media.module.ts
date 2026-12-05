import {
  BadRequestException,
  Controller,
  Module,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { mkdirSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { CurrentUser, Roles, type AuthContext } from '../auth/auth.decorators';
import { JwtAuthGuard, RolesGuard } from '../auth/auth.guards';

interface UploadedMediaFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

const ALLOWED_MIME_PREFIXES = ['image/', 'video/'];

@UseGuards(JwtAuthGuard, RolesGuard)
@Controller('media')
export class MediaController {
  @Roles('OWNER', 'ADMIN', 'EDITOR', 'OPERATOR')
  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 500 * 1024 * 1024 }, // 500MB for video uploads
    }),
  )
  upload(
    @CurrentUser() user: AuthContext,
    @UploadedFile() file?: UploadedMediaFile,
  ) {
    if (!file) {
      throw new BadRequestException('请选择要上传的图片或视频文件');
    }
    const isAllowed = ALLOWED_MIME_PREFIXES.some((prefix) =>
      file.mimetype.startsWith(prefix),
    );
    if (!isAllowed) {
      throw new BadRequestException('仅支持上传图片（image/*）或视频（video/*）文件');
    }

    const tenantDir = join(process.cwd(), 'uploads', user.tenantId);
    mkdirSync(tenantDir, { recursive: true });

    const ext = extname(file.originalname) || (file.mimetype.startsWith('video/') ? '.mp4' : '.png');
    const storedName = `${Date.now()}-${randomUUID().slice(0, 8)}${ext}`;
    const fullPath = join(tenantDir, storedName);
    writeFileSync(fullPath, file.buffer);

    return {
      url: `/uploads/${user.tenantId}/${storedName}`,
      filename: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      mediaKind: file.mimetype.startsWith('video/') ? 'VIDEO' : 'IMAGE',
    };
  }
}

@Module({
  controllers: [MediaController],
})
export class MediaModule {}
