import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/requireAdmin';
import { getGitHubMobileConfig, getReleaseAssetDownloadUrl } from '@/lib/githubMobile';

export const dynamic = 'force-dynamic';

/**
 * Returns a short-lived signed download URL for a release asset. This keeps
 * working when the GitHub repository (and its release assets) is private.
 */
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req);
  if (!auth.ok) return auth.response;

  const config = getGitHubMobileConfig();
  if (!config) {
    return NextResponse.json(
      { error: 'github_not_configured', message: 'GITHUB_MOBILE_TOKEN is missing.' },
      { status: 503 }
    );
  }

  const assetId = req.nextUrl.searchParams.get('assetId') || '';
  if (!/^\d+$/.test(assetId)) {
    return NextResponse.json({ error: 'invalid_asset' }, { status: 400 });
  }

  try {
    const downloadUrl = await getReleaseAssetDownloadUrl(config, assetId);
    return NextResponse.json({ downloadUrl });
  } catch (error: any) {
    console.error('Mobile asset download error:', error?.message || error);
    return NextResponse.json(
      {
        error: 'asset_unavailable',
        message: error?.message || 'The release asset could not be downloaded.',
      },
      { status: 502 }
    );
  }
}
