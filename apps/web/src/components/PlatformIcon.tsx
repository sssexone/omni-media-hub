import type { Platform } from '@omni/shared';

export function PlatformIcon({
  platform,
  size = 28,
}: {
  platform: Platform;
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 32 32',
    fill: 'none',
    xmlns: 'http://www.w3.org/2000/svg',
    className: 'shrink-0',
  };

  switch (platform) {
    case 'XIAOHONGSHU':
      return (
        <svg {...common}>
          <rect width="32" height="32" rx="8" fill="#FF2442" />
          <text
            x="16"
            y="20.5"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="11.5"
            fontWeight="800"
            fontFamily="system-ui, sans-serif"
          >
            小红
          </text>
        </svg>
      );
    case 'DOUYIN':
      return (
        <svg {...common}>
          <rect width="32" height="32" rx="8" fill="#111111" />
          <path
            d="M19.8 8.5c.8 1.8 2.2 3 4.2 3.3v3c-1.7-.1-3.1-.7-4.2-1.6v6.3a5.8 5.8 0 1 1-5-5.7v3.1a2.7 2.7 0 1 0 2 2.6V8.5h3z"
            fill="#25F4EE"
            transform="translate(-0.9,-0.6)"
          />
          <path
            d="M19.8 8.5c.8 1.8 2.2 3 4.2 3.3v3c-1.7-.1-3.1-.7-4.2-1.6v6.3a5.8 5.8 0 1 1-5-5.7v3.1a2.7 2.7 0 1 0 2 2.6V8.5h3z"
            fill="#FE2C55"
            transform="translate(0.9,0.6)"
          />
          <path
            d="M19.8 8.5c.8 1.8 2.2 3 4.2 3.3v3c-1.7-.1-3.1-.7-4.2-1.6v6.3a5.8 5.8 0 1 1-5-5.7v3.1a2.7 2.7 0 1 0 2 2.6V8.5h3z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'WECHAT_CHANNELS':
      return (
        <svg {...common}>
          <rect width="32" height="32" rx="8" fill="#FA9D3B" />
          <path
            d="M10.5 19.5c-2.2 0-3.5-1.5-3.5-3.5s1.5-3.5 3.6-3.5c2.6 0 4.4 2.5 5.4 3.5 1-1 2.8-3.5 5.4-3.5 2.1 0 3.6 1.5 3.6 3.5s-1.3 3.5-3.5 3.5c-2.5 0-4.3-2.2-5.5-3.4-1.2 1.2-3 3.4-5.5 3.4z"
            stroke="#FFFFFF"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'KUAISHOU':
      return (
        <svg {...common}>
          <rect width="32" height="32" rx="8" fill="#FF4906" />
          <circle cx="12.5" cy="12" r="2.7" fill="#FFFFFF" />
          <circle cx="19.5" cy="12" r="2.7" fill="#FFFFFF" />
          <rect x="9" y="15.5" width="11" height="8" rx="2.5" fill="#FFFFFF" />
          <path d="M20.5 17.5l4-2.2v8.4l-4-2.2v-4z" fill="#FFFFFF" />
        </svg>
      );
    case 'BILIBILI':
      return (
        <svg {...common}>
          <rect width="32" height="32" rx="8" fill="#00AEEC" />
          <path
            d="M11.5 8.5l2.5 2.5m6.5-2.5L18 11"
            stroke="#FFFFFF"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <rect
            x="7.5"
            y="11"
            width="17"
            height="12.5"
            rx="3.2"
            stroke="#FFFFFF"
            strokeWidth="2.2"
          />
          <circle cx="13" cy="16.8" r="1.4" fill="#FFFFFF" />
          <circle cx="19" cy="16.8" r="1.4" fill="#FFFFFF" />
        </svg>
      );
    case 'WECHAT_OFFICIAL':
      return (
        <svg {...common}>
          <rect width="32" height="32" rx="8" fill="#07C160" />
          <ellipse cx="13.5" cy="14.5" rx="6.2" ry="5" fill="#FFFFFF" />
          <circle cx="11.5" cy="13.8" r="1" fill="#07C160" />
          <circle cx="15.5" cy="13.8" r="1" fill="#07C160" />
          <ellipse cx="19.5" cy="19" rx="5.2" ry="4.2" fill="#E8FFF2" />
          <circle cx="18" cy="18.6" r="0.9" fill="#07C160" />
          <circle cx="21" cy="18.6" r="0.9" fill="#07C160" />
        </svg>
      );
    case 'YOUTUBE':
      return (
        <svg {...common}>
          <rect width="32" height="32" rx="8" fill="#FF0000" />
          <rect x="6.5" y="10" width="19" height="12" rx="3.5" fill="#FFFFFF" />
          <path d="M14.2 13.3l5.2 2.7-5.2 2.7v-5.4z" fill="#FF0000" />
        </svg>
      );
    case 'X':
      return (
        <svg {...common}>
          <rect width="32" height="32" rx="8" fill="#09090B" />
          <path
            d="M9.5 9.5h3.3l4 5.5 4.7-5.5h2l-5.8 6.8 6.2 8.2h-3.3l-4.4-5.9-5 5.9h-2l6.1-7.2-5.8-7.8z"
            fill="#FFFFFF"
          />
        </svg>
      );
    case 'INSTAGRAM':
      return (
        <svg {...common}>
          <defs>
            <linearGradient id="igGrad" x1="0" y1="32" x2="32" y2="0" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#F58529" />
              <stop offset="50%" stopColor="#DD2A7B" />
              <stop offset="100%" stopColor="#515BD4" />
            </linearGradient>
          </defs>
          <rect width="32" height="32" rx="8" fill="url(#igGrad)" />
          <rect
            x="8"
            y="8"
            width="16"
            height="16"
            rx="4.5"
            stroke="#FFFFFF"
            strokeWidth="2.1"
          />
          <circle cx="16" cy="16" r="3.6" stroke="#FFFFFF" strokeWidth="2.1" />
          <circle cx="20.6" cy="11.4" r="1.1" fill="#FFFFFF" />
        </svg>
      );
    case 'FACEBOOK':
      return (
        <svg {...common}>
          <rect width="32" height="32" rx="8" fill="#1877F2" />
          <path
            d="M18.2 25v-7.5h2.5l.4-3h-2.9v-1.9c0-.9.3-1.5 1.5-1.5h1.5V8.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 3.9v2.3h-2.5v3h2.5V25h3.1z"
            fill="#FFFFFF"
          />
        </svg>
      );
  }
}
