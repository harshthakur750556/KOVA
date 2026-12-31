export interface ArtistSegment {
  type: 'artist' | 'separator';
  text: string;
}

const PROTECTED_ARTIST_NAMES: readonly string[] = [
  'Tyler, The Creator',
  'Earth, Wind & Fire',
  'Crosby, Stills & Nash',
  'Crosby, Stills, Nash & Young',
  'Emerson, Lake & Palmer',
  'Peter, Paul and Mary',
  'Blood, Sweat & Tears',
  'Bob Marley & The Wailers',
  'Tom Petty & The Heartbreakers',
  'Kool & The Gang',
  'Nick Cave & The Bad Seeds',
  'Martha & The Vandellas',
  'Gladys Knight & The Pips',
  'Prince & The Revolution',
  'Bruce Springsteen & The E Street Band',
  'Siouxsie & The Banshees',
  'Gerry & The Pacemakers',
  'Buddy Holly & The Crickets',
  'Diana Ross & The Supremes',
  'Hootie & The Blowfish',
  'Florence & The Machine',
  'Simon & Garfunkel',
  'Hall & Oates',
  'Above & Beyond',
  'Chase & Status',
  'Brooks & Dunn',
  'Mumford & Sons',
  'Belle & Sebastian',
  'Angus & Julia Stone',
  '10,000 Maniacs',
];

const SUFFIX_COMMA_PATTERN = /,\s+(?:Jr\.?|Sr\.?|II|III|IV|Ph\.?D\.?)\b/gi;

// Delimiter token regex: order matters so compound patterns like " (feat. " match before ", " or "("
const DELIMITER_REGEX =
  /\s*\(\s*(?:feat\.?|ft\.?|featuring)\s+|\s*\[\s*(?:feat\.?|ft\.?|featuring)\s+|\s+(?:feat\.?|ft\.?|featuring|with)\s+|\s+&\s+|\s+[x×]\s+|\s+\/\s+|\s*;\s*|\s*[·•]\s*|(?<!\d),\s*(?!\d)/gi;

function findProtectedSpans(input: string): Array<{ start: number; end: number }> {
  const spans: Array<{ start: number; end: number }> = [];
  const lower = input.toLowerCase();

  for (const name of PROTECTED_ARTIST_NAMES) {
    const needle = name.toLowerCase();
    let from = 0;
    while (from < lower.length) {
      const idx = lower.indexOf(needle, from);
      if (idx === -1) break;
      const beforeOk = idx === 0 || !/[a-z0-9]/i.test(lower[idx - 1]);
      const afterIdx = idx + needle.length;
      const afterOk = afterIdx >= lower.length || !/[a-z0-9]/i.test(lower[afterIdx]);
      if (beforeOk && afterOk) {
        spans.push({ start: idx, end: afterIdx });
      }
      from = idx + needle.length;
    }
  }

  // Protect suffixes like "Sammy Davis, Jr." so ", Jr." isn't treated as a separate artist
  SUFFIX_COMMA_PATTERN.lastIndex = 0;
  let suffixMatch: RegExpExecArray | null;
  while ((suffixMatch = SUFFIX_COMMA_PATTERN.exec(input)) !== null) {
    spans.push({ start: suffixMatch.index, end: suffixMatch.index + suffixMatch[0].length });
  }

  return spans;
}

function isInsideProtectedSpan(
  matchStart: number,
  matchEnd: number,
  spans: ReadonlyArray<{ start: number; end: number }>,
): boolean {
  return spans.some((s) => matchStart >= s.start && matchEnd <= s.end);
}

function pushTrimmedArtistAndDelimiters(segments: ArtistSegment[], chunk: string, isInsideParenFeature: boolean) {
  if (!chunk) return;
  let working = chunk;
  let trailingParen = '';

  if (isInsideParenFeature) {
    const closingMatch = working.match(/^(.*?)(\s*[)\]]+)\s*$/);
    if (closingMatch && closingMatch[1].trim()) {
      working = closingMatch[1];
      trailingParen = closingMatch[2];
    }
  }

  const leadingWs = working.match(/^\s*/)?.[0] ?? '';
  const trailingWs = working.match(/\s*$/)?.[0] ?? '';
  const core = working.trim();

  if (leadingWs) {
    segments.push({ type: 'separator', text: leadingWs });
  }
  if (core) {
    segments.push({ type: 'artist', text: core });
  }
  if (trailingWs) {
    segments.push({ type: 'separator', text: trailingWs });
  }
  if (trailingParen) {
    segments.push({ type: 'separator', text: trailingParen });
  }
}

/**
 * Splits a multi-artist credit string into alternating clickable artist tokens and visual separators,
 * preserving display wording while letting each artist open its own artist page.
 */
export function parseArtistSegments(rawArtist: string | null | undefined): ArtistSegment[] {
  const input = (rawArtist || '').trim();
  if (!input) return [];

  const protectedSpans = findProtectedSpans(input);
  const segments: ArtistSegment[] = [];

  DELIMITER_REGEX.lastIndex = 0;
  let cursor = 0;
  let inParenFeature = false;
  let match: RegExpExecArray | null;

  while ((match = DELIMITER_REGEX.exec(input)) !== null) {
    const matchStart = match.index;
    const matchText = match[0];
    const matchEnd = matchStart + matchText.length;

    if (isInsideProtectedSpan(matchStart, matchEnd, protectedSpans)) {
      continue;
    }

    const before = input.slice(cursor, matchStart);
    if (before.trim()) {
      pushTrimmedArtistAndDelimiters(segments, before, inParenFeature);
      if (inParenFeature && /[)\]]/.test(before)) {
        inParenFeature = false;
      }
    } else if (before) {
      segments.push({ type: 'separator', text: before });
    }

    segments.push({ type: 'separator', text: matchText });
    if (/^\s*[([\[]/.test(matchText)) {
      inParenFeature = true;
    }
    cursor = matchEnd;
  }

  const tail = input.slice(cursor);
  if (tail.trim()) {
    pushTrimmedArtistAndDelimiters(segments, tail, inParenFeature);
  } else if (tail) {
    segments.push({ type: 'separator', text: tail });
  }

  // Collapse adjacent separators for cleaner DOM output
  const merged: ArtistSegment[] = [];
  for (const seg of segments) {
    const prev = merged[merged.length - 1];
    if (prev && prev.type === 'separator' && seg.type === 'separator') {
      prev.text += seg.text;
    } else {
      merged.push({ ...seg });
    }
  }

  return merged.length > 0 ? merged : [{ type: 'artist', text: input }];
}

/**
 * Extracts unique individual artist names in order of appearance.
 */
export function splitArtistNames(rawArtist: string | null | undefined): string[] {
  const segments = parseArtistSegments(rawArtist);
  const seen = new Set<string>();
  const names: string[] = [];

  for (const seg of segments) {
    if (seg.type !== 'artist') continue;
    const clean = seg.text.trim();
    const key = clean.toLowerCase();
    if (clean && !seen.has(key)) {
      seen.add(key);
      names.push(clean);
    }
  }

  return names;
}

/**
 * Normalizes an artist name for strict identity comparisons (strips diacritics, punctuation,
 * excess whitespace, and leading "the ").
 */
export function normalizeArtistKey(raw: string | null | undefined): string {
  return String(raw || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[\u2018\u2019'`]/g, '')
    .replace(/[^a-z0-9\u0900-\u097f\u0980-\u09ff\u0a00-\u0a7f\u0b80-\u0bff\u0c00-\u0c7f\u3040-\u30ff\u4e00-\u9faf\uac00-\ud7af]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^the\s+/, '');
}

const NOISE_TRIBUTE_RE =
  /\b(karaoke|tribute|ringtone|lullaby|music box|kidz bop|kids bop|parody|8-?bit|vitamin string|piano cover|acoustic cover|guitar cover|cover version|in the style of|made famous by|originally performed by)\b/i;

/**
 * Returns true if a track looks like a karaoke/tribute/cover knockoff unless the artist
 * name itself legitimately contains that word.
 */
export function isNoiseTributeTrack(
  title: string | null | undefined,
  trackArtist: string | null | undefined,
  targetArtist?: string | null | undefined,
): boolean {
  const combined = `${title || ''} ${trackArtist || ''}`;
  const target = targetArtist || '';
  if (!NOISE_TRIBUTE_RE.test(combined)) return false;
  return !NOISE_TRIBUTE_RE.test(target);
}

/**
 * Strict credited-artist matcher. Returns true ONLY if `targetArtist` is actually credited
 * as one of the performing artists on `trackArtist` — never because the song title happens
 * to mention the artist name, and never via loose substring overlap (e.g. "Sia" != "Asian",
 * "Arijit Singh" != "Various Artists").
 */
export function trackMatchesArtist(
  trackArtist: string | null | undefined,
  targetArtist: string | null | undefined,
): boolean {
  const targetKey = normalizeArtistKey(targetArtist);
  if (!targetKey || targetKey === 'various artists' || targetKey === 'artist') return false;

  const rawTrack = String(trackArtist || '');
  if (!rawTrack.trim()) return false;

  // Check each individually credited performer name extracted by the parser
  const credited = splitArtistNames(rawTrack);
  for (const name of credited) {
    const key = normalizeArtistKey(name);
    if (!key) continue;
    if (key === targetKey) return true;
  }

  // Fallback for delimiter styles not split by splitArtistNames (e.g. "Artist A / Artist B", "Artist A | Artist B")
  const altParts = rawTrack.split(/\s*[\/|;•]\s*/);
  for (const part of altParts) {
    const key = normalizeArtistKey(part);
    if (key && key === targetKey) return true;
  }

  // Multi-word exact token-bounded fallback only when a provider used an unusual delimiter
  // (e.g. "Arijit Singh vs Pritam"); never let a single word like "Sabrina" match "Sabrina Carpenter".
  if (targetKey.includes(' ') && targetKey.length >= 6 && !NOISE_TRIBUTE_RE.test(rawTrack)) {
    const fullKey = normalizeArtistKey(rawTrack);
    if (fullKey === targetKey) return true;
    const paddedFull = ` ${fullKey} `;
    const paddedTarget = ` ${targetKey} `;
    if (paddedFull.includes(paddedTarget)) {
      return true;
    }
  }

  return false;
}

const CHANNEL_SUFFIX_RE =
  /\s*(?:[-–—|•·]\s*topic|\bvevo\b|\bofficial(?:\s+(?:music|channel|artist|audio|video))?|\bmusic\b|\brecords\b|\bstudio(?:s)?\b)\s*$/i;

/**
 * Strips platform channel suffixes (e.g. " - Topic", "Official", "VEVO", "Music")
 * from YouTube/streaming artist strings while preserving the real artist name.
 */
export function stripArtistChannelSuffix(raw: string | null | undefined): string {
  let clean = String(raw || '').trim();
  if (!clean) return '';
  for (let i = 0; i < 3; i++) {
    const next = clean.replace(CHANNEL_SUFFIX_RE, '').trim();
    if (next === clean || !next) break;
    clean = next;
  }
  return clean.replace(/\s+/g, ' ').trim();
}

/**
 * Normalizes an artist name for resilient cross-source lookup comparisons.
 */
export function normalizeArtistLookupKey(raw: string | null | undefined): string {
  return normalizeArtistKey(
    stripArtistChannelSuffix(raw).replace(/\s*&\s*/g, ' and '),
  );
}

/**
 * Resilient artist credit matcher for indie/regional catalog lookups.
 * Accepts strict matches, channel-suffix variants ("Artist - Topic", "Artist Official"),
 * and punctuation/diacritic variants without allowing loose substring false positives
 * (e.g. "Sia" never matches "Asian", "Sabrina" never matches "Sabrina Carpenter").
 */
export function artistNamesMatchForLookup(
  candidateArtist: string | null | undefined,
  targetArtist: string | null | undefined,
): boolean {
  const cleanCandidate = stripArtistChannelSuffix(candidateArtist);
  const cleanTarget = stripArtistChannelSuffix(targetArtist);
  if (!cleanCandidate || !cleanTarget) return false;
  if (trackMatchesArtist(cleanCandidate, cleanTarget)) return true;

  const targetKey = normalizeArtistLookupKey(cleanTarget);
  const candKey = normalizeArtistLookupKey(cleanCandidate);
  if (!targetKey || !candKey || targetKey === 'various artists' || targetKey === 'artist') {
    return false;
  }
  if (candKey === targetKey) return true;

  // Compact whitespace comparison handles stylizations like "A R Rahman" vs "AR Rahman"
  const compactTarget = targetKey.replace(/\s+/g, '');
  const compactCand = candKey.replace(/\s+/g, '');
  if (compactTarget.length >= 4 && compactTarget === compactCand) return true;

  // Check each split credited performer after stripping suffixes
  const parts = cleanCandidate.split(/\s*(?:,|&|\+|\/|\||;|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b|\bwith\b|\bx\b)\s*/i);
  for (const part of parts) {
    const pk = normalizeArtistLookupKey(part);
    if (!pk) continue;
    if (pk === targetKey) return true;
    if (compactTarget.length >= 4 && pk.replace(/\s+/g, '') === compactTarget) return true;
  }
  return false;
}
