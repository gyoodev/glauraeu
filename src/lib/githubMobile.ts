import 'server-only';

const GITHUB_API = 'https://api.github.com';

export interface GitHubMobileConfig {
  token: string;
  tokenSource: 'GITHUB_MOBILE_TOKEN' | 'GITHUB_TOKEN';
  owner: string;
  repo: string;
  branch: string;
}

export interface GitHubAccessCheck {
  ok: boolean;
  status: number;
  message: string;
}

export interface GitHubWorkflowRun {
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

export interface GitHubReleaseAsset {
  id: number;
  name: string;
  size: number;
  contentType: string;
  downloadUrl: string;
}

export interface GitHubRelease {
  tagName: string;
  name: string;
  htmlUrl: string;
  publishedAt: string | null;
  assets: GitHubReleaseAsset[];
}

export const ANDROID_WORKFLOW = 'mobile-android.yml';
export const IOS_WORKFLOW = 'mobile-ios.yml';
export const ANDROID_RELEASE_TAG = 'mobile-android-latest';
export const IOS_RELEASE_TAG = 'mobile-ios-latest';

/**
 * Environment values are often pasted with a trailing newline, wrapping quotes
 * or an accidental "Bearer " prefix. Any of those makes GitHub reject the
 * request with 401, so normalise before use.
 */
function readEnvValue(name: string): string | null {
  const raw = process.env[name];
  if (!raw) return null;

  let value = raw.trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  value = value.replace(/^Bearer\s+/i, '').trim();

  return value || null;
}

/**
 * Reads the server-only GitHub configuration from environment variables.
 * `GITHUB_MOBILE_TOKEN` is preferred to avoid clashing with platform tokens.
 */
export function getGitHubMobileConfig(): GitHubMobileConfig | null {
  const mobileToken = readEnvValue('GITHUB_MOBILE_TOKEN');
  const fallbackToken = readEnvValue('GITHUB_TOKEN');
  const token = mobileToken || fallbackToken;
  if (!token) return null;

  const repository = (readEnvValue('GITHUB_REPOSITORY') || '').trim();
  const [repoOwner, repoName] = repository.split('/');

  const owner = (readEnvValue('GITHUB_OWNER') || repoOwner || 'gyoodev').trim();
  const repo = (readEnvValue('GITHUB_REPO') || repoName || 'glauraeu').trim();
  const branch = (readEnvValue('GITHUB_DEFAULT_BRANCH') || 'main').trim();

  return {
    token,
    tokenSource: mobileToken ? 'GITHUB_MOBILE_TOKEN' : 'GITHUB_TOKEN',
    owner,
    repo,
    branch,
  };
}

/**
 * Verifies that the token can actually read the repository. This turns opaque
 * "no runs" responses into an actionable message (bad token, missing scope or
 * wrong repository).
 */
export async function checkRepositoryAccess(
  config: GitHubMobileConfig
): Promise<GitHubAccessCheck> {
  try {
    const response = await githubFetch(config, `/repos/${config.owner}/${config.repo}`);

    if (response.ok) {
      return {
        ok: true,
        status: response.status,
        message: `Връзката с ${config.owner}/${config.repo} работи.`,
      };
    }

    const body = await response.text().catch(() => '');
    const excerpt = body.replace(/\s+/g, ' ').trim().slice(0, 200);

    if (response.status === 401) {
      return {
        ok: false,
        status: 401,
        message:
          'GitHub отхвърли токена (401 Bad credentials). Проверете дали GITHUB_MOBILE_TOKEN е копиран изцяло, без нов ред и без кавички, и дали не е изтекъл.',
      };
    }

    if (response.status === 403) {
      return {
        ok: false,
        status: 403,
        message:
          'Токенът няма нужните права (403). За fine-grained token задайте Actions: Read and write и Contents: Read за това repository.',
      };
    }

    if (response.status === 404) {
      return {
        ok: false,
        status: 404,
        message: `Repository ${config.owner}/${config.repo} не е намерено или токенът няма достъп до него (404). Проверете GITHUB_OWNER / GITHUB_REPO и дали токенът е издаден за правилния акаунт.`,
      };
    }

    return {
      ok: false,
      status: response.status,
      message: `GitHub върна ${response.status}${excerpt ? `: ${excerpt}` : '.'}`,
    };
  } catch (error: any) {
    return {
      ok: false,
      status: 0,
      message:
        error?.name === 'AbortError'
          ? 'GitHub не отговори в рамките на 15 секунди.'
          : `Неуспешна връзка с GitHub: ${error?.message || error}`,
    };
  }
}

async function githubFetch(
  config: GitHubMobileConfig,
  pathname: string,
  init: RequestInit = {}
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);

  try {
    return await fetch(`${GITHUB_API}${pathname}`, {
      ...init,
      cache: 'no-store',
      signal: controller.signal,
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${config.token}`,
        'X-GitHub-Api-Version': '2022-11-28',
        'User-Agent': 'glaura-admin-mobile',
        ...(init.headers || {}),
      },
    });
  } finally {
    clearTimeout(timeout);
  }
}

export async function dispatchWorkflow(
  config: GitHubMobileConfig,
  workflowFile: string,
  inputs: Record<string, string>
): Promise<void> {
  const response = await githubFetch(
    config,
    `/repos/${config.owner}/${config.repo}/actions/workflows/${encodeURIComponent(workflowFile)}/dispatches`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ref: config.branch, inputs }),
    }
  );

  if (!response.ok) {
    const body = await response.text();
    throw new Error(
      `GitHub Actions dispatch failed (${response.status}): ${body.slice(0, 400)}`
    );
  }
}

export async function getLatestWorkflowRun(
  config: GitHubMobileConfig,
  workflowFile: string
): Promise<GitHubWorkflowRun | null> {
  const response = await githubFetch(
    config,
    `/repos/${config.owner}/${config.repo}/actions/workflows/${encodeURIComponent(workflowFile)}/runs?per_page=1`
  );

  if (!response.ok) {
    return null;
  }

  const data: any = await response.json();
  const run = data?.workflow_runs?.[0];
  if (!run) return null;

  return {
    id: run.id,
    name: run.name || '',
    displayTitle: run.display_title || '',
    status: run.status || 'unknown',
    conclusion: run.conclusion ?? null,
    createdAt: run.created_at,
    updatedAt: run.updated_at,
    htmlUrl: run.html_url,
    runNumber: run.run_number,
    event: run.event,
    headBranch: run.head_branch ?? null,
  };
}

export async function getLatestRelease(
  config: GitHubMobileConfig,
  tag: string
): Promise<GitHubRelease | null> {
  const response = await githubFetch(
    config,
    `/repos/${config.owner}/${config.repo}/releases/tags/${encodeURIComponent(tag)}`
  );

  if (!response.ok) {
    return null;
  }

  const data: any = await response.json();
  const assets: any[] = Array.isArray(data?.assets) ? data.assets : [];

  return {
    tagName: data.tag_name,
    name: data.name || data.tag_name,
    htmlUrl: data.html_url,
    publishedAt: data.published_at ?? null,
    assets: assets.map((asset) => ({
      id: asset.id,
      name: asset.name,
      size: asset.size,
      contentType: asset.content_type || 'application/octet-stream',
      downloadUrl: asset.browser_download_url,
    })),
  };
}

/**
 * GitHub release assets on private repositories require authentication.
 * Fetch the asset with the server token and return the short-lived signed
 * download URL that GitHub redirects to, so the browser can download it.
 */
export async function getReleaseAssetDownloadUrl(
  config: GitHubMobileConfig,
  assetId: string
): Promise<string> {
  const response = await githubFetch(
    config,
    `/repos/${config.owner}/${config.repo}/releases/assets/${encodeURIComponent(assetId)}`,
    {
      headers: { Accept: 'application/octet-stream' },
      redirect: 'manual',
    }
  );

  if (response.status >= 300 && response.status < 400) {
    const location = response.headers.get('location');
    if (location) return location;
  }

  if (response.ok) {
    return response.url;
  }

  throw new Error(`GitHub asset request failed (${response.status})`);
}

export function getRepositoryUrl(config: GitHubMobileConfig): string {
  return `https://github.com/${config.owner}/${config.repo}`;
}
