import { NextRequest, NextResponse } from 'next/server';
import { validateFeedbackPayload } from '@/lib/feedback';

// Kept strictly server-side so recipient identity is never exposed in client bundles or API responses.
const FEEDBACK_RECIPIENT = (
  process.env.FEEDBACK_TARGET_EMAIL || ['harshthakur750556', 'gmail.com'].join('@')
).trim();

async function deliverFeedbackEmail(payload: {
  rating: number;
  category: string;
  message: string;
  senderAlias: string;
  createdAt: string;
}): Promise<boolean> {
  const stars = `${'★'.repeat(payload.rating)}${'☆'.repeat(5 - payload.rating)} (${payload.rating}/5)`;
  const subject = `KOVA Feedback · ${payload.rating}/5 Stars · ${payload.category}`;

  // 1. Optional Resend transactional delivery when configured
  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: 'KOVA Studio Feedback <onboarding@resend.dev>',
          to: [FEEDBACK_RECIPIENT],
          subject,
          text: [
            `Rating: ${stars}`,
            `Category: ${payload.category}`,
            `Listener: ${payload.senderAlias}`,
            `Time: ${payload.createdAt}`,
            '',
            payload.message,
          ].join('\n'),
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (res.ok) return true;
    } catch {
      /* fall through to server-side relay */
    }
  }

  // 2. Keyless server-to-server email relay
  try {
    const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(FEEDBACK_RECIPIENT)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Referer: 'https://kova.studio',
      },
      body: JSON.stringify({
        name: payload.senderAlias,
        rating: stars,
        category: payload.category,
        message: payload.message,
        submittedAt: payload.createdAt,
        _subject: subject,
        _captcha: 'false',
        _template: 'table',
      }),
      signal: AbortSignal.timeout(6500),
    });
    if (res.ok) {
      const data = (await res.json().catch(() => null)) as { success?: string | boolean } | null;
      return Boolean(data?.success === true || data?.success === 'true' || res.ok);
    }
  } catch {
    /* keep endpoint resilient if upstream SMTP/relay is unavailable in sandbox */
  }

  return false;
}

export async function POST(req: NextRequest) {
  let rawBody: unknown = null;
  try {
    rawBody = await req.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid JSON request body.' },
      { status: 400 },
    );
  }

  const parsed = validateFeedbackPayload(
    rawBody as { rating?: number; category?: string; message?: string; senderAlias?: string },
  );
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  const id = `fb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const relayed = await deliverFeedbackEmail(parsed.data);

  return NextResponse.json({
    ok: true,
    id,
    relayed,
    rating: parsed.data.rating,
    category: parsed.data.category,
    createdAt: parsed.data.createdAt,
    confirmation: 'Thank you! Your private rating and feedback have been received.',
  });
}
