import { WorkbenchClient } from '@/components/WorkbenchClient';

export default function HomePage() {
  const initialBrand = {
    appName: process.env.NEXT_PUBLIC_BRAND_NAME ?? '羽泰企业自媒体工作台',
    primaryColor: process.env.NEXT_PUBLIC_BRAND_PRIMARY ?? '#0f4c81',
    logoUrl: '',
    copyright: '羽泰企业自媒体 · 私有化全平台工作台',
  };

  return <WorkbenchClient initialBrand={initialBrand} />;
}
