'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  PLATFORMS,
  PLATFORM_SPECS,
  type BrandConfig,
  type Platform,
  type TenantRole,
} from '@omni/shared';
import {
  BarChart3,
  CheckCircle2,
  Chrome,
  Clapperboard,
  FileText,
  Image as ImageIcon,
  LogIn,
  LogOut,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCog,
  Users,
  Video,
  X,
  XCircle,
} from 'lucide-react';
import { PlatformIcon } from './PlatformIcon';
import { AnimatedKpiCard } from './AnimatedKpiCard';

const API_BASE = '';
const DEFAULT_SLUG = process.env.NEXT_PUBLIC_TENANT_SLUG ?? 'yutai';

interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: TenantRole;
}

interface OverviewData {
  tenant: { id: string; name: string; slug: string; brandConfig: BrandConfig };
  lastSyncedAt?: string;
  syncIntervalMinutes?: number;
  summary: {
    totalViews: number;
    totalLikes: number;
    totalComments: number;
    totalShares: number;
    totalFollowersDelta: number;
    totalAccounts: number;
    activeAccounts: number;
    expiredAccounts: number;
    activePlatforms: number;
  };
  platforms: Array<{
    platform: Platform;
    label: string;
    region: 'DOMESTIC' | 'OVERSEAS';
    accountCount: number;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    followersDelta: number;
  }>;
  accounts: Array<{
    id: string;
    platform: Platform;
    platformLabel: string;
    nickname: string;
    accountUid: string;
    loginStatus: string;
    publishedCount: number;
    views: number;
    likes: number;
    comments: number;
    shares: number;
    followersDelta: number;
  }>;
  contents?: Array<{
    id: string;
    title: string;
    mediaType: string;
    totalViews: number;
    totalLikes: number;
    totalComments: number;
    totalShares: number;
    distributionCount: number;
    breakdown: Array<{
      taskId: string;
      platform: Platform;
      platformLabel: string;
      accountNickname: string;
      views: number;
      likes: number;
      comments: number;
      shares: number;
    }>;
  }>;
  recentComments?: Array<{
    id: string;
    platform: Platform;
    platformLabel: string;
    accountNickname: string;
    assetTitle: string;
    authorName: string;
    content: string;
    sentiment: 'HIGH_INTENT' | 'POSITIVE' | 'NEUTRAL' | 'NEGATIVE';
    likeCount: number;
    commentedAt: string;
  }>;
}

interface UploadedMedia {
  url: string;
  filename: string;
  mimeType: string;
  size: number;
  mediaKind: 'IMAGE' | 'VIDEO';
}

interface AssetRecord {
  id: string;
  title: string;
  mediaType: string;
  mediaFiles?: string[];
  rawScript?: string;
  platformDrafts: Array<{
    id: string;
    platform: Platform;
    title: string;
    body: string;
    tags: string[];
  }>;
  approvalInstances: Array<{ id: string; status: string }>;
}

interface ApprovalRecord {
  id: string;
  status: string;
  currentStep: number;
  asset: { id: string; title: string; mediaType: string };
}

interface SocialAccountRecord {
  id: string;
  platform: Platform;
  nickname: string;
  accountUid: string;
  loginStatus: string;
}

interface MemberRecord {
  id: string;
  role: TenantRole;
  email: string;
  name: string;
}

type TabKey = 'dashboard' | 'assets' | 'approvals' | 'accounts' | 'members' | 'brand';

function formatNum(n: number): string {
  if (n >= 10000) return `${(n / 10000).toFixed(1)}w`;
  return n.toLocaleString('zh-CN');
}

function getRoleLabel(role?: TenantRole): string {
  if (role === 'OWNER' || role === 'ADMIN') return '管理员';
  if (role === 'REVIEWER') return '社媒审核专员';
  if (role === 'OPERATOR' || role === 'EDITOR') return '社媒运营专员';
  return '员工';
}

function getAllowedTabs(role?: TenantRole): Array<{ key: TabKey; label: string; icon: typeof BarChart3 }> {
  if (!role) return [];
  if (role === 'OWNER' || role === 'ADMIN') {
    return [
      { key: 'dashboard', label: '全平台看板', icon: BarChart3 },
      { key: 'accounts', label: '多账号矩阵', icon: Users },
      { key: 'members', label: '成员与权限', icon: UserCog },
      { key: 'brand', label: '白标与 Logo', icon: Palette },
    ];
  }
  if (role === 'OPERATOR' || role === 'EDITOR') {
    return [
      { key: 'dashboard', label: '全平台看板', icon: BarChart3 },
      { key: 'assets', label: '内容生产', icon: FileText },
    ];
  }
  if (role === 'REVIEWER') {
    return [
      { key: 'dashboard', label: '全平台看板', icon: BarChart3 },
      { key: 'approvals', label: '审批中心', icon: ShieldCheck },
    ];
  }
  return [{ key: 'dashboard', label: '全平台看板', icon: BarChart3 }];
}

export function WorkbenchClient({
  initialBrand,
}: {
  initialBrand: BrandConfig;
}) {
  const [brand, setBrand] = useState<BrandConfig>(initialBrand);
  const [token, setToken] = useState<string>('');
  const [user, setUser] = useState<SessionUser | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showExtModal, setShowExtModal] = useState(false);
  const [notice, setNotice] = useState<string>('');

  // Public overview + live polling
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [filterPlatform, setFilterPlatform] = useState<Platform | 'ALL'>('ALL');
  const [commentFilter, setCommentFilter] = useState<'ALL' | 'HIGH_INTENT' | 'POSITIVE' | 'NEGATIVE'>('ALL');
  const [liveMode, setLiveMode] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [lastUpdatedText, setLastUpdatedText] = useState<string>('刚刚');

  // Login form
  const [email, setEmail] = useState('admin@yutai.local');
  const [password, setPassword] = useState('Yutai@123456');

  // Authenticated workspace data
  const [assets, setAssets] = useState<AssetRecord[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([]);
  const [accounts, setAccounts] = useState<SocialAccountRecord[]>([]);
  const [members, setMembers] = useState<MemberRecord[]>([]);

  // Content + multimedia + AI video form
  const [rawTitle, setRawTitle] = useState('');
  const [rawScript, setRawScript] = useState('');
  const [uploadedMedia, setUploadedMedia] = useState<UploadedMedia[]>([]);
  const [uploading, setUploading] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [selectedPlatforms, setSelectedPlatforms] = useState<Platform[]>([
    'XIAOHONGSHU',
    'DOUYIN',
    'WECHAT_CHANNELS',
    'BILIBILI',
  ]);
  const [adaptedDrafts, setAdaptedDrafts] = useState<
    Array<{
      platform: Platform;
      title: string;
      body: string;
      tags: string[];
      valid: boolean;
      errors: string[];
    }>
  >([]);

  // Local AI video generation reserved form
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoRatio, setVideoRatio] = useState<'9:16' | '16:9' | '1:1'>('9:16');
  const [videoJobInfo, setVideoJobInfo] = useState<string>('');

  // Add new matrix account form
  const [newAccPlatform, setNewAccPlatform] = useState<Platform>('XIAOHONGSHU');
  const [newAccNickname, setNewAccNickname] = useState('');
  const [newAccUid, setNewAccUid] = useState('');

  // Add new custom staff member form (Owner/Admin only)
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberPassword, setNewMemberPassword] = useState('Yutai@123456');
  const [newMemberRole, setNewMemberRole] = useState<TenantRole>('OPERATOR');

  const isAdmin = user?.role === 'OWNER' || user?.role === 'ADMIN';
  const canDownloadExt =
    user?.role === 'OWNER' ||
    user?.role === 'ADMIN' ||
    user?.role === 'OPERATOR' ||
    user?.role === 'EDITOR';
  const visibleTabs = getAllowedTabs(user?.role);

  const fetchOverview = useCallback(async () => {
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/analytics/overview?slug=${DEFAULT_SLUG}`,
      );
      if (res.ok) {
        const data = (await res.json()) as OverviewData;
        setOverview(data);
        setLastUpdatedText(
          new Date().toLocaleTimeString('zh-CN', { hour12: false }),
        );
        if (data.tenant?.brandConfig) {
          setBrand((prev) => ({ ...prev, ...data.tenant.brandConfig }));
        }
      }
    } catch {
      // Ignore transient errors while API starts
    }
  }, []);

  const fetchWorkspace = useCallback(async (jwt: string, role: TenantRole) => {
    const headers = { Authorization: `Bearer ${jwt}` };
    const reqs: Promise<void>[] = [];

    if (role === 'OPERATOR' || role === 'EDITOR' || role === 'OWNER' || role === 'ADMIN') {
      reqs.push(
        fetch(`${API_BASE}/api/v1/assets`, { headers }).then(async (r) => {
          if (r.ok) setAssets(await r.json());
        }),
      );
    }
    if (role === 'REVIEWER' || role === 'OWNER' || role === 'ADMIN') {
      reqs.push(
        fetch(`${API_BASE}/api/v1/approvals`, { headers }).then(async (r) => {
          if (r.ok) setApprovals(await r.json());
        }),
      );
    }
    if (role === 'OWNER' || role === 'ADMIN') {
      reqs.push(
        fetch(`${API_BASE}/api/v1/publish/accounts`, { headers }).then(async (r) => {
          if (r.ok) setAccounts(await r.json());
        }),
        fetch(`${API_BASE}/api/v1/tenants/members`, { headers }).then(async (r) => {
          if (r.ok) setMembers(await r.json());
        }),
      );
    }
    await Promise.all(reqs);
  }, []);

  useEffect(() => {
    void fetchOverview();
    const savedToken = localStorage.getItem('omni_token');
    const savedUser = localStorage.getItem('omni_user');
    if (savedToken && savedUser) {
      const parsedUser = JSON.parse(savedUser) as SessionUser;
      setToken(savedToken);
      setUser(parsedUser);
      void fetchWorkspace(savedToken, parsedUser.role);
    }
  }, [fetchOverview, fetchWorkspace]);

  useEffect(() => {
    if (!liveMode) return;
    const timer = setInterval(() => {
      void fetchOverview();
    }, 15000);
    return () => clearInterval(timer);
  }, [liveMode, fetchOverview]);

  async function handleManualSync() {
    setSyncing(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/v1/analytics/sync?slug=${DEFAULT_SLUG}`,
        { method: 'POST' },
      );
      if (res.ok) {
        const info = await res.json();
        await fetchOverview();
        setNotice(info.message ?? '数据已同步刷新');
      }
    } finally {
      setSyncing(false);
    }
  }

  async function handleLogin(loginEmail = email, loginPassword = password) {
    setNotice('');
    try {
      const res = await fetch(`${API_BASE}/api/v1/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          tenantSlug: DEFAULT_SLUG,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setNotice(data.message ?? '登录失败');
        return;
      }
      localStorage.setItem('omni_token', data.accessToken);
      localStorage.setItem('omni_user', JSON.stringify(data.user));
      setToken(data.accessToken);
      setUser(data.user);
      setShowLoginModal(false);

      // Navigate cleanly to the role's primary workspace tab
      const role = data.user.role as TenantRole;
      if (role === 'OPERATOR' || role === 'EDITOR') setActiveTab('assets');
      else if (role === 'REVIEWER') setActiveTab('approvals');
      else setActiveTab('dashboard');

      if (data.tenant?.brandConfig) {
        setBrand((prev) => ({ ...prev, ...data.tenant.brandConfig }));
      }
      await Promise.all([fetchWorkspace(data.accessToken, role), fetchOverview()]);
      setNotice(`已登录：${data.user.name}（${getRoleLabel(role)}）`);
    } catch {
      setNotice('无法连接后端 API（请确认 http://localhost:4000 已启动）');
    }
  }

  function handleLogout() {
    localStorage.removeItem('omni_token');
    localStorage.removeItem('omni_user');
    setToken('');
    setUser(null);
    setActiveTab('dashboard');
  }

  async function handleFileUpload(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    setNotice('');
    try {
      for (const file of Array.from(files)) {
        const formData = new FormData();
        formData.append('file', file);
        const res = await fetch(`${API_BASE}/api/v1/media/upload`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          body: formData,
        });
        const data = await res.json();
        if (res.ok) {
          setUploadedMedia((prev) => [...prev, data as UploadedMedia]);
        } else {
          setNotice(data.message ?? `上传 ${file.name} 失败`);
        }
      }
    } finally {
      setUploading(false);
    }
  }

  async function handleLogoUpload(files: FileList | null) {
    const file = files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setNotice('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(`${API_BASE}/api/v1/media/upload`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });
      const data = await res.json();
      if (res.ok && data.url) {
        setBrand((prev) => ({ ...prev, logoUrl: data.url }));
        setNotice('企业 Logo 上传成功，请点击「保存白标配置」使其永久生效');
      } else {
        setNotice(data.message ?? 'Logo 上传失败');
      }
    } finally {
      setUploadingLogo(false);
    }
  }

  async function handleGenerateVideo() {
    if (!videoPrompt.trim()) {
      setNotice('请先输入 AI 视频生成提示词');
      return;
    }
    const res = await fetch(`${API_BASE}/api/v1/ai/video/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        prompt: videoPrompt,
        aspectRatio: videoRatio,
        durationSeconds: 5,
        referenceImageUrl: uploadedMedia.find((m) => m.mediaKind === 'IMAGE')?.url,
      }),
    });
    const data = await res.json();
    setVideoJobInfo(`[${data.status}] 任务号 ${data.jobId}：${data.message}`);
  }

  async function handleAiAdapt() {
    if (!rawTitle.trim() || !rawScript.trim()) {
      setNotice('请先填写内容标题与脚本文案');
      return;
    }
    const res = await fetch(`${API_BASE}/api/v1/ai/adapt`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        rawTitle,
        rawScript,
        platforms: selectedPlatforms,
        tags: ['羽泰', '企业自媒体'],
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setAdaptedDrafts(data.drafts ?? []);
      setNotice(`已生成 ${data.drafts?.length ?? 0} 个平台适配文案（模式：${data.mode}）`);
    } else {
      setNotice(data.message ?? 'AI 适配失败');
    }
  }

  async function handleCreateAndSubmit() {
    if (!rawTitle.trim()) {
      setNotice('请先填写内容标题');
      return;
    }
    const hasVideo = uploadedMedia.some((m) => m.mediaKind === 'VIDEO');
    const mediaType = hasVideo
      ? 'VIDEO'
      : uploadedMedia.length > 0
        ? 'IMAGE_TEXT'
        : 'ARTICLE';

    const assetRes = await fetch(`${API_BASE}/api/v1/assets`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        title: rawTitle,
        mediaType,
        mediaFiles: uploadedMedia.map((m) => m.url),
        rawScript,
      }),
    });
    const asset = await assetRes.json();
    if (!assetRes.ok) {
      setNotice(asset.message ?? '创建资产失败');
      return;
    }

    for (const draft of adaptedDrafts) {
      if (!draft.valid) continue;
      await fetch(`${API_BASE}/api/v1/assets/${asset.id}/drafts`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          platform: draft.platform,
          title: draft.title,
          body: draft.body,
          tags: draft.tags,
        }),
      });
    }

    await fetch(`${API_BASE}/api/v1/approvals/submit/${asset.id}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
    });

    setRawTitle('');
    setRawScript('');
    setUploadedMedia([]);
    setAdaptedDrafts([]);
    setNotice('多媒体内容已创建并提交至社媒审核专员');
    if (user) await fetchWorkspace(token, user.role);
  }

  async function handleReview(instanceId: string, action: 'APPROVE' | 'REJECT') {
    const res = await fetch(`${API_BASE}/api/v1/approvals/${instanceId}/review`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        action,
        comment: action === 'APPROVE' ? '审核通过，准予分发' : '内容需调整',
      }),
    });
    if (res.ok) {
      setNotice(action === 'APPROVE' ? '审批已通过' : '已驳回审批');
      if (user) await fetchWorkspace(token, user.role);
    } else {
      const err = await res.json();
      setNotice(err.message ?? '审批操作失败');
    }
  }

  async function handleAddAccount() {
    if (!newAccNickname.trim() || !newAccUid.trim()) {
      setNotice('请填写账号昵称和唯一 UID');
      return;
    }
    const res = await fetch(`${API_BASE}/api/v1/publish/accounts`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        platform: newAccPlatform,
        nickname: newAccNickname,
        accountUid: newAccUid,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setNewAccNickname('');
      setNewAccUid('');
      setNotice(`已添加 ${PLATFORM_SPECS[newAccPlatform].label} 矩阵账号：${data.nickname}`);
      if (user) await Promise.all([fetchWorkspace(token, user.role), fetchOverview()]);
    } else {
      setNotice(data.message ?? '添加账号失败');
    }
  }

  async function handleDeleteAccount(id: string) {
    const res = await fetch(`${API_BASE}/api/v1/publish/accounts/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setNotice('账号已移除');
      if (user) await Promise.all([fetchWorkspace(token, user.role), fetchOverview()]);
    } else {
      const data = await res.json();
      setNotice(data.message ?? '删除失败');
    }
  }

  async function handleAddMember() {
    if (!newMemberName.trim() || !newMemberEmail.trim() || newMemberPassword.length < 6) {
      setNotice('请填写成员姓名、邮箱与至少 6 位密码');
      return;
    }
    const res = await fetch(`${API_BASE}/api/v1/tenants/members`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        name: newMemberName,
        email: newMemberEmail,
        password: newMemberPassword,
        role: newMemberRole,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setNewMemberName('');
      setNewMemberEmail('');
      setNotice(`已创建 ${getRoleLabel(data.role)} 账号：${data.name} (${data.email})`);
      if (user) await fetchWorkspace(token, user.role);
    } else {
      setNotice(data.message ?? '创建账号失败');
    }
  }

  async function handleDeleteMember(id: string) {
    const res = await fetch(`${API_BASE}/api/v1/tenants/members/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      setNotice('成员账号已移除');
      if (user) await fetchWorkspace(token, user.role);
    } else {
      const data = await res.json();
      setNotice(data.message ?? '移除失败');
    }
  }

  async function handleUpdateBrand() {
    const res = await fetch(`${API_BASE}/api/v1/tenants/brand`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(brand),
    });
    if (res.ok) {
      setNotice('企业白标与 Logo 配置已保存并即时生效');
      await fetchOverview();
    } else {
      const err = await res.json();
      setNotice(err.message ?? '保存失败');
    }
  }

  const filteredAccounts =
    overview?.accounts.filter(
      (a) => filterPlatform === 'ALL' || a.platform === filterPlatform,
    ) ?? [];

  const maxPlatformViews = Math.max(
    1,
    ...(overview?.platforms.map((p) => p.views) ?? [1]),
  );

  const totalInteractions =
    (overview?.summary.totalLikes ?? 0) +
    (overview?.summary.totalComments ?? 0) +
    (overview?.summary.totalShares ?? 0);

  return (
    <div
      className="cyber-bg min-h-screen text-slate-100"
      style={{ '--brand-primary': brand.primaryColor || '#38bdf8' } as React.CSSProperties}
    >
      {/* Clean Minimal Navbar: Public view only shows Brand + Login; Backend nav appears ONLY after login and filtered by Role */}
      <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/75 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-6 py-3.5">
          <button
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-3 text-left"
          >
            {brand.logoUrl ? (
              <img
                src={brand.logoUrl}
                alt={brand.appName}
                className="h-9 w-9 rounded-lg border border-slate-700/80 bg-slate-900 object-contain p-0.5 shadow-sm"
              />
            ) : (
              <div
                className="flex h-9 w-9 items-center justify-center rounded-lg font-bold text-white shadow-md"
                style={{
                  background: `linear-gradient(135deg, var(--brand-primary), #6366f1)`,
                }}
              >
                {brand.appName.slice(0, 1)}
              </div>
            )}
            <div>
              <h1 className="text-base font-semibold tracking-wide text-white">
                {brand.appName}
              </h1>
              <p className="text-[11px] text-slate-400">
                {brand.copyright || '多租户企业自媒体数据看板'}
              </p>
            </div>
          </button>

          {/* Role-filtered backend navigation (completely hidden when logged out!) */}
          {user && (
            <nav className="flex flex-wrap items-center gap-1.5">
              {visibleTabs.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => setActiveTab(item.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition ${
                      active
                        ? 'text-white shadow-md'
                        : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                    }`}
                    style={
                      active
                        ? {
                            background: `linear-gradient(135deg, var(--brand-primary), #4f46e5)`,
                          }
                        : undefined
                    }
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2.5 text-sm">
            {canDownloadExt && (
              <button
                onClick={() => setShowExtModal(true)}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <Chrome className="h-3.5 w-3.5" />
                下载插件
              </button>
            )}
            {user ? (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setShowLoginModal(true)}
                  className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
                >
                  {user.name} · {getRoleLabel(user.role)}
                </button>
                <button
                  onClick={handleLogout}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  退出
                </button>
              </div>
            ) : (
              <button
                onClick={() => setShowLoginModal(true)}
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-medium text-white shadow-md transition hover:opacity-90"
                style={{
                  background: `linear-gradient(135deg, var(--brand-primary), #4f46e5)`,
                }}
              >
                <LogIn className="h-3.5 w-3.5" />
                管理员 / 员工登录
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-6 py-6">
        {notice && (
          <div className="flex items-center justify-between rounded-xl border border-sky-500/30 bg-sky-500/10 px-4 py-2.5 text-sm text-sky-200 backdrop-blur">
            <span>{notice}</span>
            <button onClick={() => setNotice('')} className="text-sky-400 hover:text-white">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* VIEW 1: PUBLIC REAL-TIME 3D DATA DASHBOARD */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* Live Telemetry Status Bar */}
            <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-2.5 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="inline-flex items-center gap-2 font-medium text-emerald-300">
                  <span className="live-dot relative inline-block h-2 w-2 rounded-full bg-emerald-400" />
                  {liveMode ? 'LIVE 实时看板（15秒自动刷新）' : '自动刷新已暂停'}
                </span>
                <span className="text-slate-400">
                  上次同步：{lastUpdatedText} · 默认后台采集：每 {overview?.syncIntervalMinutes ?? 30} 分钟
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setLiveMode((v) => !v)}
                  className="rounded-lg border border-slate-700 bg-slate-900/70 px-2.5 py-1 text-slate-300 hover:border-slate-500"
                >
                  {liveMode ? '暂停自动刷新' : '开启实时刷新'}
                </button>
                <button
                  onClick={() => void handleManualSync()}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1 font-medium text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  {syncing ? '同步中...' : '立即同步'}
                </button>
              </div>
            </div>

            {/* 3D Holographic Animated KPI Cards */}
            <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <AnimatedKpiCard
                label="全网累计播放 / 曝光量"
                value={overview?.summary.totalViews ?? 0}
                accentColor="#38bdf8"
                gradientClass="from-white via-sky-200 to-cyan-300"
                bars={[38, 62, 50, 88, 72, 100]}
                subtitle={
                  <span className="text-emerald-400">
                    覆盖 {overview?.summary.activePlatforms ?? 0} / 10 个活跃平台
                  </span>
                }
              />

              <AnimatedKpiCard
                label="全网总互动量"
                value={totalInteractions}
                accentColor="#818cf8"
                gradientClass="from-white via-indigo-200 to-purple-300"
                bars={[45, 58, 82, 66, 94, 78]}
                subtitle={
                  <span>
                    赞 {formatNum(overview?.summary.totalLikes ?? 0)} · 评{' '}
                    {formatNum(overview?.summary.totalComments ?? 0)} · 转{' '}
                    {formatNum(overview?.summary.totalShares ?? 0)}
                  </span>
                }
              />

              <AnimatedKpiCard
                label="矩阵账号总数"
                value={overview?.summary.totalAccounts ?? 0}
                suffix=" 个"
                accentColor="#f59e0b"
                gradientClass="from-white via-amber-200 to-orange-300"
                bars={[52, 70, 64, 80, 74, 92]}
                subtitle={
                  <span>
                    <span className="text-emerald-400">
                      {overview?.summary.activeAccounts ?? 0} 在线
                    </span>
                    {(overview?.summary.expiredAccounts ?? 0) > 0 && (
                      <span className="ml-2 text-amber-400">
                        {overview?.summary.expiredAccounts} 需重新扫码
                      </span>
                    )}
                  </span>
                }
              />

              <AnimatedKpiCard
                label="本期净增粉丝"
                value={overview?.summary.totalFollowersDelta ?? 0}
                prefix="+"
                accentColor="#10b981"
                gradientClass="from-emerald-200 via-teal-200 to-cyan-200"
                bars={[30, 48, 62, 76, 86, 100]}
                subtitle={<span>全平台多账号实时汇总</span>}
              />
            </section>

            {/* 10 Platforms 3D Matrix Cards */}
            <section className="glass-panel rounded-2xl p-6">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    10 大平台全矩阵监控（点击卡片筛选该平台下所有账号）
                  </h2>
                  <p className="text-xs text-slate-400">
                    单平台多账号汇总呈现 · 支持小红书、抖音、视频号、B站、YouTube 等全矩阵
                  </p>
                </div>
                {filterPlatform !== 'ALL' && (
                  <button
                    onClick={() => setFilterPlatform('ALL')}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-200 hover:border-slate-500"
                  >
                    查看全部平台
                  </button>
                )}
              </div>

              <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
                {(overview?.platforms ?? []).map((p) => {
                  const selected = filterPlatform === p.platform;
                  const ratio = Math.round((p.views / maxPlatformViews) * 100);
                  return (
                    <button
                      key={p.platform}
                      type="button"
                      onClick={() =>
                        setFilterPlatform(selected ? 'ALL' : p.platform)
                      }
                      className={`card-3d rounded-xl p-4 text-left ${
                        selected ? 'ring-2 ring-sky-400' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <PlatformIcon platform={p.platform} size={26} />
                          <span className="text-sm font-semibold text-white">
                            {p.label}
                          </span>
                        </div>
                        <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                          {p.accountCount} 号
                        </span>
                      </div>
                      <p className="mt-3 text-xl font-bold text-white">
                        {formatNum(p.views)}
                      </p>
                      <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${Math.max(ratio, p.views > 0 ? 8 : 0)}%`,
                            background: `linear-gradient(90deg, var(--brand-primary), #818cf8)`,
                          }}
                        />
                      </div>
                      <div className="mt-2 flex justify-between text-[11px] text-slate-400">
                        <span>赞 {formatNum(p.likes)}</span>
                        <span className="text-emerald-400">
                          粉 +{formatNum(p.followersDelta)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Multi-Account Detailed Performance Table */}
            <section className="glass-panel rounded-2xl p-6">
              <div className="mb-4">
                <h2 className="text-base font-semibold text-white">
                  矩阵账号数据明细（
                  {filterPlatform === 'ALL'
                    ? `全部 ${filteredAccounts.length} 个账号`
                    : `${PLATFORM_SPECS[filterPlatform].label} · ${filteredAccounts.length} 个账号`}
                  ）
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="pb-3 font-medium">平台</th>
                      <th className="pb-3 font-medium">账号名称 / UID</th>
                      <th className="pb-3 text-right font-medium">播放 / 曝光</th>
                      <th className="pb-3 text-right font-medium">点赞</th>
                      <th className="pb-3 text-right font-medium">评论</th>
                      <th className="pb-3 text-right font-medium">转发</th>
                      <th className="pb-3 text-right font-medium">净增粉丝</th>
                      <th className="pb-3 text-right font-medium">登录状态</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {filteredAccounts.map((acc) => (
                      <tr key={acc.id} className="transition hover:bg-slate-800/40">
                        <td className="py-3">
                          <div className="inline-flex items-center gap-2">
                            <PlatformIcon platform={acc.platform} size={22} />
                            <span className="text-xs font-medium text-slate-200">
                              {acc.platformLabel}
                            </span>
                          </div>
                        </td>
                        <td className="py-3">
                          <div className="font-medium text-white">{acc.nickname}</div>
                          <div className="text-xs text-slate-500">{acc.accountUid}</div>
                        </td>
                        <td className="py-3 text-right font-semibold text-sky-300">
                          {formatNum(acc.views)}
                        </td>
                        <td className="py-3 text-right text-slate-300">
                          {formatNum(acc.likes)}
                        </td>
                        <td className="py-3 text-right text-slate-300">
                          {formatNum(acc.comments)}
                        </td>
                        <td className="py-3 text-right text-slate-300">
                          {formatNum(acc.shares)}
                        </td>
                        <td className="py-3 text-right font-medium text-emerald-400">
                          +{formatNum(acc.followersDelta)}
                        </td>
                        <td className="py-3 text-right">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              acc.loginStatus === 'ACTIVE'
                                ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300'
                                : 'border border-amber-500/30 bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {acc.loginStatus === 'ACTIVE' ? '正常在线' : '需重新扫码'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Per-Content Cross-Platform Performance & Captured Comments Center */}
            <section className="grid gap-6 lg:grid-cols-2">
              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    单条作品跨平台数据表现
                  </h2>
                  <p className="text-xs text-slate-400">
                    查看同一条内容分发到各平台后的独立曝光量、点赞与评论对比
                  </p>
                </div>

                {(overview?.contents ?? []).map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border border-slate-800 bg-slate-900/65 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-white">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 text-xs text-slate-400">
                          已分发 {item.distributionCount} 个账号 · 总曝光{' '}
                          <span className="font-semibold text-sky-300">
                            {formatNum(item.totalViews)}
                          </span>{' '}
                          · 总评论{' '}
                          <span className="font-semibold text-indigo-300">
                            {formatNum(item.totalComments)}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5 border-t border-slate-800/80 pt-2.5">
                      {item.breakdown.slice(0, 6).map((b) => (
                        <div
                          key={b.taskId}
                          className="flex items-center justify-between text-xs"
                        >
                          <div className="inline-flex items-center gap-2 text-slate-200">
                            <PlatformIcon platform={b.platform} size={18} />
                            <span>{b.accountNickname}</span>
                          </div>
                          <div className="flex items-center gap-3 text-slate-400">
                            <span>
                              曝光 <strong className="text-sky-300">{formatNum(b.views)}</strong>
                            </span>
                            <span>
                              赞 <strong className="text-slate-200">{formatNum(b.likes)}</strong>
                            </span>
                            <span>
                              评 <strong className="text-indigo-300">{formatNum(b.comments)}</strong>
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="glass-panel rounded-2xl p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-semibold text-white">
                      全网评论内容采集与 AI 意向洞察
                    </h2>
                    <p className="text-xs text-slate-400">
                      自动归集各平台评论正文，高亮识别高意向询盘与客户反馈
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-xs">
                    {[
                      { key: 'ALL', label: '全部' },
                      { key: 'HIGH_INTENT', label: '🔥 高意向' },
                      { key: 'POSITIVE', label: '👍 好评' },
                      { key: 'NEGATIVE', label: '⚠️ 需关注' },
                    ].map((f) => (
                      <button
                        key={f.key}
                        onClick={() =>
                          setCommentFilter(
                            f.key as 'ALL' | 'HIGH_INTENT' | 'POSITIVE' | 'NEGATIVE',
                          )
                        }
                        className={`rounded-lg px-2.5 py-1 font-medium transition ${
                          commentFilter === f.key
                            ? 'bg-sky-500/25 text-sky-200 border border-sky-400/50'
                            : 'bg-slate-900/70 text-slate-400 border border-slate-800 hover:text-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-3">
                  {(overview?.recentComments ?? [])
                    .filter(
                      (c) =>
                        (filterPlatform === 'ALL' || c.platform === filterPlatform) &&
                        (commentFilter === 'ALL' || c.sentiment === commentFilter),
                    )
                    .map((c) => (
                      <div
                        key={c.id}
                        className="rounded-xl border border-slate-800 bg-slate-900/65 p-3.5 text-sm"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-2">
                            <PlatformIcon platform={c.platform} size={20} />
                            <span className="font-medium text-white">
                              {c.authorName}
                            </span>
                            <span className="text-xs text-slate-500">
                              @ {c.accountNickname}
                            </span>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                              c.sentiment === 'HIGH_INTENT'
                                ? 'border border-rose-500/40 bg-rose-500/15 text-rose-300'
                                : c.sentiment === 'POSITIVE'
                                  ? 'border border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                  : c.sentiment === 'NEGATIVE'
                                    ? 'border border-amber-500/40 bg-amber-500/15 text-amber-300'
                                    : 'bg-slate-800 text-slate-300'
                            }`}
                          >
                            {c.sentiment === 'HIGH_INTENT'
                              ? '🔥 高意向询盘'
                              : c.sentiment === 'POSITIVE'
                                ? '👍 正面好评'
                                : c.sentiment === 'NEGATIVE'
                                  ? '⚠️ 需人工跟进'
                                  : '普通评论'}
                          </span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-slate-200">
                          {c.content}
                        </p>
                        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                          <span className="truncate">所属作品：{c.assetTitle}</span>
                          <span>👍 {c.likeCount}</span>
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </section>
          </div>
        )}

        {/* VIEW 2: CONTENT PRODUCTION (OPERATOR / EDITOR) */}
        {activeTab === 'assets' && token && (
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="space-y-5">
              <div className="glass-panel rounded-2xl p-5 space-y-4">
                <h2 className="text-base font-semibold text-white">
                  新建多媒体内容 & AI 多平台适配
                </h2>
                <input
                  value={rawTitle}
                  onChange={(e) => setRawTitle(e.target.value)}
                  placeholder="内容主题标题（例：羽泰 2026 智造峰会亮点回顾）"
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500"
                />
                <textarea
                  rows={3}
                  value={rawScript}
                  onChange={(e) => setRawScript(e.target.value)}
                  placeholder="输入原始脚本文案..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500"
                />

                <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/50 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-medium text-slate-300">
                      <Upload className="h-4 w-4 text-sky-400" />
                      上传图片 / 视频素材（支持多图或 MP4/MOV 视频）
                    </div>
                    <label className="cursor-pointer rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700">
                      {uploading ? '上传中...' : '选择文件'}
                      <input
                        type="file"
                        multiple
                        accept="image/*,video/*"
                        className="hidden"
                        onChange={(e) => void handleFileUpload(e.target.files)}
                      />
                    </label>
                  </div>

                  {uploadedMedia.length > 0 && (
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                      {uploadedMedia.map((m, idx) => (
                        <div
                          key={`${m.url}-${idx}`}
                          className="overflow-hidden rounded-lg border border-slate-700 bg-slate-900"
                        >
                          {m.mediaKind === 'VIDEO' ? (
                            <video src={m.url} controls className="h-24 w-full object-cover" />
                          ) : (
                            <img src={m.url} alt={m.filename} className="h-24 w-full object-cover" />
                          )}
                          <div className="flex items-center justify-between px-2 py-1 text-[11px] text-slate-300">
                            <span className="inline-flex items-center gap-1 truncate">
                              {m.mediaKind === 'VIDEO' ? (
                                <Video className="h-3 w-3 shrink-0 text-sky-400" />
                              ) : (
                                <ImageIcon className="h-3 w-3 shrink-0 text-emerald-400" />
                              )}
                              <span className="truncate">{m.filename}</span>
                            </span>
                            <button
                              onClick={() =>
                                setUploadedMedia((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="text-slate-400 hover:text-rose-400"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2">
                  {PLATFORMS.map((p) => {
                    const checked = selectedPlatforms.includes(p);
                    return (
                      <button
                        key={p}
                        type="button"
                        onClick={() =>
                          setSelectedPlatforms((prev) =>
                            checked ? prev.filter((x) => x !== p) : [...prev, p],
                          )
                        }
                        className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                          checked
                            ? 'border-sky-400 bg-sky-500/20 text-white'
                            : 'border-slate-700 bg-slate-900/60 text-slate-400 hover:border-slate-500'
                        }`}
                      >
                        <PlatformIcon platform={p} size={16} />
                        {PLATFORM_SPECS[p].label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2">
                  <button
                    onClick={() => void handleAiAdapt()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-slate-700"
                  >
                    <Sparkles className="h-4 w-4 text-sky-400" />
                    AI 一键适配文案
                  </button>
                  <button
                    onClick={() => void handleCreateAndSubmit()}
                    className="rounded-lg px-4 py-2 text-sm font-medium text-white shadow-md"
                    style={{
                      background: `linear-gradient(135deg, var(--brand-primary), #4f46e5)`,
                    }}
                  >
                    保存并提交审核
                  </button>
                </div>

                {adaptedDrafts.length > 0 && (
                  <div className="space-y-2 border-t border-slate-800 pt-3">
                    {adaptedDrafts.map((d) => (
                      <div
                        key={d.platform}
                        className="rounded-lg border border-slate-800 bg-slate-900/70 p-3 text-xs"
                      >
                        <div className="flex items-center justify-between font-medium">
                          <span className="inline-flex items-center gap-1.5 text-white">
                            <PlatformIcon platform={d.platform} size={16} />
                            {PLATFORM_SPECS[d.platform].label}
                          </span>
                          <span className={d.valid ? 'text-emerald-400' : 'text-rose-400'}>
                            {d.valid ? '校验通过' : d.errors.join('；')}
                          </span>
                        </div>
                        <p className="mt-1 font-medium text-slate-200">{d.title}</p>
                        <p className="mt-0.5 text-slate-400 line-clamp-2">{d.body}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="glass-panel rounded-2xl p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Clapperboard className="h-4 w-4 text-indigo-400" />
                    <h3 className="text-sm font-semibold text-white">
                      本地 AI 视频生成（接口已预留）
                    </h3>
                  </div>
                  <span className="rounded-full border border-indigo-500/30 bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-medium text-indigo-300">
                    ComfyUI / Wan2.1 兼容
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <input
                    value={videoPrompt}
                    onChange={(e) => setVideoPrompt(e.target.value)}
                    placeholder="输入画面提示词（例：科技感工业产线航拍）"
                    className="min-w-[200px] flex-1 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-xs text-white placeholder-slate-500"
                  />
                  <select
                    value={videoRatio}
                    onChange={(e) =>
                      setVideoRatio(e.target.value as '9:16' | '16:9' | '1:1')
                    }
                    className="rounded-lg border border-slate-700 bg-slate-900/80 px-2.5 py-2 text-xs text-slate-200"
                  >
                    <option value="9:16">9:16 竖屏</option>
                    <option value="16:9">16:9 横屏</option>
                    <option value="1:1">1:1 方形</option>
                  </select>
                  <button
                    onClick={() => void handleGenerateVideo()}
                    className="rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500"
                  >
                    调用预留接口
                  </button>
                </div>
                {videoJobInfo && (
                  <p className="rounded-lg border border-slate-800 bg-slate-900/80 p-2.5 text-xs text-slate-300">
                    {videoJobInfo}
                  </p>
                )}
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-3">
              <h2 className="text-base font-semibold text-white">
                我的内容生产记录（{assets.length}）
              </h2>
              {assets.map((a) => (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-800 bg-slate-900/60 p-3.5 text-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-white">{a.title}</span>
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-sky-300">
                      {a.approvalInstances[0]?.status ?? 'DRAFT'}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-2 text-xs text-slate-400">
                    <span>类型：{a.mediaType}</span>
                    <span>附件：{Array.isArray(a.mediaFiles) ? a.mediaFiles.length : 0} 个</span>
                    <span>
                      适配平台：{a.platformDrafts.map((d) => PLATFORM_SPECS[d.platform].label).join(' / ') || '暂无'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VIEW 3: APPROVAL CENTER (REVIEWER ONLY) */}
        {activeTab === 'approvals' && token && (
          <div className="glass-panel rounded-2xl p-6 space-y-3">
            <h2 className="text-base font-semibold text-white">
              社媒审核专员工作台（{approvals.length} 条记录）
            </h2>
            {approvals.map((ap) => (
              <div
                key={ap.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-4"
              >
                <div>
                  <div className="font-medium text-white">{ap.asset.title}</div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    当前状态：{ap.status} · 第 {ap.currentStep} 级审核
                  </div>
                </div>
                {ap.status === 'PENDING' && (
                  <div className="flex gap-2">
                    <button
                      onClick={() => void handleReview(ap.id, 'APPROVE')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      通过并放行
                    </button>
                    <button
                      onClick={() => void handleReview(ap.id, 'REJECT')}
                      className="inline-flex items-center gap-1 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-rose-500"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      驳回修改
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}

        {/* VIEW 4: MULTI-ACCOUNT MATRIX (OWNER / ADMIN ONLY) */}
        {activeTab === 'accounts' && isAdmin && (
          <div className="space-y-6">
            <div className="glass-panel rounded-2xl p-5">
              <h2 className="text-base font-semibold text-white">
                新增社媒矩阵账号（支持单平台 5~10+ 个账号）
              </h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-4">
                <select
                  value={newAccPlatform}
                  onChange={(e) => setNewAccPlatform(e.target.value as Platform)}
                  className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                >
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {PLATFORM_SPECS[p].label}
                    </option>
                  ))}
                </select>
                <input
                  value={newAccNickname}
                  onChange={(e) => setNewAccNickname(e.target.value)}
                  placeholder="账号昵称（例：羽泰小红书7号）"
                  className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500"
                />
                <input
                  value={newAccUid}
                  onChange={(e) => setNewAccUid(e.target.value)}
                  placeholder="平台唯一 UID（例：yutai_xhs_07）"
                  className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500"
                />
                <button
                  onClick={() => void handleAddAccount()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-md"
                  style={{
                    background: `linear-gradient(135deg, var(--brand-primary), #4f46e5)`,
                  }}
                >
                  <Plus className="h-4 w-4" />
                  添加到矩阵
                </button>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {PLATFORMS.map((p) => {
                const list = accounts.filter((a) => a.platform === p);
                if (list.length === 0) return null;
                return (
                  <div key={p} className="glass-panel rounded-2xl p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <PlatformIcon platform={p} size={24} />
                        <h3 className="text-sm font-semibold text-white">
                          {PLATFORM_SPECS[p].label}
                        </h3>
                      </div>
                      <span className="rounded-full bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-300">
                        {list.length} 个账号
                      </span>
                    </div>
                    <div className="space-y-2">
                      {list.map((acc) => (
                        <div
                          key={acc.id}
                          className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900/70 px-3 py-2 text-sm"
                        >
                          <div>
                            <div className="font-medium text-white">{acc.nickname}</div>
                            <div className="text-xs text-slate-500">{acc.accountUid}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                acc.loginStatus === 'ACTIVE'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-300'
                              }`}
                            >
                              {acc.loginStatus === 'ACTIVE' ? '在线' : '需重登'}
                            </span>
                            <button
                              onClick={() => void handleDeleteAccount(acc.id)}
                              className="text-slate-500 hover:text-rose-400"
                              title="移除账号"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIEW 5: CUSTOM STAFF ACCOUNTS & RBAC (OWNER / ADMIN ONLY) */}
        {activeTab === 'members' && isAdmin && (
          <div className="space-y-6">
            <div className="glass-panel rounded-2xl p-5">
              <h2 className="text-base font-semibold text-white">
                自定义创建企业成员账号与岗位权限
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                管理员可按需分配「管理员」「社媒运营专员（仅内容生产）」「社媒审核专员（仅审批中心）」
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-5">
                <input
                  value={newMemberName}
                  onChange={(e) => setNewMemberName(e.target.value)}
                  placeholder="员工姓名（例：张运营）"
                  className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500"
                />
                <input
                  value={newMemberEmail}
                  onChange={(e) => setNewMemberEmail(e.target.value)}
                  placeholder="登录邮箱（例：zhang@yutai.local）"
                  className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500"
                />
                <input
                  type="password"
                  value={newMemberPassword}
                  onChange={(e) => setNewMemberPassword(e.target.value)}
                  placeholder="初始密码（至少6位）"
                  className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500"
                />
                <select
                  value={newMemberRole}
                  onChange={(e) => setNewMemberRole(e.target.value as TenantRole)}
                  className="rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white"
                >
                  <option value="OPERATOR">社媒运营专员（仅内容生产）</option>
                  <option value="REVIEWER">社媒审核专员（仅审批）</option>
                  <option value="ADMIN">管理员（全权限）</option>
                </select>
                <button
                  onClick={() => void handleAddMember()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium text-white shadow-md"
                  style={{
                    background: `linear-gradient(135deg, var(--brand-primary), #4f46e5)`,
                  }}
                >
                  <Plus className="h-4 w-4" />
                  创建账号
                </button>
              </div>
            </div>

            <div className="glass-panel rounded-2xl p-5 space-y-2.5">
              <h3 className="text-sm font-semibold text-white">
                当前企业成员列表（{members.length}）
              </h3>
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm"
                >
                  <div>
                    <div className="font-medium text-white">{m.name}</div>
                    <div className="text-xs text-slate-400">{m.email}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded-full border border-sky-500/30 bg-sky-500/15 px-2.5 py-0.5 text-xs font-medium text-sky-300">
                      {getRoleLabel(m.role)}
                    </span>
                    <button
                      onClick={() => void handleDeleteMember(m.id)}
                      className="text-slate-500 hover:text-rose-400"
                      title="删除成员"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* VIEW 6: WHITE-LABEL & LOGO (OWNER / ADMIN ONLY) */}
        {activeTab === 'brand' && isAdmin && (
          <div className="glass-panel max-w-xl rounded-2xl p-6 space-y-5">
            <div>
              <h2 className="text-base font-semibold text-white">
                企业白标与 Logo 设置
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                上传企业 Logo 或修改品牌主色，保存后整个工作台与公开数据大屏即时换肤
              </p>
            </div>

            <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-4">
              <span className="text-xs font-medium text-slate-300">企业 Logo</span>
              <div className="mt-3 flex flex-wrap items-center gap-4">
                {brand.logoUrl ? (
                  <img
                    src={brand.logoUrl}
                    alt="Enterprise Logo"
                    className="h-16 w-16 rounded-xl border border-slate-700 bg-slate-950 object-contain p-1"
                  />
                ) : (
                  <div
                    className="flex h-16 w-16 items-center justify-center rounded-xl text-2xl font-bold text-white"
                    style={{
                      background: `linear-gradient(135deg, var(--brand-primary), #4f46e5)`,
                    }}
                  >
                    {brand.appName.slice(0, 1)}
                  </div>
                )}

                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap gap-2">
                    <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-700">
                      <Upload className="h-3.5 w-3.5 text-sky-400" />
                      {uploadingLogo ? '上传中...' : '上传本地 Logo 图片'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => void handleLogoUpload(e.target.files)}
                      />
                    </label>
                    {brand.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setBrand({ ...brand, logoUrl: '' })}
                        className="rounded-lg border border-slate-700 px-2.5 py-1.5 text-xs text-slate-400 hover:text-rose-400"
                      >
                        清除 Logo
                      </button>
                    )}
                  </div>
                  <input
                    value={brand.logoUrl ?? ''}
                    onChange={(e) => setBrand({ ...brand, logoUrl: e.target.value })}
                    placeholder="或直接粘贴 Logo 图片链接（PNG / SVG / JPG）"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 text-sm">
              <label className="block">
                <span className="text-xs text-slate-400">工作台品牌名称</span>
                <input
                  value={brand.appName}
                  onChange={(e) => setBrand({ ...brand, appName: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-white"
                />
              </label>
              <label className="block">
                <span className="text-xs text-slate-400">科技感主题主色</span>
                <div className="mt-1 flex items-center gap-2">
                  <input
                    type="color"
                    value={brand.primaryColor}
                    onChange={(e) =>
                      setBrand({ ...brand, primaryColor: e.target.value })
                    }
                    className="h-9 w-12 cursor-pointer rounded border border-slate-700 bg-slate-900"
                  />
                  <input
                    value={brand.primaryColor}
                    onChange={(e) =>
                      setBrand({ ...brand, primaryColor: e.target.value })
                    }
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-white"
                  />
                </div>
              </label>
              <label className="block">
                <span className="text-xs text-slate-400">企业副标题 / 版权标识</span>
                <input
                  value={brand.copyright ?? ''}
                  onChange={(e) =>
                    setBrand({ ...brand, copyright: e.target.value })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-white"
                />
              </label>
              <button
                onClick={() => void handleUpdateBrand()}
                className="rounded-lg px-5 py-2 text-sm font-medium text-white shadow-md"
                style={{
                  background: `linear-gradient(135deg, var(--brand-primary), #4f46e5)`,
                }}
              >
                保存白标配置
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Chrome Extension Local Install Modal */}
      {showExtModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Chrome className="h-5 w-5 text-emerald-400" />
                <h2 className="text-base font-semibold text-white">
                  下载内部试用版 Chrome 插件
                </h2>
              </div>
              <button
                onClick={() => setShowExtModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <ol className="space-y-2 rounded-xl border border-slate-800 bg-slate-900/70 p-3.5 text-xs text-slate-300">
              <li>1. 点击下方按钮下载 <code className="text-sky-300">yutai-omni-extension.zip</code> 并双击解压。</li>
              <li>2. 在 Chrome 地址栏输入 <code className="text-sky-300">chrome://extensions/</code>，打开右上角「开发者模式」。</li>
              <li>3. 点击左上角「加载已解压的扩展程序」，选中刚解压出来的文件夹即可！</li>
            </ol>
            <a
              href={`${API_BASE}/api/v1/extension/download`}
              className="flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-medium text-white shadow-md"
              style={{
                background: `linear-gradient(135deg, var(--brand-primary), #10b981)`,
              }}
            >
              <Upload className="h-4 w-4 rotate-180" />
              立即下载插件包 (.zip)
            </a>
          </div>
        </div>
      )}

      {/* Sleek Dark Glass Login Modal */}
      {showLoginModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="glass-panel w-full max-w-md rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-semibold text-white">
                  管理员 / 员工登录
                </h2>
                <p className="mt-0.5 text-xs text-slate-400">
                  不同岗位登录后仅显示对应权限模块（默认密码 Yutai@123456）
                </p>
              </div>
              <button
                onClick={() => setShowLoginModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2">
              {[
                { label: '管理员', desc: 'Logo/矩阵/成员', email: 'admin@yutai.local' },
                { label: '社媒运营专员', desc: '仅内容生产', email: 'operator@yutai.local' },
                { label: '社媒审核专员', desc: '仅审核审批', email: 'reviewer@yutai.local' },
              ].map((role) => (
                <button
                  key={role.email}
                  onClick={() => {
                    setEmail(role.email);
                    void handleLogin(role.email, 'Yutai@123456');
                  }}
                  className="rounded-xl border border-slate-700 bg-slate-900/80 p-2.5 text-left transition hover:border-sky-400 hover:bg-sky-500/10"
                >
                  <div className="text-xs font-semibold text-white">
                    {role.label}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-400">
                    {role.desc}
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-4 space-y-3 border-t border-slate-800 pt-4">
              <input
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="企业邮箱"
                className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500"
              />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="密码"
                className="w-full rounded-lg border border-slate-700 bg-slate-900/80 px-3 py-2 text-sm text-white placeholder-slate-500"
              />
              <button
                onClick={() => void handleLogin()}
                className="w-full rounded-lg px-4 py-2 text-sm font-medium text-white shadow-md"
                style={{
                  background: `linear-gradient(135deg, var(--brand-primary), #4f46e5)`,
                }}
              >
                确认登录
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
