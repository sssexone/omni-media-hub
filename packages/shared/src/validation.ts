import { z } from 'zod';
import { PLATFORM_SPECS, type Platform } from './platforms.js';

export const brandConfigSchema = z.object({
  appName: z.string().min(1).max(60).default('OmniMedia Hub'),
  logoUrl: z.string().url().optional().or(z.literal('')),
  primaryColor: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .default('#2563eb'),
  copyright: z.string().max(120).optional(),
});

export type BrandConfig = z.infer<typeof brandConfigSchema>;

export interface DraftValidationResult {
  valid: boolean;
  errors: string[];
}

export function validatePlatformDraft(
  platform: Platform,
  input: { title: string; body: string; tags: string[] },
): DraftValidationResult {
  const spec = PLATFORM_SPECS[platform];
  const errors: string[] = [];

  if (input.title.length > spec.maxTitleLength) {
    errors.push(
      `${spec.label}标题不能超过 ${spec.maxTitleLength} 字（当前 ${input.title.length} 字）`,
    );
  }
  if (input.body.length > spec.maxBodyLength) {
    errors.push(
      `${spec.label}正文不能超过 ${spec.maxBodyLength} 字（当前 ${input.body.length} 字）`,
    );
  }
  if (input.tags.length > spec.maxTags) {
    errors.push(
      `${spec.label}话题标签不能超过 ${spec.maxTags} 个（当前 ${input.tags.length} 个）`,
    );
  }
  if (platform === 'YOUTUBE' && /[<>]/.test(input.body)) {
    errors.push('YouTube 简介不能包含 < 或 > 特殊字符');
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}
