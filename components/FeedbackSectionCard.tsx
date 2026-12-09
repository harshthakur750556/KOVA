'use client';

import React, { useState } from 'react';
import { motion } from 'motion/react';
import { Star, Send, CheckCircle2, Loader2, MessageSquareHeart } from 'lucide-react';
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
  const [message, setMessage] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const displayedStars = hoverRating || rating;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmittedNotice(null);

    const validation = validateFeedbackPayload({
      rating,
      category,
      message,
      senderAlias,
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
        }),
      });
      const json = (await res.json().catch(() => null)) as {
        ok?: boolean;
        id?: string;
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
          /* non-fatal: API delivery already succeeded */
        }
      }

      setSubmittedNotice(
        json.confirmation || 'Thank you! Your rating and feedback have been received privately.',
      );
      setMessage('');
      setSenderAlias('');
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
      className="rounded-3xl border border-black/[0.09] dark:border-white/[0.12] bg-white/92 dark:bg-[var(--kova-surface)]/92 p-5 sm:p-6 space-y-5 shadow-[0_16px_44px_rgba(0,0,0,0.06),inset_0_1px_0_rgba(255,255,255,0.65)] dark:shadow-[0_20px_54px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.08)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-black/[0.06] dark:border-white/[0.08] pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--kova-signal-text)]">
            <MessageSquareHeart className="w-3.5 h-3.5 text-[var(--kova-signal)]" />
            <span>Private Direct Feedback</span>
          </div>
          <h2 className="font-shoulders text-2xl sm:text-3xl uppercase tracking-tight text-[var(--kova-text)]">
            Rate & Share Feedback
          </h2>
          <p className="text-xs text-[var(--kova-muted)] max-w-xl">
            Send a star rating and suggestions straight to the creator. Submissions are delivered privately with no personal email addresses exposed.
          </p>
        </div>

        <div className="font-mono text-[10px] uppercase tracking-[0.12em] px-3 py-1.5 rounded-xl border border-black/[0.08] dark:border-white/[0.12] bg-white/60 dark:bg-white/[0.05] text-[var(--kova-muted)]">
          Private Inbox
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Interactive 5-Star Selector */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
              Your Rating
            </span>
            <span
              data-testid="feedback-rating-label"
              className="font-mono text-xs font-semibold text-[var(--kova-signal-text)]"
            >
              {displayedStars > 0 ? `${displayedStars}/5 · ${RATING_LABELS[displayedStars]}` : 'Select Stars'}
            </span>
          </div>

          <div
            className="inline-flex items-center gap-1.5 p-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-black/[0.03] dark:bg-white/[0.04]"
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
                  whileHover={{ scale: 1.1 }}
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
                        ? 'fill-[var(--kova-signal)] text-[var(--kova-signal)] drop-shadow-[0_2px_8px_rgba(255,90,31,0.45)]'
                        : 'text-[var(--kova-muted)]/50 hover:text-[var(--kova-signal)]/70'
                    }`}
                  />
                </motion.button>
              );
            })}
          </div>
        </div>

        {/* Category Picker */}
        <div className="space-y-2">
          <span className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]">
            Topic
          </span>
          <div className="flex flex-wrap gap-1.5">
            {FEEDBACK_CATEGORIES.map((cat) => {
              const selected = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  data-testid={`feedback-category-${cat.toLowerCase().replace(/\s+/g, '-')}`}
                  onClick={() => setCategory(cat)}
                  className={`h-8 px-3 rounded-xl border font-mono text-[11px] transition cursor-pointer ${
                    selected
                      ? 'border-[var(--kova-signal)] bg-[var(--kova-signal)] text-[#050505] font-semibold'
                      : 'border-black/[0.08] dark:border-white/[0.1] bg-white/60 dark:bg-white/[0.04] text-[var(--kova-muted)] hover:text-[var(--kova-text)]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>

        {/* Optional Alias + Feedback Message */}
        <div className="grid sm:grid-cols-3 gap-3">
          <div className="sm:col-span-1 space-y-1.5">
            <label
              htmlFor="kova-feedback-alias"
              className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]"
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
              className="w-full h-11 px-3.5 rounded-xl bg-[var(--kova-bg)] border border-black/[0.1] dark:border-white/[0.12] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)]"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label
              htmlFor="kova-feedback-message"
              className="block font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--kova-muted)]"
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
              className="w-full px-3.5 py-2.5 rounded-xl bg-[var(--kova-bg)] border border-black/[0.1] dark:border-white/[0.12] focus:border-[var(--kova-signal)] outline-none text-sm text-[var(--kova-text)] placeholder:text-[var(--kova-muted)] resize-y min-h-[84px]"
            />
          </div>
        </div>

        {errorMsg && (
          <div
            data-testid="feedback-error-msg"
            className="rounded-xl border border-red-500/40 bg-red-500/10 px-3.5 py-2 text-xs text-red-500 dark:text-red-400"
          >
            {errorMsg}
          </div>
        )}

        {submittedNotice && (
          <div
            data-testid="feedback-success-msg"
            className="rounded-xl border border-[var(--kova-signal)]/50 bg-[var(--kova-signal)]/12 px-3.5 py-2.5 flex items-center gap-2 text-xs text-[var(--kova-text)]"
          >
            <CheckCircle2 className="w-4 h-4 text-[var(--kova-signal)] shrink-0" />
            <span>{submittedNotice}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="font-mono text-[10px] text-[var(--kova-muted)]">
            {message.trim().length}/1500 characters
          </span>

          <button
            type="submit"
            data-testid="feedback-submit-btn"
            disabled={submitting}
            className="h-11 px-5 rounded-xl bg-[var(--kova-signal)] text-[#050505] font-mono text-xs font-semibold uppercase tracking-[0.08em] inline-flex items-center gap-2 hover:brightness-110 active:scale-95 transition cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Sending...
              </>
            ) : (
              <>
                <Send className="w-4 h-4" />
                Send Private Feedback
              </>
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
