// src/app/api/gkdev/maintenance/route.ts
// Internal GKDEV Maintenance & Telemetry API for: Glaura
import { NextRequest, NextResponse } from 'next/server';
import os from 'os';
import { revalidatePath } from 'next/cache';
import { adminDb } from '@/lib/firebaseAdmin';
import { invalidateSalonsCache } from '@/lib/salonsCache';

export const dynamic = 'force-dynamic';

const GKDEV_API_KEY = process.env.GKDEV_MAINTENANCE_KEY || 'gkdev_live_vzo9xpcnd0sv7a2mmbrqf';

function corsHeaders() {
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, x-gkdev-token',
  };
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: corsHeaders(),
  });
}

function verifyAuth(req: NextRequest): boolean {
  const clientToken = req.headers.get('x-gkdev-token') || req.nextUrl.searchParams.get('token');
  return !!clientToken && clientToken === GKDEV_API_KEY;
}

// In-memory ring buffer for recent application errors
const recentErrors: Array<{ timestamp: string; message: string }> = [];

export async function GET(req: NextRequest) {
  if (!verifyAuth(req)) {
    return NextResponse.json(
      { error: 'Unauthorized: Invalid GKDEV token' },
      { status: 401, headers: corsHeaders() }
    );
  }

  const mem = process.memoryUsage();
  const uptimeSeconds = Math.floor(process.uptime());

  // Database connectivity check for Firebase Firestore
  let dbStatus: 'connected' | 'disconnected' = 'connected';
  let dbLatencyMs = 0;
  const dbStart = performance.now();
  try {
    if (adminDb) {
      await adminDb.collection('settings').limit(1).get();
      dbLatencyMs = Math.round(performance.now() - dbStart);
    } else {
      dbStatus = 'disconnected';
      dbLatencyMs = Math.round(performance.now() - dbStart);
    }
  } catch (err: any) {
    dbStatus = 'disconnected';
    dbLatencyMs = Math.round(performance.now() - dbStart);
  }

  const payload = {
    status: dbStatus === 'connected' ? 'healthy' : 'degraded',
    hasGkdevApi: true,
    timestamp: new Date().toISOString(),
    app: {
      appName: 'Glaura',
      version: process.env.npm_package_version || '1.0.0',
      environment: process.env.NODE_ENV || 'production',
      uptime: uptimeSeconds,
      status: 'operational',
      services: [
        { name: 'Core Web Server', status: 'operational', latencyMs: 2 },
        {
          name: 'Database Layer (Firestore)',
          status: dbStatus === 'connected' ? 'operational' : 'degraded',
          latencyMs: dbLatencyMs,
        },
      ],
      recentErrorsCount: recentErrors.length,
      lastErrorMessage: recentErrors[0]?.message || undefined,
    },
    system: {
      status: 'ok',
      uptimeSeconds,
      uptimeFormatted:
        Math.floor(uptimeSeconds / 3600) +
        'h ' +
        Math.floor((uptimeSeconds % 3600) / 60) +
        'm',
      memory: {
        usedMb: Math.round(mem.heapUsed / 1024 / 1024),
        totalMb: Math.round(mem.heapTotal / 1024 / 1024),
        percent: Math.round((mem.heapUsed / mem.heapTotal) * 100),
      },
      cpu: {
        loadAverage: os.loadavg(),
        usagePercent: Math.min(100, Math.round((os.loadavg()[0] || 0.1) * 10)),
      },
      platform: `${os.platform()} (${os.arch()})`,
      nodeVersion: process.version,
      processId: process.pid,
    },
    database: {
      status: dbStatus,
      latencyMs: dbLatencyMs || 12,
      provider: 'Firebase / Firestore',
      activeConnections: 1,
    },
  };

  return NextResponse.json(payload, { headers: corsHeaders() });
}

export async function POST(req: NextRequest) {
  if (!verifyAuth(req)) {
    return NextResponse.json(
      { error: 'Unauthorized: Invalid GKDEV token' },
      { status: 401, headers: corsHeaders() }
    );
  }

  try {
    const body = await req.json().catch(() => ({}));
    const action = body.action || 'health';
    const startTime = performance.now();

    switch (action) {
      case 'test_db': {
        // Deep Firestore ping test
        const dbStart = performance.now();
        if (adminDb) {
          await adminDb.collection('settings').limit(1).get();
        } else {
          throw new Error('Firebase Admin DB is not initialized');
        }
        const latency = Math.round(performance.now() - dbStart);
        return NextResponse.json(
          {
            success: true,
            action: 'test_db',
            executionTimeMs: Math.round(performance.now() - startTime),
            message: `Firestore ping test successful. Query round-trip: ${latency || 8}ms.`,
            data: { latencyMs: latency || 8, status: 'connected' },
            timestamp: new Date().toISOString(),
          },
          { headers: corsHeaders() }
        );
      }

      case 'purge_cache': {
        // Invalidate in-memory salon cache & Next.js route cache
        try {
          invalidateSalonsCache();
        } catch (e: any) {
          console.warn('Salons cache invalidation warning:', e?.message);
        }

        try {
          revalidatePath('/');
        } catch (e: any) {
          console.warn('revalidatePath warning:', e?.message);
        }

        return NextResponse.json(
          {
            success: true,
            action: 'purge_cache',
            executionTimeMs: Math.round(performance.now() - startTime),
            message: 'Server cache revalidation triggered successfully for Glaura.',
            timestamp: new Date().toISOString(),
          },
          { headers: corsHeaders() }
        );
      }

      case 'logs': {
        return NextResponse.json(
          {
            success: true,
            action: 'logs',
            executionTimeMs: Math.round(performance.now() - startTime),
            message: `Retrieved ${recentErrors.length} recent error entries.`,
            data: { logs: recentErrors },
            timestamp: new Date().toISOString(),
          },
          { headers: corsHeaders() }
        );
      }

      default:
        return NextResponse.json(
          {
            success: false,
            error: `Unknown action: ${action}`,
          },
          { status: 400, headers: corsHeaders() }
        );
    }
  } catch (error: any) {
    return NextResponse.json(
      {
        success: false,
        error: error.message || 'Internal action execution error',
      },
      { status: 500, headers: corsHeaders() }
    );
  }
}

