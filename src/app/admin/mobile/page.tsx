'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  AlertTriangle,
  Apple,
  CheckCircle2,
  Download,
  ExternalLink,
  Hammer,
  Loader2,
  RefreshCw,
  Rocket,
  Save,
  Smartphone,
} from 'lucide-react';

import { auth, firestore } from '@/lib/firebase';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';

type Platform = 'android' | 'ios' | 'both';
type BadgeVariant = 'default' | 'secondary' | 'destructive' | 'outline';

interface MobileSettings {
  enabled: boolean;
  appName: string;
  appId: string;
  serverUrl: string;
  versionName: string;
  versionCode: number;
  playStoreUrl: string;
  appStoreUrl: string;
  notes: string;
}

interface WorkflowRun {
  id: number;
  name: string;
  displayTitle: string;
  status: string;
  conclusion: string | null;
  createdAt: string;
  updatedAt: string;
  htmlUrl: string;
  runNumber: number;
  event: string;
  headBranch: string | null;
}

interface ReleaseAsset {
  id: number;
  name: string;
  size: number;
  contentType: string;
  downloadUrl: string;
}

interface ReleaseInfo {
  tagName: string;
  name: string;
  htmlUrl: string;
  publishedAt: string | null;
  assets: ReleaseAsset[];
}

interface PlatformStatus {
  workflow: string;
  run: WorkflowRun | null;
  release: ReleaseInfo | null;
}

interface MobileStatus {
  configured: boolean;
  tokenSource?: 'GITHUB_MOBILE_TOKEN' | 'GITHUB_TOKEN' | null;
  repo: string | null;
  runsPageUrl: string | null;
  access?: { ok: boolean; status: number; message: string } | null;
  android: PlatformStatus;
  ios: PlatformStatus;
  message?: string;
}

const DEFAULT_SETTINGS: MobileSettings = {
  enabled: true,
  appName: 'Glaura',
  appId: 'com.glaura.app',
  serverUrl: 'https://glaura.eu',
  versionName: '1.0.0',
  versionCode: 1,
  playStoreUrl: '',
  appStoreUrl: '',
  notes: '',
};

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const index = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  return `${(bytes / Math.pow(1024, index)).toFixed(index === 0 ? 0 : 1)} ${units[index]}`;
}

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('bg-BG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

function describeRun(run: WorkflowRun | null): { label: string; variant: BadgeVariant } {
  if (!run) return { label: 'Няма build', variant: 'outline' };
  if (['queued', 'in_progress', 'requested', 'waiting', 'pending'].includes(run.status)) {
    return { label: 'Изгражда се', variant: 'secondary' };
  }
  if (run.conclusion === 'success') {
    return { label: 'Успешен', variant: 'default' };
  }
  if (
    ['failure', 'cancelled', 'timed_out', 'action_required', 'startup_failure'].includes(
      run.conclusion || ''
    )
  ) {
    return { label: 'Неуспешен', variant: 'destructive' };
  }
  return { label: run.conclusion || run.status, variant: 'outline' };
}

function PlatformCard({
  title,
  subtitle,
  icon,
  status,
  storeUrl,
  onDownload,
  downloadingAssetId,
}: {
  title: string;
  subtitle: string;
  icon: React.ReactNode;
  status?: PlatformStatus;
  storeUrl?: string;
  onDownload: (asset: ReleaseAsset) => void;
  downloadingAssetId: number | null;
}) {
  const run = status?.run || null;
  const release = status?.release || null;
  const badge = describeRun(run);
  const assets = release?.assets || [];

  return (
    <Card className="shadow-sm">
      <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0">
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-primary/10 p-2 text-primary">{icon}</div>
          <div>
            <CardTitle className="text-lg">{title}</CardTitle>
            <CardDescription>{subtitle}</CardDescription>
          </div>
        </div>
        <Badge variant={badge.variant}>{badge.label}</Badge>
      </CardHeader>
      <CardContent className="space-y-4">
        {run ? (
          <div className="space-y-1.5 text-sm">
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Последен build</span>
              <a
                href={run.htmlUrl}
                target="_blank"
                rel="noreferrer"
                className="font-medium text-primary hover:underline"
              >
                #{run.runNumber}
              </a>
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-muted-foreground">Стартиран</span>
              <span>{formatDate(run.createdAt)}</span>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Все още няма стартиран build.</p>
        )}

        <Separator />

        <div className="space-y-2">
          <p className="text-sm font-medium">Готови файлове</p>
          {assets.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              След успешен build файловете ще се появят тук.
            </p>
          ) : (
            <div className="space-y-2">
              {assets.map((asset) => {
                const isBusy = downloadingAssetId === asset.id;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => onDownload(asset)}
                    disabled={isBusy}
                    className="flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left text-sm transition-colors hover:bg-muted/50 disabled:opacity-60"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
                      ) : (
                        <Download className="h-4 w-4 shrink-0" />
                      )}
                      <span className="truncate font-medium">{asset.name}</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {formatBytes(asset.size)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {storeUrl ? (
          <Button variant="outline" className="w-full" asChild>
            <a href={storeUrl} target="_blank" rel="noreferrer">
              Отвори в магазина
              <ExternalLink className="ml-1 h-3.5 w-3.5" />
            </a>
          </Button>
        ) : null}
      </CardContent>
    </Card>
  );
}

export default function AdminMobilePage() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<MobileSettings>(DEFAULT_SETTINGS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<MobileStatus | null>(null);
  const [statusLoading, setStatusLoading] = useState(false);
  const [building, setBuilding] = useState<Platform | null>(null);
  const [downloadingAssetId, setDownloadingAssetId] = useState<number | null>(null);
  const [lastDispatch, setLastDispatch] = useState<{
    message: string;
    runsUrl: string;
    platforms: string;
  } | null>(null);

  useEffect(() => {
    const loadSettings = async () => {
      if (!firestore) {
        setLoading(false);
        return;
      }
      try {
        const snapshot = await getDoc(doc(firestore, 'settings', 'websiteSettings'));
        if (snapshot.exists()) {
          const mobile = snapshot.data()?.mobileApp;
          if (mobile && typeof mobile === 'object') {
            setSettings({
              ...DEFAULT_SETTINGS,
              ...mobile,
              versionCode: Number(mobile.versionCode) || 1,
            });
          }
        }
      } catch (error) {
        console.error('Error loading mobile settings:', error);
        toast({
          title: 'Грешка',
          description: 'Настройките на мобилното приложение не се заредиха.',
          variant: 'destructive',
        });
      } finally {
        setLoading(false);
      }
    };

    void loadSettings();
  }, [toast]);

  const refreshStatus = useCallback(
    async (silent = false) => {
      if (!auth.currentUser) return;
      if (!silent) setStatusLoading(true);

      try {
        const token = await auth.currentUser.getIdToken();
        const response = await fetch('/api/admin/mobile/status', {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        const data = (await response.json().catch(() => null)) as MobileStatus | null;

        if (data) {
          setStatus(data);
        }

        if (!response.ok && data?.message && !silent) {
          toast({
            title: 'GitHub статус',
            description: data.message,
            variant: 'destructive',
          });
        }
      } catch (error: any) {
        if (!silent) {
          toast({
            title: 'Грешка',
            description: error?.message || 'Статусът на build-а не се зареди.',
            variant: 'destructive',
          });
        }
      } finally {
        if (!silent) setStatusLoading(false);
      }
    },
    [toast]
  );

  useEffect(() => {
    void refreshStatus(true);
    const interval = setInterval(() => {
      void refreshStatus(true);
    }, 30000);
    return () => clearInterval(interval);
  }, [refreshStatus]);

  const updateSetting = <K extends keyof MobileSettings>(key: K, value: MobileSettings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
  };

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!firestore) return;

    setSaving(true);
    try {
      await setDoc(
        doc(firestore, 'settings', 'websiteSettings'),
        {
          mobileApp: {
            ...settings,
            versionCode: Number(settings.versionCode) || 1,
            updatedAt: new Date().toISOString(),
          },
        },
        { merge: true }
      );
      toast({ title: 'Успех', description: 'Настройките на мобилното приложение са запазени.' });
    } catch (error: any) {
      console.error('Error saving mobile settings:', error);
      toast({
        title: 'Грешка',
        description: error?.message || 'Настройките не се запазиха.',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleBuild = async (platform: Platform) => {
    if (!auth.currentUser) {
      toast({ title: 'Сесията е изтекла', description: 'Влезте отново.', variant: 'destructive' });
      return;
    }

    setBuilding(platform);
    setLastDispatch(null);

    try {
      const token = await auth.currentUser.getIdToken();
      const response = await fetch('/api/admin/mobile/build', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          platform,
          versionName: settings.versionName,
          versionCode: settings.versionCode,
          serverUrl: settings.serverUrl,
          appId: settings.appId,
          appName: settings.appName,
        }),
      });

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        toast({
          title: 'Build не стартира',
          description: data?.message || data?.error || 'GitHub Actions върна грешка.',
          variant: 'destructive',
        });
        return;
      }

      const platforms = (data?.dispatched || [])
        .map((item: { platform: string }) => item.platform)
        .join(', ');

      setLastDispatch({
        message: data?.message || 'Build стартиран.',
        runsUrl: data?.runsUrl || '',
        platforms,
      });

      toast({
        title: 'Build стартиран',
        description: `Платформи: ${platforms}. Обикновено отнема 10–30 минути.`,
      });

      setTimeout(() => {
        void refreshStatus(true);
      }, 5000);
    } catch (error: any) {
      toast({
        title: 'Грешка',
        description: error?.message || 'Build-ът не стартира.',
        variant: 'destructive',
      });
    } finally {
      setBuilding(null);
    }
  };

  const handleDownload = async (asset: ReleaseAsset) => {
    if (!auth.currentUser) {
      toast({ title: 'Сесията е изтекла', description: 'Влезте отново.', variant: 'destructive' });
      return;
    }

    setDownloadingAssetId(asset.id);

    try {
      const token = await auth.currentUser.getIdToken();
      const response = await fetch(
        `/api/admin/mobile/asset?assetId=${encodeURIComponent(String(asset.id))}`,
        { headers: { Authorization: `Bearer ${token}` }, cache: 'no-store' }
      );
      const data = await response.json().catch(() => null);

      if (!response.ok || !data?.downloadUrl) {
        toast({
          title: 'Грешка при download',
          description: data?.message || 'Файлът не може да бъде изтеглен.',
          variant: 'destructive',
        });
        return;
      }

      // Use an anchor click so the file downloads instead of navigating away.
      const link = document.createElement('a');
      link.href = data.downloadUrl;
      link.rel = 'noreferrer';
      link.download = asset.name;
      document.body.appendChild(link);
      link.click();
      link.remove();
    } catch (error: any) {
      toast({
        title: 'Грешка',
        description: error?.message || 'Файлът не може да бъде изтеглен.',
        variant: 'destructive',
      });
    } finally {
      setDownloadingAssetId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center p-10">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const docsUrl = status?.repo
    ? `https://github.com/${status.repo}/blob/main/docs/mobile-build.md`
    : null;
  const githubReady = Boolean(status?.configured && status?.access?.ok);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Smartphone className="h-4 w-4" />
            Админ · Мобилно приложение
          </div>
          <h1 className="mt-1 text-3xl font-bold tracking-tight">Мобилно приложение</h1>
          <p className="mt-2 max-w-3xl text-sm text-muted-foreground">
            Настройки, build и download на Android APK и iOS app. Native build-овете се
            изпълняват в GitHub Actions, защото Netlify и Vercel не могат да компилират
            Android / iOS приложения.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => void refreshStatus()}
            disabled={statusLoading}
          >
            <RefreshCw className={cn('mr-1 h-4 w-4', statusLoading && 'animate-spin')} />
            Обнови
          </Button>
          {status?.runsPageUrl ? (
            <Button type="button" variant="outline" asChild>
              <a href={status.runsPageUrl} target="_blank" rel="noreferrer">
                GitHub Actions
                <ExternalLink className="ml-1 h-3.5 w-3.5" />
              </a>
            </Button>
          ) : null}
          {docsUrl ? (
            <Button type="button" variant="outline" asChild>
              <a href={docsUrl} target="_blank" rel="noreferrer">
                Документация
                <ExternalLink className="ml-1 h-3.5 w-3.5" />
              </a>
            </Button>
          ) : null}
        </div>
      </div>

      {status ? (
        <div
          className={cn(
            'flex flex-wrap items-center gap-x-4 gap-y-2 rounded-xl border px-4 py-3 text-xs',
            !status.configured || status.access?.ok === false
              ? 'border-rose-500/40 bg-rose-500/10'
              : 'border-emerald-500/30 bg-emerald-500/10'
          )}
        >
          <span className="inline-flex items-center gap-2 font-semibold">
            <span
              className={cn(
                'h-2 w-2 rounded-full',
                !status.configured || status.access?.ok === false
                  ? 'bg-rose-500'
                  : 'bg-emerald-500'
              )}
            />
            {!status.configured
              ? 'Няма конфигурация'
              : status.access?.ok === false
                ? 'GitHub връзката е неуспешна'
                : 'GitHub е свързан'}
          </span>
          {status.repo ? (
            <span className="text-muted-foreground">
              Repository: <code className="text-foreground">{status.repo}</code>
            </span>
          ) : null}
          {status.tokenSource ? (
            <span className="text-muted-foreground">
              Токен: <code className="text-foreground">{status.tokenSource}</code>
            </span>
          ) : null}
          <span className="text-muted-foreground">
            {status.access?.ok === false
              ? status.access.message
              : 'Actions и Releases се четат успешно.'}
          </span>
        </div>
      ) : null}

      {status && (!status.configured || status.access?.ok === false) ? (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-500" />
            <div className="space-y-2 text-sm">
              <p className="font-semibold">
                {status.configured ? 'GitHub връзката не работи' : 'GitHub Actions не е свързан'}
              </p>
              <p className="text-muted-foreground">
                {status.message ||
                  'Добавете GITHUB_MOBILE_TOKEN в сървърните променливи, за да можете да стартирате build оттук.'}
              </p>
              <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
                <li>
                  Променливата трябва да е налична за <strong>Functions</strong> (Netlify)
                  или за Production (Vercel), не само за Builds.
                </li>
                <li>
                  След добавяне на променливата направете нов deploy — функциите не
                  виждат стари стойности.
                </li>
                <li>
                  Нужен е fine-grained token за това repository с права
                  <strong> Actions: read/write</strong> и <strong>Contents: read</strong>.
                </li>
              </ul>
            </div>
          </div>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2">
        <PlatformCard
          title="Android"
          subtitle="APK за инсталиране и AAB за Google Play"
          icon={<Smartphone className="h-5 w-5" />}
          status={status?.android}
          storeUrl={settings.playStoreUrl}
          onDownload={handleDownload}
          downloadingAssetId={downloadingAssetId}
        />
        <PlatformCard
          title="iOS"
          subtitle="IPA за TestFlight и App Store"
          icon={<Apple className="h-5 w-5" />}
          status={status?.ios}
          storeUrl={settings.appStoreUrl}
          onDownload={handleDownload}
          downloadingAssetId={downloadingAssetId}
        />
      </div>

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>Настройки на приложението</CardTitle>
          <CardDescription>
            Промените се запазват в settings/websiteSettings.mobileApp и се подават към
            build workflow-а при стартиране.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="flex flex-col gap-3 rounded-lg border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <Label htmlFor="mobileEnabled" className="text-base font-semibold">
                  Мобилно приложение
                </Label>
                <p className="text-xs text-muted-foreground">
                  Включва публичните линкове към магазините, когато са зададени.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Switch
                  id="mobileEnabled"
                  checked={settings.enabled}
                  onCheckedChange={(checked) => updateSetting('enabled', checked)}
                />
                <span
                  className={cn(
                    'text-sm font-semibold',
                    settings.enabled
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-muted-foreground'
                  )}
                >
                  {settings.enabled ? 'Включено' : 'Изключено'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="appName">Име на приложението</Label>
                <Input
                  id="appName"
                  value={settings.appName}
                  onChange={(event) => updateSetting('appName', event.target.value)}
                  placeholder="Glaura"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="appId">App ID / Bundle ID</Label>
                <Input
                  id="appId"
                  value={settings.appId}
                  onChange={(event) => updateSetting('appId', event.target.value)}
                  placeholder="com.glaura.app"
                />
                <p className="text-xs text-muted-foreground">
                  Промяната изисква нов store запис. За вече публикувано приложение
                  използвайте същия ID.
                </p>
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="serverUrl">URL на сайта, който приложението зарежда</Label>
                <Input
                  id="serverUrl"
                  value={settings.serverUrl}
                  onChange={(event) => updateSetting('serverUrl', event.target.value)}
                  placeholder="https://glaura.eu"
                />
                <p className="text-xs text-muted-foreground">
                  Приложението използва live сайта, за да работят API routes, Firebase и
                  плащанията. Адресът трябва да е HTTPS.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="versionName">Версия (versionName)</Label>
                <Input
                  id="versionName"
                  value={settings.versionName}
                  onChange={(event) => updateSetting('versionName', event.target.value)}
                  placeholder="1.0.0"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="versionCode">Build number (versionCode)</Label>
                <Input
                  id="versionCode"
                  type="number"
                  min={1}
                  value={settings.versionCode}
                  onChange={(event) =>
                    updateSetting('versionCode', Math.max(1, Number(event.target.value) || 1))
                  }
                />
                <p className="text-xs text-muted-foreground">
                  Увеличавайте с 1 при всяко качване в Google Play.
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="playStoreUrl">Google Play линк</Label>
                <Input
                  id="playStoreUrl"
                  value={settings.playStoreUrl}
                  onChange={(event) => updateSetting('playStoreUrl', event.target.value)}
                  placeholder="https://play.google.com/store/apps/details?id=com.glaura.app"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="appStoreUrl">App Store линк</Label>
                <Input
                  id="appStoreUrl"
                  value={settings.appStoreUrl}
                  onChange={(event) => updateSetting('appStoreUrl', event.target.value)}
                  placeholder="https://apps.apple.com/app/id000000000"
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="mobileNotes">Бележки</Label>
                <Textarea
                  id="mobileNotes"
                  value={settings.notes}
                  onChange={(event) => updateSetting('notes', event.target.value)}
                  placeholder="Например: какво съдържа следващата версия."
                  rows={3}
                />
              </div>
            </div>

            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Save className="mr-2 h-4 w-4" />
              )}
              Запази настройките
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Hammer className="h-5 w-5" />
            Изграждане
          </CardTitle>
          <CardDescription>
            Стартира GitHub Actions workflow. След успешен build файловете се качват в
            GitHub Release и се показват в картите по-горе.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
            Android build-ът произвежда <strong>APK</strong> (за инсталиране) и{' '}
            <strong>AAB</strong> (за Google Play). iOS build-ът произвежда{' '}
            <strong>IPA</strong> за TestFlight / App Store. Без signing secrets се прави
            debug APK или simulator build, който не е готов за магазина.
          </div>

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              onClick={() => void handleBuild('android')}
              disabled={!githubReady || building !== null}
            >
              {building === 'android' ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Smartphone className="mr-1 h-4 w-4" />
              )}
              Изгради Android APK
            </Button>
            <Button
              type="button"
              variant="outline"
              onClick={() => void handleBuild('ios')}
              disabled={!githubReady || building !== null}
            >
              {building === 'ios' ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Apple className="mr-1 h-4 w-4" />
              )}
              Изгради iOS
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => void handleBuild('both')}
              disabled={!githubReady || building !== null}
            >
              {building === 'both' ? (
                <Loader2 className="mr-1 h-4 w-4 animate-spin" />
              ) : (
                <Rocket className="mr-1 h-4 w-4" />
              )}
              Изгради и двете
            </Button>
          </div>

          {lastDispatch ? (
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 text-sm">
              <p className="font-medium">{lastDispatch.message}</p>
              <p className="mt-1 text-muted-foreground">
                Платформи: {lastDispatch.platforms}
              </p>
              {lastDispatch.runsUrl ? (
                <a
                  href={lastDispatch.runsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 font-medium text-primary hover:underline"
                >
                  Виж progress в GitHub Actions
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="shadow-lg">
        <CardHeader>
          <CardTitle>Подготовка за Google Play и App Store</CardTitle>
          <CardDescription>
            Еднократна настройка на signing, store профили и сървърни променливи.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 md:grid-cols-2">
          <div className="space-y-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <Smartphone className="h-4 w-4 text-primary" />
              Android / Google Play
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                Добавете GitHub secrets: <code>ANDROID_KEYSTORE_BASE64</code>,{' '}
                <code>ANDROID_KEYSTORE_PASSWORD</code>, <code>ANDROID_KEY_ALIAS</code>,{' '}
                <code>ANDROID_KEY_PASSWORD</code>.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                Стартирайте build и изтеглете <code>.aab</code> от картата „Android“.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                Play Console → Create app → Internal testing → Upload AAB → Production.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                Увеличете <code>versionCode</code> при всяко ново качване.
              </li>
            </ul>
            <div className="rounded-lg bg-muted/40 p-3 font-mono text-xs leading-relaxed break-all">
              keytool -genkeypair -v -keystore glaura-release.keystore -alias glaura
              -keyalg RSA -keysize 2048 -validity 10000
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="flex items-center gap-2 font-semibold">
              <Apple className="h-4 w-4 text-primary" />
              iOS / App Store
            </h3>
            <ul className="space-y-2 text-sm text-muted-foreground">
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                Нужен е Apple Developer Program и App Store Connect запис.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                Добавете secrets: <code>IOS_CERTIFICATE_BASE64</code>,{' '}
                <code>IOS_CERTIFICATE_PASSWORD</code>,{' '}
                <code>IOS_PROVISIONING_PROFILE_BASE64</code>, <code>APPLE_TEAM_ID</code>.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                По избор: <code>APP_STORE_CONNECT_API_KEY_ID</code>,{' '}
                <code>APP_STORE_CONNECT_API_ISSUER_ID</code>,{' '}
                <code>APP_STORE_CONNECT_API_KEY_P8_BASE64</code> за автоматичен TestFlight.
              </li>
              <li className="flex gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                App Store Connect → TestFlight → Submit for review.
              </li>
            </ul>
            <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-muted-foreground">
              Apple може да откаже приложение, което е само WebView около сайт
              (guideline 4.2). За да намалите риска, добавете native функции като push
              известия, offline режим и deep links, преди submission.
            </p>
          </div>

          <div className="md:col-span-2">
            <Separator className="mb-4" />
            <h3 className="mb-2 font-semibold">Сървърни променливи</h3>
            <div className="grid gap-2 text-sm text-muted-foreground sm:grid-cols-2">
              <p>
                <code>GITHUB_MOBILE_TOKEN</code> — fine-grained PAT с Actions: read/write
                и Contents: read.
              </p>
              <p>
                <code>GITHUB_OWNER</code> / <code>GITHUB_REPO</code> — по подразбиране{' '}
                <code>gyoodev</code> / <code>glauraeu</code>.
              </p>
              <p>
                <code>GITHUB_DEFAULT_BRANCH</code> — branch за workflow dispatch, по
                подразбиране <code>main</code>.
              </p>
              <p>
                Пълни инструкции: <code>docs/mobile-build.md</code> в repository.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
