'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Star, Send, CheckCircle2, Loader2, MessageSquareHeart, Info } from 'lucide-react';
import {
  FEEDBACK_CATEGORIES,
  RATING_LABELS,
  validateFeedbackPayload,
  type FeedbackCategory,
} from '@/lib/feedback';

interface FeedbackSectionCardProps {
  onPersistCloud?: (entry: {
    id: string;
    rating: number;
    category: FeedbackCategory;
    message: string;
    senderAlias: string;
    createdAt: string;
  }) => Promise<void>;
}

export function FeedbackSectionCard({ onPersistCloud }: FeedbackSectionCardProps) {
  const [rating, setRating] = useState<number>(0);
  const [hoverRating, setHoverRating] = useState<number>(0);
  const [category, setCategory] = useState<FeedbackCategory>('Experience');
  const [senderAlias, setSenderAlias] = useState<string>('');
  const [senderEmail, setSenderEmail] = useState<string>('');
  const [message, setMessage] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedResult, setSubmittedResult] = useState<{
    message: string;
    relayed: boolean;
  } | null>(null);

  const displayedStars = hoverRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedResult(null);

    const validation = validateFeedbackPayload({
      rating,
      category,
      message,
      senderAlias,
      senderEmail,
    });
    if (!validation.ok) {
      setErrorMsg(validation.error);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rating: validation.data.rating,
          category: validation.data.category,
          message: validation.data.message,
          senderAlias: validation.data.senderAlias,
          senderEmail: validation.data.senderEmail,
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        id?: string;
        relayed?: boolean;
        confirmation?: string;
        error?: string;
      } | null;

      if (!res.ok || !json?.ok) {
        setErrorMsg(json?.error || 'Could not submit feedback right now. Please try again.');
        return;
      }

      if (onPersistCloud) {
        try {
          await onPersistCloud({
            id: json.id || `fb-${Date.now().toString(36)}`,
            rating: validation.data.rating,
            category: validation.data.category,
            message: validation.data.message,
            senderAlias: validation.data.senderAlias,
            createdAt: validation.data.createdAt,
          });
        } catch {
          /* non-fatal: API submission succeeded */
        }
      }

      setSubmittedResult({
        message:
          json.confirmation || 'Thank you! Your rating and feedback have been received privately.',
        relayed: Boolean(json.relayed),
      });
      setMessage('');
      setSenderAlias('');
      setSenderEmail('');
      setRating(0);
    } catch {
      setErrorMsg('Network issue while sending feedback. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section
      data-testid="settings-feedback-section"
      className="rounded-3xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface)] p-5 sm:p-6 space-y-5 shadow-[0_6px_24px_rgba(15,23,42,0.05)] dark:shadow-[0_18px_48px_rgba(0,0,0,0.34)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--kova-glass-border)] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--kova-signal-text)]">
            <MessageSquareHeart className="w-4 h-4 text-[var(--kova-signal)]" />
            <span>Direct Feedback</span>
          </div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-[var(--kova-text)]">
            Rate & Share Feedback
          </h2>
          <p className="text-xs text-[var(--kova-muted)] max-w-xl leading-relaxed">
            Send a star rating and suggestions straight to the creator. Submissions are delivered privately via email and backed up to Cloud Inbox.
          </p>
        </div>

        <div className="text-xs font-medium px-3 py-1.5 rounded-xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)]">
          Private Inbox
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Interactive 5-Star Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--kova-muted)]">Your Rating</span>
            <span
              data-testid="feedback-rating-label"
              className="text-xs font-semibold text-[var(--kova-signal-text)] tabular-nums"
            >
              {displayedStars > 0 ? `${displayedStars}/5 · ${RATING_LABELS[displayedStars]}` : 'Select Stars'}
            </span>
          </div>

          <div
            className="inline-flex items-center gap-1.5 p-1.5 rounded-2xl border border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)]"
            role="radiogroup"
            aria-label="Star rating"
          >
            {[1, 2, 3, 4, 5].map((starVal) => {
              const active = starVal <= displayedStars;
              return (
                <motion.button
                  key={starVal}
                  type="button"
                  role="radio"
                  aria-checked={rating === starVal}
                  aria-label={`Rate ${starVal} out of 5 stars`}
                  data-testid={`feedback-star-${starVal}`}
                  whileTap={{ scale: 0.88 }}
                  whileHover={{ scale: 1.08 }}
                  onMouseEnter={() => setHoverRating(starVal)}
                  onMouseLeave={() => setHoverRating(0)}
                  onClick={() => {
                    setRating(starVal);
                    setErrorMsg(null);
                  }}
                  className="w-10 h-10 rounded-xl flex items-center justify-center transition cursor-pointer"
                >
                  <Star
                    className={`w-6 h-6 transition-colors ${
                      active
                        ? 'fill-[var(--kova-signal)] text-[var(--kova-signal)]'
                        : 'text-[var(--kova-muted)]/45 hover:text-[var(--kova-signal)]/70'
                    }`}
                  />
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Category Picker */}
        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[var(--kova-muted)]">Topic</span>
          <div className="flex flex-wrap gap-1.5">
            {FEEDBACK_CATEGORIES.map((cat) => {
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  data-testid={`feedback-category-${cat.toLowerCase().replace(/\s+/g, '-')}`}
                  onClick={() => setCategory(cat)}
                  className={`h-8 px-3.5 rounded-xl border text-xs transition cursor-pointer ${
                    selected
                      ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[var(--kova-on-signal)] font-semibold'
                      : 'border-[var(--kova-glass-border)] bg-[var(--kova-surface-alt)] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Alias + Reply Email */}
        <div className="grid sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor="kova-feedback-alias"
              className="block text-xs font-medium text-[var(--kova-muted)]"
            >
              Name / Handle (Optional)
            </label>
            <input
              id="kova-feedback-alias"
              data-testid="feedback-alias-input"
              type="text"
              maxLength={64}
              value={senderAlias}
              onChange={(e) => setSenderAlias(e.target.value)}
              placeholder="Listener"
              className="w-full h-11 px-3.5 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="kova-feedback-email"
              className="block text-xs font-medium text-[var(--kova-muted)]"
            >
              Reply Email (Optional)
            </label>
            <input
              id="kova-feedback-email"
              data-testid="feedback-email-input"
              type="email"
              maxLength={120}
              value={senderEmail}
              onChange={(e) => setSenderEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full h-11 px-3.5 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
            />
          </div>
        </div>

        {/* Feedback Message */}
        <div className="space-y-1.5">
          <label
            htmlFor="kova-feedback-message"
            className="block text-xs font-medium text-[var(--kova-muted)]"
          >
            Message
          </label>
          <textarea
            id="kova-feedback-message"
            data-testid="feedback-message-input"
            rows={3}
            maxLength={1500}
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="Tell xeno what sounds great, or what you want improved..."
            className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--kova-bg)] border border-[var(--kova-glass-border)] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] resize-y min-h-[88px]"
          />
        </div>

        {errorMsg && (
          <div
            data-testid="feedback-error-msg"
            className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-600 dark:text-red-400"
          >
            {errorMsg}
          </div>
        )}

        {submittedResult && (
          <div
            data-testid="feedback-success-msg"
            className={`rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs text-[var(--kova-text)] ${
              submittedResult.relayed
                ? 'border-emerald-500/40 bg-emerald-500/10'
                : 'border-[var(--kova-signal)]/40 bg-[var(--kova-signal)]/10'
            }`}
          >
            {submittedResult.relayed ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
            ) : (
              <Info className="w-4 h-4 text-[var(--kova-signal)] shrink-0 mt-0.5" />
            )}
            <span className="leading-relaxed">{submittedResult.message}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="font-mono text-[11px] text-[var(--kova-muted)] tabular-nums">
            {message.trim().length}/1500 characters
          </span>

          <button
            type="submit"
            data-testid="feedback-submit-btn"
            disabled={submitting}
            className="h-11 px-5 rounded-full bg-[var(--kova-signal)] text-[var(--kova-on-signal)] text-xs font-semibold inline-flex items-center gap-2 hover:brightness-105 active:scale-95 transition cursor-pointer disabled:opacity-60 shadow-xs"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Send Feedback
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
