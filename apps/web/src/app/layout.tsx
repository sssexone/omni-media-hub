import type { Metadata } from 'next';
import './globals.css';

const brandName =
  process.env.NEXT_PUBLIC_BRAND_NAME ?? '羽泰企业自媒体工作台';

export const metadata: Metadata = {
  title: `${brandName} - 企业级全平台中控`,
  description: '多租户自媒体内容分发中控、企业审批流与数据监控工作台',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="zh-CN">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
