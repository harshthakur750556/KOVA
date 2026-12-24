import fs from 'node:fs';
import { Readable } from 'node:stream';
import { NextRequest, NextResponse } from 'next/server';
import {
  detectMediaTools,
  downloadAudioWithYtDlp,
  inferAudioMimeFromPath,
  sanitizeMediaQuery,
  sanitizeYouTubeVideoId,
} from '@/lib/ytdlp-engine';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const startedAt = Date.now();
  const traceId = (req.headers.get('x-trace-id') || '').trim().slice(0, 80) || `wk_${startedAt.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  const mode = (req.nextUrl.searchParams.get('mode') || 'stream').trim().toLowerCase();
  if (mode === 'info') {
    const tools = await detectMediaTools();
    return NextResponse.json(
      {
        ok: true,
        ytdlpAvailable: Boolean(tools.ytdlpPath),
        aria2cAvailable: Boolean(tools.aria2cPath),
        downloader: tools.downloader,
        cookiesConfigured: Boolean(tools.cookiesPath),
        traceId,
      },
      { headers: { 'x-trace-id': traceId } },
    );
  }

  const videoId = sanitizeYouTubeVideoId(req.nextUrl.searchParams.get('videoId'));
  const title = sanitizeMediaQuery(req.nextUrl.searchParams.get('title'));
  const artist = sanitizeMediaQuery(req.nextUrl.searchParams.get('artist'));
  const rawDuration = Number(req.nextUrl.searchParams.get('duration') || 0);
  const expectedDurationSec = Number.isFinite(rawDuration) && rawDuration > 0 ? rawDuration : undefined;
  const quality = (req.nextUrl.searchParams.get('quality') || 'original').trim().toLowerCase();

  if (!videoId && !title) {
    return NextResponse.json(
      { ok: false, reason: 'invalid_input', error: 'Provide videoId or title.', traceId },
      { status: 400, headers: { 'x-trace-id': traceId } },
    );
  }

  const result = await downloadAudioWithYtDlp({
    videoId,
    title,
    artist,
    expectedDurationSec,
    quality,
  });
  if (!result.ok || !result.filePath) {
    const status = result.reason === 'ytdlp_unavailable' || result.reason === 'bot_blocked' ? 503 : 404;
    console.warn(
      JSON.stringify({
        source: 'worker',
        category: 'DOWNLOAD',
        event: 'ytdlp_audio_failed',
        traceId,
        path: '/api/ytdlp-audio',
        status,
        latencyMs: Date.now() - startedAt,
        downloader: result.downloader,
        reason: result.reason || 'no_stream',
      }),
    );
    return NextResponse.json(
      {
        ok: false,
        downloader: result.downloader,
        reason: result.reason || 'no_stream',
        error: result.error || 'Unable to extract audio via yt-dlp.',
        traceId,
      },
      { status, headers: { 'x-trace-id': traceId } },
    );
  }

  const filePath = result.filePath;
  const stat = fs.statSync(filePath);
  const totalSize = stat.size;
  const mimeType = result.mimeType || inferAudioMimeFromPath(filePath);
  const rangeHeader = req.headers.get('range');

  const baseHeaders = new Headers({
    'Content-Type': mimeType,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'public, max-age=3600',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges, Content-Type, X-Kova-Downloader, x-trace-id',
    'X-Kova-Downloader': result.downloader,
    'x-trace-id': traceId,
  });

  if (rangeHeader) {
    const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(totalSize - 1, Number(match[2])) : totalSize - 1;
      if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && start < totalSize) {
        const chunkLen = end - start + 1;
        baseHeaders.set('Content-Range', `bytes ${start}-${end}/${totalSize}`);
        baseHeaders.set('Content-Length', String(chunkLen));
        const stream = fs.createReadStream(filePath, { start, end });
        return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
          status: 206,
          headers: baseHeaders,
        });
      }
    }
  }

  baseHeaders.set('Content-Length', String(totalSize));
  const stream = fs.createReadStream(filePath);
  return new NextResponse(Readable.toWeb(stream) as ReadableStream, {
    status: 200,
    headers: baseHeaders,
  });
}

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Range, Content-Type',
    },
  });
}
