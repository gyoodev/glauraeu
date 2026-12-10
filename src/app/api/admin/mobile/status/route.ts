import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/requireAdmin';
import {
  ANDROID_RELEASE_TAG,
  ANDROID_WORKFLOW,
  IOS_RELEASE_TAG,
  IOS_WORKFLOW,
  getGitHubMobileConfig,
  getLatestRelease,
  getLatestWorkflowRun,
  getRepositoryUrl,
} from '@/lib/githubMobile';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const config = getGitHubMobileConfig();

  if (!config) {
    return NextResponse.json({
      configured: false,
      repo: null,
      runsPageUrl: null,
      android: { workflow: ANDROID_WORKFLOW, run: null, release: null },
      ios: { workflow: IOS_WORKFLOW, run: null, release: null },
      message:
        'Add GITHUB_MOBILE_TOKEN on the server to enable native builds from the admin panel.',
    });
  }

  try {
    const [androidRun, iosRun, androidRelease, iosRelease] = await Promise.all([
      getLatestWorkflowRun(config, ANDROID_WORKFLOW),
      getLatestWorkflowRun(config, IOS_WORKFLOW),
      getLatestRelease(config, ANDROID_RELEASE_TAG),
      getLatestRelease(config, IOS_RELEASE_TAG),
    ]);

    return NextResponse.json({
      configured: true,
      repo: `${config.owner}/${config.repo}`,
      runsPageUrl: `${getRepositoryUrl(config)}/actions`,
      android: {
        workflow: ANDROID_WORKFLOW,
        run: androidRun,
        release: androidRelease,
      },
      ios: {
        workflow: IOS_WORKFLOW,
        run: iosRun,
        release: iosRelease,
      },
    });
  } catch (error: any) {
    console.error('Mobile build status error:', error?.message || error);
    return NextResponse.json(
      {
        configured: true,
        repo: `${config.owner}/${config.repo}`,
        runsPageUrl: `${getRepositoryUrl(config)}/actions`,
        android: { workflow: ANDROID_WORKFLOW, run: null, release: null },
        ios: { workflow: IOS_WORKFLOW, run: null, release: null },
        message:
          'Could not read GitHub Actions status. Check that GITHUB_MOBILE_TOKEN has Actions and Contents read access.',
      },
      { status: 502 }
    );
  }
}
