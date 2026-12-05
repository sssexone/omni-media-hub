export const PLATFORMS = [
  'XIAOHONGSHU',
  'DOUYIN',
  'WECHAT_CHANNELS',
  'KUAISHOU',
  'BILIBILI',
  'WECHAT_OFFICIAL',
  'YOUTUBE',
  'X',
  'INSTAGRAM',
  'FACEBOOK',
] as const;

export type Platform = (typeof PLATFORMS)[number];

export type PublishMode = 'AUTO' | 'SEMI_AUTO';
export type MediaType = 'VIDEO' | 'IMAGE_TEXT' | 'ARTICLE';

export interface PlatformSpec {
  id: Platform;
  label: string;
  region: 'DOMESTIC' | 'OVERSEAS';
  batch: 1 | 2 | 3;
  defaultPublishMode: PublishMode;
  supportedMediaTypes: MediaType[];
  maxTitleLength: number;
  maxBodyLength: number;
  maxTags: number;
  creatorUrl: string;
}

export const PLATFORM_SPECS: Record<Platform, PlatformSpec> = {
  XIAOHONGSHU: {
    id: 'XIAOHONGSHU',
    label: '小红书',
    region: 'DOMESTIC',
    batch: 1,
    defaultPublishMode: 'SEMI_AUTO',
    supportedMediaTypes: ['VIDEO', 'IMAGE_TEXT'],
    maxTitleLength: 20,
    maxBodyLength: 1000,
    maxTags: 10,
    creatorUrl: 'https://creator.xiaohongshu.com/publish/publish',
  },
  DOUYIN: {
    id: 'DOUYIN',
    label: '抖音',
    region: 'DOMESTIC',
    batch: 1,
    defaultPublishMode: 'SEMI_AUTO',
    supportedMediaTypes: ['VIDEO', 'IMAGE_TEXT'],
    maxTitleLength: 30,
    maxBodyLength: 1000,
    maxTags: 5,
    creatorUrl: 'https://creator.douyin.com/creator-micro/content/upload',
  },
  WECHAT_CHANNELS: {
    id: 'WECHAT_CHANNELS',
    label: '视频号',
    region: 'DOMESTIC',
    batch: 1,
    defaultPublishMode: 'SEMI_AUTO',
    supportedMediaTypes: ['VIDEO', 'IMAGE_TEXT'],
    maxTitleLength: 16,
    maxBodyLength: 1000,
    maxTags: 10,
    creatorUrl: 'https://channels.weixin.qq.com/platform/post/create',
  },
  BILIBILI: {
    id: 'BILIBILI',
    label: 'B站',
    region: 'DOMESTIC',
    batch: 1,
    defaultPublishMode: 'SEMI_AUTO',
    supportedMediaTypes: ['VIDEO', 'ARTICLE'],
    maxTitleLength: 80,
    maxBodyLength: 2000,
    maxTags: 10,
    creatorUrl: 'https://member.bilibili.com/platform/upload/video/frame',
  },
  KUAISHOU: {
    id: 'KUAISHOU',
    label: '快手',
    region: 'DOMESTIC',
    batch: 2,
    defaultPublishMode: 'SEMI_AUTO',
    supportedMediaTypes: ['VIDEO', 'IMAGE_TEXT'],
    maxTitleLength: 30,
    maxBodyLength: 500,
    maxTags: 5,
    creatorUrl: 'https://cp.kuaishou.com/article/publish/video',
  },
  WECHAT_OFFICIAL: {
    id: 'WECHAT_OFFICIAL',
    label: '微信公众号',
    region: 'DOMESTIC',
    batch: 2,
    defaultPublishMode: 'SEMI_AUTO',
    supportedMediaTypes: ['ARTICLE', 'IMAGE_TEXT'],
    maxTitleLength: 64,
    maxBodyLength: 20000,
    maxTags: 3,
    creatorUrl: 'https://mp.weixin.qq.com/',
  },
  YOUTUBE: {
    id: 'YOUTUBE',
    label: 'YouTube',
    region: 'OVERSEAS',
    batch: 3,
    defaultPublishMode: 'AUTO',
    supportedMediaTypes: ['VIDEO'],
    maxTitleLength: 100,
    maxBodyLength: 5000,
    maxTags: 15,
    creatorUrl: 'https://studio.youtube.com/',
  },
  X: {
    id: 'X',
    label: 'X (Twitter)',
    region: 'OVERSEAS',
    batch: 3,
    defaultPublishMode: 'AUTO',
    supportedMediaTypes: ['VIDEO', 'IMAGE_TEXT', 'ARTICLE'],
    maxTitleLength: 140,
    maxBodyLength: 280,
    maxTags: 5,
    creatorUrl: 'https://x.com/compose/post',
  },
  INSTAGRAM: {
    id: 'INSTAGRAM',
    label: 'Instagram',
    region: 'OVERSEAS',
    batch: 3,
    defaultPublishMode: 'SEMI_AUTO',
    supportedMediaTypes: ['VIDEO', 'IMAGE_TEXT'],
    maxTitleLength: 100,
    maxBodyLength: 2200,
    maxTags: 30,
    creatorUrl: 'https://www.instagram.com/',
  },
  FACEBOOK: {
    id: 'FACEBOOK',
    label: 'Facebook',
    region: 'OVERSEAS',
    batch: 3,
    defaultPublishMode: 'AUTO',
    supportedMediaTypes: ['VIDEO', 'IMAGE_TEXT', 'ARTICLE'],
    maxTitleLength: 255,
    maxBodyLength: 5000,
    maxTags: 10,
    creatorUrl: 'https://business.facebook.com/latest/composer',
  },
};
