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
