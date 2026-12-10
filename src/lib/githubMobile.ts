import 'server-only';

const GITHUB_API = 'https://api.github.com';

export interface GitHubMobileConfig {
  token: string;
  owner: string;
  repo: string;
  branch: string;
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
 * Reads the server-only GitHub configuration from environment variables.
 * `GITHUB_MOBILE_TOKEN` is preferred to avoid clashing with platform tokens.
 */
export function getGitHubMobileConfig(): GitHubMobileConfig | null {
  const token = process.env.GITHUB_MOBILE_TOKEN || process.env.GITHUB_TOKEN;
  if (!token) return null;

  const repository = process.env.GITHUB_REPOSITORY || '';
  const [repoOwner, repoName] = repository.split('/');

  const owner = process.env.GITHUB_OWNER || repoOwner || 'gyoodev';
  const repo = process.env.GITHUB_REPO || repoName || 'glauraeu';
  const branch = process.env.GITHUB_DEFAULT_BRANCH || 'main';

  return { token, owner, repo, branch };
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
