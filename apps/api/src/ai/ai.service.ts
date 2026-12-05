import { Injectable } from '@nestjs/common';
import {
  PLATFORM_SPECS,
  validatePlatformDraft,
  type Platform,
} from '@omni/shared';
import { PrismaService } from '../prisma/prisma.module';

export interface AdaptedDraftItem {
  platform: Platform;
  title: string;
  body: string;
  tags: string[];
  valid: boolean;
  errors: string[];
}

@Injectable()
export class AiService {
  constructor(private readonly prisma: PrismaService) {}

  private buildDeterministicDraft(
    platform: Platform,
    rawTitle: string,
    rawScript: string,
    baseTags: string[],
  ): AdaptedDraftItem {
    const spec = PLATFORM_SPECS[platform];
    const cleanScript =
      platform === 'YOUTUBE' ? rawScript.replace(/[<>]/g, '') : rawScript;

    const title = rawTitle.slice(0, spec.maxTitleLength);
    const body = cleanScript.slice(0, spec.maxBodyLength);
    const tags = baseTags.slice(0, spec.maxTags);
    const validation = validatePlatformDraft(platform, { title, body, tags });

    return {
      platform,
      title,
      body,
      tags,
      valid: validation.valid,
      errors: validation.errors,
    };
  }

  async adaptContent(
    tenantId: string,
    input: {
      rawTitle: string;
      rawScript: string;
      platforms: Platform[];
      tags?: string[];
    },
  ): Promise<{ mode: 'llm' | 'rule-fallback'; drafts: AdaptedDraftItem[] }> {
    const baseTags =
      input.tags && input.tags.length > 0 ? input.tags : ['羽泰', '企业动态'];

    const config = await this.prisma.tenantConfig.findUnique({
      where: { tenantId },
    });
    const aiCfg = (config?.aiProviderConfig ?? {}) as {
      baseUrl?: string;
      apiKey?: string;
      model?: string;
    };

    const baseUrl = aiCfg.baseUrl ?? process.env.AI_BASE_URL;
    const apiKey = aiCfg.apiKey ?? process.env.AI_API_KEY;
    const model = aiCfg.model ?? process.env.AI_MODEL ?? 'gpt-4o-mini';

    if (baseUrl && apiKey && !apiKey.startsWith('sk-your')) {
      try {
        const res = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${apiKey}`,
          },
          body: JSON.stringify({
            model,
            response_format: { type: 'json_object' },
            messages: [
              {
                role: 'system',
                content:
                  '你是企业自媒体多平台内容适配助手。请根据输入的标题与脚本，为每个目标平台生成符合字数和标签限制的 JSON：{"drafts":[{"platform":"...","title":"...","body":"...","tags":["..."]}]}',
              },
              {
                role: 'user',
                content: JSON.stringify({
                  rawTitle: input.rawTitle,
                  rawScript: input.rawScript,
                  platforms: input.platforms.map((p) => ({
                    platform: p,
                    maxTitleLength: PLATFORM_SPECS[p].maxTitleLength,
                    maxBodyLength: PLATFORM_SPECS[p].maxBodyLength,
                    maxTags: PLATFORM_SPECS[p].maxTags,
                  })),
                }),
              },
            ],
          }),
        });

        if (res.ok) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const content = data.choices?.[0]?.message?.content;
          if (content) {
            const parsed = JSON.parse(content) as {
              drafts?: Array<{
                platform: Platform;
                title: string;
                body: string;
                tags: string[];
              }>;
            };
            if (Array.isArray(parsed.drafts) && parsed.drafts.length > 0) {
              return {
                mode: 'llm',
                drafts: parsed.drafts.map((d) => {
                  const validation = validatePlatformDraft(d.platform, {
                    title: d.title,
                    body: d.body,
                    tags: d.tags ?? [],
                  });
                  return {
                    platform: d.platform,
                    title: d.title,
                    body: d.body,
                    tags: d.tags ?? [],
                    valid: validation.valid,
                    errors: validation.errors,
                  };
                }),
              };
            }
          }
        }
      } catch {
        // Fall through to deterministic rule-based adapter
      }
    }

    return {
      mode: 'rule-fallback',
      drafts: input.platforms.map((p) =>
        this.buildDeterministicDraft(p, input.rawTitle, input.rawScript, baseTags),
      ),
    };
  }

  /**
   * Reserved adapter interface for local self-hosted AI Video Generation
   * (e.g. ComfyUI, Wan2.1, CogVideoX, HunyuanVideo).
   */
  async createVideoGenerationJob(
    tenantId: string,
    input: {
      prompt: string;
      aspectRatio?: '9:16' | '16:9' | '1:1';
      durationSeconds?: number;
      referenceImageUrl?: string;
    },
  ) {
    const config = await this.prisma.tenantConfig.findUnique({
      where: { tenantId },
    });
    const aiCfg = (config?.aiProviderConfig ?? {}) as {
      videoEndpoint?: string;
      videoApiKey?: string;
    };
    const videoEndpoint = aiCfg.videoEndpoint || process.env.AI_VIDEO_BASE_URL || '';
    const jobId = `vid_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

    if (!videoEndpoint) {
      return {
        jobId,
        status: 'NOT_CONFIGURED' as const,
        provider: 'local-video-adapter',
        aspectRatio: input.aspectRatio ?? '9:16',
        durationSeconds: input.durationSeconds ?? 5,
        prompt: input.prompt,
        message:
          '本地 AI 视频生成接口已预留：后续部署好本地视频模型（如 ComfyUI / Wan2.1 / HunyuanVideo）后，在 .env 填入 AI_VIDEO_BASE_URL 或租户后台配置接口地址即可无缝打通。',
      };
    }

    try {
      const res = await fetch(`${videoEndpoint.replace(/\/$/, '')}/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(aiCfg.videoApiKey
            ? { Authorization: `Bearer ${aiCfg.videoApiKey}` }
            : {}),
        },
        body: JSON.stringify({
          prompt: input.prompt,
          aspect_ratio: input.aspectRatio ?? '9:16',
          duration_seconds: input.durationSeconds ?? 5,
          reference_image_url: input.referenceImageUrl,
        }),
      });
      if (!res.ok) {
        return {
          jobId,
          status: 'FAILED' as const,
          provider: videoEndpoint,
          message: `本地视频服务返回错误 (${res.status})`,
        };
      }
      const data = (await res.json()) as { job_id?: string; video_url?: string; status?: string };
      return {
        jobId: data.job_id ?? jobId,
        status: (data.status ?? 'QUEUED') as string,
        provider: videoEndpoint,
        videoUrl: data.video_url,
        message: '已成功提交至本地 AI 视频生成服务',
      };
    } catch {
      return {
        jobId,
        status: 'FAILED' as const,
        provider: videoEndpoint,
        message: '无法连接到配置的本地 AI 视频生成服务，请检查服务是否已启动',
      };
    }
  }
}
