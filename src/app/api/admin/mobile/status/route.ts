import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/requireAdmin';
import {
  ANDROID_RELEASE_TAG,
  ANDROID_WORKFLOW,
  IOS_RELEASE_TAG,
  IOS_WORKFLOW,
  checkRepositoryAccess,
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
      tokenSource: null,
      repo: null,
      runsPageUrl: null,
      access: {
        ok: false,
        status: 0,
        message:
          'GITHUB_MOBILE_TOKEN липсва в сървърните променливи. Ако току-що сте го добавили, направете нов deploy (Clear cache and deploy site), за да го получат функциите.',
      },
      android: { workflow: ANDROID_WORKFLOW, run: null, release: null },
      ios: { workflow: IOS_WORKFLOW, run: null, release: null },
      message:
        'GITHUB_MOBILE_TOKEN липсва в сървърните променливи. Ако току-що сте го добавили, направете нов deploy (Clear cache and deploy site), за да го получат функциите.',
    });
  }

  const repo = `${config.owner}/${config.repo}`;
  const runsPageUrl = `${getRepositoryUrl(config)}/actions`;
  const access = await checkRepositoryAccess(config);

  if (!access.ok) {
    console.error('Mobile build status access check failed:', access.status, access.message);

    return NextResponse.json({
      configured: true,
      tokenSource: config.tokenSource,
      repo,
      runsPageUrl,
      access,
      android: { workflow: ANDROID_WORKFLOW, run: null, release: null },
      ios: { workflow: IOS_WORKFLOW, run: null, release: null },
      message: access.message,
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
      tokenSource: config.tokenSource,
      repo,
      runsPageUrl,
      access,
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

    return NextResponse.json({
      configured: true,
      tokenSource: config.tokenSource,
      repo,
      runsPageUrl,
      access,
      android: { workflow: ANDROID_WORKFLOW, run: null, release: null },
      ios: { workflow: IOS_WORKFLOW, run: null, release: null },
      message:
        'Could not read GitHub Actions status. Check that GITHUB_MOBILE_TOKEN has Actions and Contents read access.',
    });
  }
}
