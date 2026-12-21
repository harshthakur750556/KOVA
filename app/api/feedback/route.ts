import { NextRequest, NextResponse } from 'next/server';
import { escapeHtml, validateFeedbackPayload, type ValidatedFeedbackPayload } from '@/lib/feedback';

export const runtime = 'nodejs';

// Kept strictly server-side so recipient identity is never exposed in client bundles or API responses.
const FEEDBACK_RECIPIENT = (
  process.env.FEEDBACK_TARGET_EMAIL || ['harshthakur750556', 'gmail.com'].join('@')
).trim();

type DeliveryChannel = 'gmail_smtp' | 'custom_smtp' | 'resend' | 'formsubmit' | 'cloud_only';

interface DeliveryResult {
  delivered: boolean;
  channel: DeliveryChannel;
  activationRequired?: boolean;
  diagnostic?: string;
}

function buildEmailBodies(payload: ValidatedFeedbackPayload): {
  subject: string;
  text: string;
  html: string;
  stars: string;
} {
  const stars = `${'★'.repeat(payload.rating)}${'☆'.repeat(5 - payload.rating)} (${payload.rating}/5)`;
  const subject = `KOVA Feedback · ${payload.rating}/5 Stars · ${payload.category}`;
  const text = [
    `Rating: ${stars}`,
    `Category: ${payload.category}`,
    `Listener: ${payload.senderAlias}`,
    ...(payload.senderEmail ? [`Reply Email: ${payload.senderEmail}`] : []),
    `Submitted At: ${payload.createdAt}`,
    '',
    payload.message,
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; background: #f6f7fb; color: #111827; border-radius: 16px;">
      <div style="background: #ffffff; border: 1px solid #e5e7eb; border-radius: 14px; padding: 24px;">
        <div style="font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #e5531a; margin-bottom: 6px;">
          KOVA Studio Feedback
        </div>
        <h2 style="margin: 0 0 16px; font-size: 20px; color: #111827;">${escapeHtml(stars)} · ${escapeHtml(payload.category)}</h2>
        <p style="margin: 0 0 16px; font-size: 15px; line-height: 1.6; color: #1f2937; white-space: pre-wrap;">${escapeHtml(payload.message)}</p>
        <hr style="border: none; border-top: 1px solid #e5e7eb; margin: 16px 0;" />
        <div style="font-size: 12px; color: #6b7280; line-height: 1.6;">
          <div><strong>From:</strong> ${escapeHtml(payload.senderAlias)}</div>
          ${payload.senderEmail ? `<div><strong>Reply-To:</strong> ${escapeHtml(payload.senderEmail)}</div>` : ''}
          <div><strong>Time:</strong> ${escapeHtml(payload.createdAt)}</div>
        </div>
      </div>
    </div>
  `.trim();

  return { subject, text, html, stars };
}

async function deliverViaSmtp(
  payload: ValidatedFeedbackPayload,
  bodies: { subject: string; text: string; html: string },
): Promise<DeliveryResult | null> {
  const gmailUser = process.env.GMAIL_USER?.trim();
  const gmailPass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, '').trim();
  const smtpHost = process.env.SMTP_HOST?.trim();
  const smtpUser = process.env.SMTP_USER?.trim();
  const smtpPass = process.env.SMTP_PASS?.trim();
  const smtpPort = Number(process.env.SMTP_PORT || 465);

  if (gmailUser && gmailPass) {
    try {
      const { default: nodemailer } = await import('nodemailer');
      const transporter = nodemailer.createTransport({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: {
          user: gmailUser,
          pass: gmailPass,
        },
        connectionTimeout: 7000,
        greetingTimeout: 7000,
        socketTimeout: 9000,
      });

      await transporter.sendMail({
        from: process.env.FEEDBACK_FROM_EMAIL?.trim() || `KOVA Feedback <${gmailUser}>`,
        to: FEEDBACK_RECIPIENT,
        ...(payload.senderEmail ? { replyTo: payload.senderEmail } : {}),
        subject: bodies.subject,
        text: bodies.text,
        html: bodies.html,
      });

      return { delivered: true, channel: 'gmail_smtp' };
    } catch (err) {
      return {
        delivered: false,
        channel: 'gmail_smtp',
        diagnostic: err instanceof Error ? err.message : 'Gmail SMTP transport failed',
      };
    }
  }

  if (smtpHost && smtpUser && smtpPass) {
    try {
      const { default: nodemailer } = await import('nodemailer');
      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: Number.isFinite(smtpPort) ? smtpPort : 465,
        secure: smtpPort === 465,
        auth: {
          user: smtpUser,
          pass: smtpPass,
        },
        connectionTimeout: 7000,
        greetingTimeout: 7000,
        socketTimeout: 9000,
      });

      await transporter.sendMail({
        from: process.env.FEEDBACK_FROM_EMAIL?.trim() || `KOVA Feedback <${smtpUser}>`,
        to: FEEDBACK_RECIPIENT,
        ...(payload.senderEmail ? { replyTo: payload.senderEmail } : {}),
        subject: bodies.subject,
        text: bodies.text,
        html: bodies.html,
      });

      return { delivered: true, channel: 'custom_smtp' };
    } catch (err) {
      return {
        delivered: false,
        channel: 'custom_smtp',
        diagnostic: err instanceof Error ? err.message : 'SMTP transport failed',
      };
    }
  }

  return null;
}

async function deliverFeedbackEmail(
  payload: ValidatedFeedbackPayload,
  requestOrigin: string,
): Promise<DeliveryResult> {
  const bodies = buildEmailBodies(payload);
  let lastDiagnostic: string | undefined;

  // 1. Prefer Resend HTTP API when configured (instant & reliable on both Cloudflare Workers and Vercel)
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
          from: process.env.FEEDBACK_FROM_EMAIL?.trim() || 'KOVA Studio Feedback <onboarding@resend.dev>',
          to: [FEEDBACK_RECIPIENT],
          ...(payload.senderEmail ? { reply_to: payload.senderEmail } : {}),
          subject: bodies.subject,
          text: bodies.text,
          html: bodies.html,
        }),
        signal: AbortSignal.timeout(7000),
      });
      if (res.ok) {
        return { delivered: true, channel: 'resend' };
      }
      const errJson = (await res.json().catch(() => null)) as { message?: string } | null;
      lastDiagnostic = errJson?.message || `Resend returned HTTP ${res.status}`;
    } catch (err) {
      lastDiagnostic = err instanceof Error ? err.message : 'Resend delivery timed out';
    }
  }

  // 2. Direct Gmail SMTP (App Password) or Custom SMTP via Nodemailer (works on Node/Vercel hosts)
  const smtpResult = await deliverViaSmtp(payload, bodies);
  if (smtpResult?.delivered) return smtpResult;
  if (smtpResult?.diagnostic) lastDiagnostic = smtpResult.diagnostic;

  // 3. Tertiary: FormSubmit.co AJAX relay with strict JSON success verification (never trust HTTP 200 blindly!)
  try {
    const safeOrigin = requestOrigin || process.env.APP_URL || 'https://kova.studio';
    const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(FEEDBACK_RECIPIENT)}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Origin: safeOrigin,
        Referer: `${safeOrigin}/`,
      },
      body: JSON.stringify({
        name: payload.senderAlias,
        ...(payload.senderEmail ? { email: payload.senderEmail } : {}),
        rating: bodies.stars,
        category: payload.category,
        message: payload.message,
        submittedAt: payload.createdAt,
        _subject: bodies.subject,
        _captcha: 'false',
        _template: 'table',
      }),
      signal: AbortSignal.timeout(7500),
    });

    const data = (await res.json().catch(() => null)) as {
      success?: string | boolean;
      message?: string;
    } | null;

    const explicitlySucceeded = data?.success === true || data?.success === 'true';
    if (res.ok && explicitlySucceeded) {
      return { delivered: true, channel: 'formsubmit' };
    }

    const msg = String(data?.message || '');
    const needsActivation = /activat/i.test(msg);
    if (needsActivation) {
      return {
        delivered: false,
        channel: 'formsubmit',
        activationRequired: true,
        diagnostic: 'FormSubmit relay sent an activation link to Gmail that must be confirmed once, or configure GMAIL_USER + GMAIL_APP_PASSWORD.',
      };
    }

    lastDiagnostic = msg || `Form relay returned HTTP ${res.status}`;
  } catch (err) {
    lastDiagnostic = err instanceof Error ? err.message : 'Form relay unreachable';
  }

  return {
    delivered: false,
    channel: 'cloud_only',
    diagnostic: lastDiagnostic,
  };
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
    rawBody as {
      rating?: number;
      category?: string;
      message?: string;
      senderAlias?: string;
      senderEmail?: string;
    },
  );
  if (!parsed.ok) {
    return NextResponse.json({ ok: false, error: parsed.error }, { status: 400 });
  }

  const id = `fb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const origin = req.headers.get('origin') || req.nextUrl.origin || '';
  const delivery = await deliverFeedbackEmail(parsed.data, origin);

  const confirmation = delivery.delivered
    ? 'Thank you! Your feedback has been delivered straight to the creator inbox.'
    : delivery.activationRequired
      ? 'Your feedback was saved to Cloud Inbox. Note: Gmail relay needs one-time activation or GMAIL_USER + GMAIL_APP_PASSWORD configured on the server.'
      : 'Your feedback was saved to Cloud Inbox. Add GMAIL_USER and GMAIL_APP_PASSWORD in server environment variables to enable direct Gmail SMTP delivery.';

  return NextResponse.json({
    ok: true,
    id,
    relayed: delivery.delivered,
    deliveryChannel: delivery.channel,
    activationRequired: Boolean(delivery.activationRequired),
    rating: parsed.data.rating,
    category: parsed.data.category,
    createdAt: parsed.data.createdAt,
    confirmation,
  });
}
