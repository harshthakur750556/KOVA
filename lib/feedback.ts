export type FeedbackCategory =
  | 'Experience'
  | 'Playback'
  | 'Design'
  | 'Bug Report'
  | 'Feature Idea';

export const FEEDBACK_CATEGORIES: FeedbackCategory[] = [
  'Experience',
  'Playback',
  'Design',
  'Bug Report',
  'Feature Idea',
];

export const RATING_LABELS: Record<number, string> = {
  1: 'Needs Work',
  2: 'Fair',
  3: 'Good',
  4: 'Great',
  5: 'Love It',
};

export interface FeedbackSubmissionInput {
  rating: number;
  category: string;
  message: string;
  senderAlias?: string;
  senderEmail?: string;
}

export interface ValidatedFeedbackPayload {
  rating: number;
  category: FeedbackCategory;
  message: string;
  senderAlias: string;
  senderEmail?: string;
  createdAt: string;
}

const SIMPLE_EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function validateFeedbackPayload(
  input: Partial<FeedbackSubmissionInput> | null | undefined,
): { ok: true; data: ValidatedFeedbackPayload } | { ok: false; error: string } {
  if (!input || typeof input !== 'object') {
    return { ok: false, error: 'Please select a star rating and enter your feedback.' };
  }

  const rawRating = Number(input.rating);
  if (!Number.isInteger(rawRating) || rawRating < 1 || rawRating > 5) {
    return { ok: false, error: 'Please choose a rating between 1 and 5 stars.' };
  }

  const rawMessage = typeof input.message === 'string' ? input.message.replace(/\s+/g, ' ').trim() : '';
  if (rawMessage.length < 3) {
    return { ok: false, error: 'Please write at least a few words of feedback.' };
  }
  if (rawMessage.length > 1500) {
    return { ok: false, error: 'Feedback message must be 1,500 characters or fewer.' };
  }

  const rawCategory = typeof input.category === 'string' ? input.category.trim() : 'Experience';
  const category = FEEDBACK_CATEGORIES.includes(rawCategory as FeedbackCategory)
    ? (rawCategory as FeedbackCategory)
    : 'Experience';

  const rawAlias = typeof input.senderAlias === 'string' ? input.senderAlias.replace(/\s+/g, ' ').trim() : '';
  const senderAlias = rawAlias.slice(0, 64) || 'Anonymous Listener';

  const rawEmail = typeof input.senderEmail === 'string' ? input.senderEmail.trim().slice(0, 120) : '';
  if (rawEmail && !SIMPLE_EMAIL_RX.test(rawEmail)) {
    return { ok: false, error: 'Please enter a valid reply email address, or leave it blank.' };
  }

  return {
    ok: true,
    data: {
      rating: rawRating,
      category,
      message: rawMessage,
      senderAlias,
      ...(rawEmail ? { senderEmail: rawEmail } : {}),
      createdAt: new Date().toISOString(),
    },
  };
}
