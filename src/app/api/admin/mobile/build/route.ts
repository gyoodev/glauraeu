import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/requireAdmin';
import {
  ANDROID_WORKFLOW,
  IOS_WORKFLOW,
  dispatchWorkflow,
  getGitHubMobileConfig,
  getRepositoryUrl,
} from '@/lib/githubMobile';

export const dynamic = 'force-dynamic';

type Platform = 'android' | 'ios' | 'both';

const PLATFORMS: Platform[] = ['android', 'ios', 'both'];
const APP_ID_PATTERN = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z][a-zA-Z0-9_]*)+$/;
const VERSION_NAME_PATTERN = /^[0-9]+(\.[0-9]+){0,2}([-+][0-9A-Za-z.-]+)?$/;

function text(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'invalid_json' }, { status: 400 });
  }

  const platform = text(body?.platform) as Platform;
  const versionName = text(body?.versionName, '1.0.0');
  const versionCode = String(body?.versionCode ?? '1').trim();
  const serverUrl = text(body?.serverUrl, 'https://glaura.eu').replace(/\/+$/, '');
  const appId = text(body?.appId, 'com.glaura.app');
  const appName = text(body?.appName, 'Glaura') || 'Glaura';

  if (!PLATFORMS.includes(platform)) {
    return NextResponse.json(
      { error: 'invalid_platform', message: 'platform must be android, ios or both.' },
      { status: 400 }
    );
  }

  if (!VERSION_NAME_PATTERN.test(versionName) || versionName.length > 32) {
    return NextResponse.json(
      { error: 'invalid_version_name', message: 'Version name must look like 1.0.0.' },
      { status: 400 }
    );
  }

  if (!/^\d+$/.test(versionCode) || Number(versionCode) < 1 || Number(versionCode) > 2_100_000_000) {
    return NextResponse.json(
      { error: 'invalid_version_code', message: 'Version code must be a positive integer.' },
      { status: 400 }
    );
  }

  if (!APP_ID_PATTERN.test(appId)) {
    return NextResponse.json(
      { error: 'invalid_app_id', message: 'App ID must look like com.glaura.app.' },
      { status: 400 }
    );
  }

  if (appName.length > 60) {
    return NextResponse.json(
      { error: 'invalid_app_name', message: 'App name must be 60 characters or fewer.' },
      { status: 400 }
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(serverUrl);
  } catch {
    return NextResponse.json(
      { error: 'invalid_server_url', message: 'Server URL is not valid.' },
      { status: 400 }
    );
  }

  const isLocalhost = ['localhost', '127.0.0.1', '[::1]'].includes(parsedUrl.hostname);
  if (parsedUrl.protocol !== 'https:' && !isLocalhost) {
    return NextResponse.json(
      { error: 'invalid_server_url', message: 'Server URL must use HTTPS for store builds.' },
      { status: 400 }
    );
  }

  const config = getGitHubMobileConfig();
  if (!config) {
    return NextResponse.json(
      {
        error: 'github_not_configured',
        message:
          'GitHub Actions is not configured. Add GITHUB_MOBILE_TOKEN (Actions: read/write) and restart the deployment.',
      },
      { status: 503 }
    );
  }

  const targets: Array<Exclude<Platform, 'both'>> =
    platform === 'both' ? ['android', 'ios'] : [platform];

  const inputs: Record<string, string> = {
    version_name: versionName,
    version_code: versionCode,
    server_url: serverUrl,
    app_id: appId,
    app_name: appName,
  };

  const dispatched: Array<{ platform: string; workflow: string }> = [];
  const failures: Array<{ platform: string; message: string }> = [];

  for (const target of targets) {
    const workflow = target === 'android' ? ANDROID_WORKFLOW : IOS_WORKFLOW;
    try {
      await dispatchWorkflow(config, workflow, inputs);
      dispatched.push({ platform: target, workflow });
    } catch (error: any) {
      failures.push({ platform: target, message: error?.message || 'Dispatch failed' });
    }
  }

  const runsUrl = `${getRepositoryUrl(config)}/actions`;

  if (dispatched.length === 0) {
    return NextResponse.json(
      {
        error: 'dispatch_failed',
        message: failures[0]?.message || 'Could not start the build.',
        failures,
        runsUrl,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    success: true,
    dispatched,
    failures,
    runsUrl,
    message:
      failures.length > 0
        ? 'Build started partially. Check GitHub Actions for the failed platform.'
        : 'Build started. It runs on GitHub Actions and usually takes 10–30 minutes.',
  });
}
