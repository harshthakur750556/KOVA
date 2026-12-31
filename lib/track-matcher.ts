export interface YouTubeSearchCandidate {
  videoId: string;
  title: string;
  channel: string;
  durationSec: number | null;
  isLive: boolean;
}

export interface TrackMatchResult {
  score: number;
  accepted: boolean;
  reason: string;
}

const NOISE_VERSION_WORDS = [
  'karaoke',
  'instrumental',
  'nightcore',
  'slowed',
  'reverb',
  '8d audio',
  'cover by',
  'piano cover',
  'guitar cover',
  'violin cover',
  'drum cover',
  'bass cover',
  'synth cover',
  'tribute to',
  'reaction',
  'tutorial',
  'teaser',
  'trailer',
  'parody',
  'mashup',
  '1 hour',
  '10 hours',
  'sped up',
  'ringtone',
  '30 second',
  '30 sec',
  '15 second',
  '15 sec',
  'snippet',
  'preview',
  'loop',
  'dashcam',
  'amv',
  'gmv',
  'tiktok',
  'shorts',
  'whatsapp',
  'status',
  'fan made',
  'fanmade',
  'edit audio',
  'type beat',
  'freestyle beat',
  'beats only',
  'beat only',
  'beat version',
  'backing track',
  'no vocals',
  'without vocals',
  'minus one',
  'off vocal',
  'off-vocal',
  'acapella',
  'a capella',
  'drums only',
  'vocals only',
  'bass boosted',
  'music box',
  'orchestral',
  'lofi version',
  'lo-fi version',
  '8-bit',
  '8bit',
  'unplugged',
  'remake',
  'reprod',
  'karaoke version',
  'instrumental version',
  'melody karaoke',
  'instrumental karaoke',
  'originally performed by',
  'originally perfomed by',
  'in the style of',
  'piano version',
  'guitar version',
  'violin version',
  'cello version',
  'flute version',
  'harp version',
  'ambient version',
  'techno version',
  'ai cover',
  'japanese version',
  'velocity mix',
  'dj mix',
  'club mix',
  'extended mix',
  'vip mix',
  'super slowed',
  'stems',
];

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const NOISE_VERSION_WORD_RULES = NOISE_VERSION_WORDS.map((word) => ({
  word,
  regex: new RegExp(`\\b${escapeRegex(word)}\\b`, 'i'),
}));

const NOISE_REGEX_RULES: Array<{ label: string; regex: RegExp; targetBypass: RegExp }> = [
  {
    label: 'instrumental tag',
    regex: /(?:\(|\[|-|\b)inst(?:\.|\b)(?!\s*a|\s*e|\s*o)/i,
    targetBypass: /\binst(?:rumental)?\b/i,
  },
  {
    label: 'bgm',
    regex: /\bbgm\b/i,
    targetBypass: /\bbgm\b/i,
  },
  {
    label: 'beat-only upload',
    regex: /\b(?:free\s+)?(?:rap|trap|drill|hip\s*hop|r&b|pop|afro|boom\s*bap)?\s*beats?\b/i,
    targetBypass: /\bbeats?\b/i,
  },
  {
    label: 'lofi flip',
    regex: /\blo[\s-]?fi\b/i,
    targetBypass: /\blo[\s-]?fi\b/i,
  },
  {
    label: 'cover version',
    regex: /\bcover\b/i,
    targetBypass: /\bcover\b/i,
  },
  {
    label: 'unofficial DJ/velocity mix',
    regex: /\b(?:velocity|bootleg|rework|refix|dj\s+\w+\s+mix)\b/i,
    targetBypass: /\b(?:velocity|bootleg|rework|refix|dj)\b/i,
  },
  {
    label: 'electronic/ambient flip',
    regex: /(?:\(|\[|\b)(?:techno|ambient|hardstyle|phonk|dubstep|synthwave|trance)(?:\)|\]|\s+version|\s+mix|\s+flip|\s+edit)\b/i,
    targetBypass: /\b(?:techno|ambient|hardstyle|phonk|dubstep|synthwave|trance)\b/i,
  },
  {
    label: 'instrumental soloist flip',
    regex: /(?:\(|\[|\b)(?:flute|cello|saxophone|sax|harp|kalimba|violin|piano|guitar)\s+(?:version|solo|cover|instrumental|remix|lofi|medley)\b/i,
    targetBypass: /\b(?:flute|cello|saxophone|sax|harp|kalimba|violin|piano|guitar)\b/i,
  },
  {
    label: 'beatmaker channel',
    regex: /\b(?:beats?\s+by|prod\.?\s*by|karaoke\s+studio|backing\s+tracks?|zzang\s+karaoke|sing\s+king)\b/i,
    targetBypass: /\b(?:beats?|karaoke|backing)\b/i,
  },
];

const STOP_WORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'or',
  'of',
  'in',
  'on',
  'at',
  'to',
  'for',
  'with',
  'official',
  'video',
  'music',
  'audio',
  'lyric',
  'lyrics',
  'hd',
  'hq',
  'mv',
  'visualizer',
  'explicit',
  'feat',
  'ft',
  'prod',
  'by',
  'topic',
  'vevo',
]);

export function stripTrackTitleMetadataNoise(title: string): string {
  const original = (title || '').replace(/\s+/g, ' ').trim();
  if (!original) return '';
  let cleaned = original
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(
      /\((?:(?:feat|ft)(?:\.|\b)|(?:with|from|official|remastered|deluxe|original motion picture)\b)[^)]*\)/gi,
      ' ',
    )
    .replace(/\s[-–—]\s(?:from\b.*|original\s+motion\s+picture\b.*|soundtrack\b.*|theme\s+from\b.*)$/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Trim stray surrounding quotes or dangling separator dashes introduced after stripping noise
  cleaned = cleaned
    .replace(/^[\s\-–—]+|[\s\-–—]+$/g, '')
    .replace(/^(["'“”‘’])(.*)\1$/, '$2')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || original;
}

export function normalizeTrackMatchText(input: string): string {
  return stripTrackTitleMetadataNoise(input || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(
      /\((?:(?:feat|ft)(?:\.|\b)|(?:with|official|audio|video|lyrics?|hd|4k|remaster(?:ed)?|deluxe|explicit)\b)[^)]*\)/gi,
      ' ',
    )
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\bfeat\.?\s+.*$/gi, ' ')
    .replace(/\bft\.?\s+.*$/gi, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeMeaningful(input: string): string[] {
  const norm = normalizeTrackMatchText(input);
  if (!norm) return [];
  const rawTokens = norm.split(' ').filter(Boolean);
  const filtered = rawTokens.filter((tok) => tok.length > 0 && !STOP_WORDS.has(tok));
  return filtered.length > 0 ? filtered : rawTokens;
}

export function parseDurationLabel(text: string): number | null {
  const clean = (text || '').trim();
  if (!/^\d{1,2}:\d{2}(?::\d{2})?$/.test(clean)) return null;
  const parts = clean.split(':').map((n) => Number(n));
  if (parts.some((n) => !Number.isFinite(n))) return null;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return null;
}

function readRunsText(node: unknown): string {
  if (!node || typeof node !== 'object') return '';
  const obj = node as { simpleText?: unknown; runs?: Array<{ text?: unknown }> };
  if (typeof obj.simpleText === 'string') return obj.simpleText.trim();
  if (Array.isArray(obj.runs)) {
    return obj.runs
      .map((r) => (typeof r?.text === 'string' ? r.text : ''))
      .join('')
      .trim();
  }
  return '';
}

function extractBalancedJsonAfter(html: string, markers: string[]): string | null {
  for (const marker of markers) {
    const idx = html.indexOf(marker);
    if (idx === -1) continue;
    const braceStart = html.indexOf('{', idx + marker.length);
    if (braceStart === -1) continue;

    let depth = 0;
    let inString = false;
    let escaped = false;
    const maxEnd = Math.min(html.length, braceStart + 2_500_000);

    for (let i = braceStart; i < maxEnd; i++) {
      const ch = html[i];
      if (inString) {
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '{') {
        depth += 1;
      } else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          return html.slice(braceStart, i + 1);
        }
      }
    }
  }
  return null;
}

function collectVideoRenderers(node: unknown, out: YouTubeSearchCandidate[], seen: Set<string>, limit: number): void {
  if (!node || typeof node !== 'object' || out.length >= limit) return;

  if (Array.isArray(node)) {
    for (const item of node) {
      if (out.length >= limit) break;
      collectVideoRenderers(item, out, seen, limit);
    }
    return;
  }

  const record = node as Record<string, unknown>;
  // Skip sponsored/ad/reel slots completely
  if ('adSlotRenderer' in record || 'promotedSparklesWebRenderer' in record || 'reelShelfRenderer' in record) {
    return;
  }

  const vr = record.videoRenderer as Record<string, unknown> | undefined;
  if (vr && typeof vr === 'object' && typeof vr.videoId === 'string') {
    const videoId = vr.videoId.trim();
    if (/^[a-zA-Z0-9_-]{11}$/.test(videoId) && !seen.has(videoId)) {
      seen.add(videoId);
      const title = readRunsText(vr.title);
      const channel = readRunsText(vr.ownerText) || readRunsText(vr.longBylineText) || '';
      const durText = readRunsText(vr.lengthText);
      const badges = Array.isArray(vr.badges) ? JSON.stringify(vr.badges).toLowerCase() : '';
      const isLive = !durText || badges.includes('"live"') || /live\s*now/i.test(durText);
      if (title) {
        out.push({
          videoId,
          title,
          channel,
          durationSec: parseDurationLabel(durText),
          isLive,
        });
      }
    }
    return;
  }

  for (const val of Object.values(record)) {
    if (out.length >= limit) break;
    if (val && typeof val === 'object') {
      collectVideoRenderers(val, out, seen, limit);
    }
  }
}

/**
 * Extracts structured YouTube search results from ytInitialData JSON,
 * strictly ignoring sponsored ads, shorts reels, and unverified sidebar IDs.
 */
export function extractStructuredYouTubeVideos(html: string, limit = 16): YouTubeSearchCandidate[] {
  if (!html) return [];
  const candidates: YouTubeSearchCandidate[] = [];
  const seen = new Set<string>();

  const jsonSlice = extractBalancedJsonAfter(html, [
    'var ytInitialData =',
    'window["ytInitialData"] =',
    'ytInitialData =',
  ]);

  if (jsonSlice) {
    try {
      const parsed = JSON.parse(jsonSlice) as unknown;
      collectVideoRenderers(parsed, candidates, seen, limit);
      if (candidates.length > 0) return candidates;
    } catch {
      /* fallback regex per videoRenderer object */
    }
  }

  // Fallback structured per-renderer match when JSON slice isn't cleanly delimited
  const blockRx =
    /"videoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})"[\s\S]{0,900}?"title":\{"runs":\[\{"text":"([^"]{1,180})"\}\][\s\S]{0,1200}?"(?:ownerText|longBylineText)":\{"runs":\[\{"text":"([^"]{1,120})"/g;
  let m: RegExpExecArray | null;
  while ((m = blockRx.exec(html)) !== null && candidates.length < limit) {
    const videoId = m[1];
    if (seen.has(videoId)) continue;
    seen.add(videoId);
    const title = m[2].replace(/\\u0026/g, '&').replace(/\\"/g, '"').trim();
    const channel = m[3].replace(/\\u0026/g, '&').replace(/\\"/g, '"').trim();
    candidates.push({
      videoId,
      title,
      channel,
      durationSec: null,
      isLive: false,
    });
  }

  return candidates;
}

/**
 * Verifies whether a candidate audio/video item genuinely matches the requested track
 * so UI metadata and playing audio never mismatch, and short fragments never hijack full songs.
 */
export function scoreTrackMatch(
  target: { title: string; artist: string; durationSec?: number },
  candidate: {
    title: string;
    channelOrArtist: string;
    durationSec?: number | null;
    isLive?: boolean;
    language?: string | null;
    albumOrLabel?: string | null;
    origFilename?: string | null;
  },
): TrackMatchResult {
  if (candidate.isLive) {
    return { score: -100, accepted: false, reason: 'live stream' };
  }

  // Strictly reject 15s-59s upload snippets / fan edits when we know the duration
  if (typeof candidate.durationSec === 'number' && candidate.durationSec > 0 && candidate.durationSec < 60) {
    return { score: -80, accepted: false, reason: 'short clip fragment (<60s)' };
  }

  const targetTitleNorm = normalizeTrackMatchText(target.title);
  const candTitleNorm = normalizeTrackMatchText(candidate.title);
  const primaryArtistRaw = (target.artist || '').split(/,|&|\bfeat\.?\b|\bft\.?\b/i)[0] || target.artist;
  const targetArtistNorm = normalizeTrackMatchText(primaryArtistRaw);
  const candArtistNorm = normalizeTrackMatchText(
    (candidate.channelOrArtist || '').replace(/ - Topic$/i, '').replace(/VEVO$/i, ''),
  );
  const combinedCandNorm = `${candTitleNorm} ${candArtistNorm}`.trim();

  if (!targetTitleNorm || !candTitleNorm) {
    return { score: 0, accepted: false, reason: 'missing title' };
  }

  // Reject mismatching derivative/unofficial/beat-only versions unless the target title itself asks for them
  const rawCandLower = `${candidate.title} ${candidate.channelOrArtist} ${candidate.albumOrLabel || ''} ${candidate.origFilename || ''}`.toLowerCase();
  const rawTargetLower = `${target.title} ${target.artist}`.toLowerCase();
  const candLang = (candidate.language || '').trim().toLowerCase();
  if (
    candLang === 'instrumental' &&
    !/\b(instrumental|karaoke|bgm|ost|score|theme)\b/i.test(rawTargetLower)
  ) {
    return { score: -90, accepted: false, reason: 'rejected instrumental language' };
  }
  if (candidate.origFilename && /\[[a-zA-Z0-9_-]{11}\]/.test(candidate.origFilename)) {
    return { score: -65, accepted: false, reason: 'rejected youtube rip filename' };
  }
  for (const { word, regex } of NOISE_VERSION_WORD_RULES) {
    if (regex.test(rawCandLower) && !regex.test(rawTargetLower)) {
      return { score: -50, accepted: false, reason: `rejected ${word}` };
    }
  }
  for (const rule of NOISE_REGEX_RULES) {
    if (rule.regex.test(rawCandLower) && !rule.targetBypass.test(rawTargetLower)) {
      return { score: -55, accepted: false, reason: `rejected ${rule.label}` };
    }
  }
  if (
    (/\bremix(?:ed|es)?\b/i.test(rawCandLower) && !/\bremix(?:ed|es)?\b/i.test(rawTargetLower)) ||
    (/\bacoustic\b/i.test(rawCandLower) && !/\bacoustic\b/i.test(rawTargetLower)) ||
    (/\blive\b/i.test(rawCandLower) && !/\blive\b/i.test(rawTargetLower)) ||
    (/\b(?:mix|flip)\b/i.test(rawCandLower) && !/\b(?:mix|flip|remix)\b/i.test(rawTargetLower))
  ) {
    return { score: -25, accepted: false, reason: 'variant mismatch' };
  }

  const targetTitleTokens = tokenizeMeaningful(target.title);
  const candCombinedTokens = new Set(`${candTitleNorm} ${candArtistNorm}`.split(' ').filter(Boolean));
  const candTitleTokens = new Set(candTitleNorm.split(' ').filter(Boolean));

  // Title overlap
  let titleHits = 0;
  for (const tok of targetTitleTokens) {
    if (candTitleTokens.has(tok) || candCombinedTokens.has(tok)) titleHits += 1;
  }
  const titleCoverage = targetTitleTokens.length > 0 ? titleHits / targetTitleTokens.length : 0;
  const exactTitlePhrase = candTitleNorm.includes(targetTitleNorm) || targetTitleNorm.includes(candTitleNorm);

  // Artist overlap (strict protection for single-word artist names like "ROSÉ" vs "Emily Rose" / "Esme Rose")
  const targetArtistTokens = tokenizeMeaningful(primaryArtistRaw);
  const candArtistTokens = tokenizeMeaningful(
    (candidate.channelOrArtist || '')
      .replace(/ - Topic$/i, '')
      .replace(/VEVO$/i, '')
      .replace(/\b(?:official|records|music|entertainment|channel)\b/gi, ''),
  );
  let artistHits = 0;
  for (const tok of targetArtistTokens) {
    if (candCombinedTokens.has(tok)) artistHits += 1;
  }
  const artistCoverage = targetArtistTokens.length > 0 ? artistHits / targetArtistTokens.length : 0;
  const exactArtistOnlyMatch =
    targetArtistTokens.length > 0 &&
    candArtistTokens.length === targetArtistTokens.length &&
    targetArtistTokens.every((tok) => candArtistTokens.includes(tok));
  const candHasCollabSeparator = /[,&/]|(?:\b(?:feat|ft|with|vs)\b\.?)|\sx\s/i.test(
    candidate.channelOrArtist || '',
  );
  const candTitleNoAccent = (candidate.title || '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  const titleExplicitlyCreditsArtist =
    Boolean(targetArtistNorm) &&
    (new RegExp(`^${escapeRegex(targetArtistNorm)}\\s*[-–—:]`, 'i').test(candTitleNoAccent) ||
      new RegExp(`\\b(?:by|feat|ft|with)\\s+${escapeRegex(targetArtistNorm)}\\b`, 'i').test(
        candTitleNorm,
      ));

  if (
    targetArtistTokens.length === 1 &&
    targetArtistNorm !== 'spotify artist' &&
    candArtistTokens.length >= 2 &&
    candArtistTokens.includes(targetArtistNorm) &&
    !candHasCollabSeparator &&
    !titleExplicitlyCreditsArtist
  ) {
    // e.g. searching for "ROSÉ" must NOT accept "Emily Rose" or "Esme Rose"
    return { score: -45, accepted: false, reason: 'artist mismatch (different solo artist)' };
  }

  const artistMatched =
    !targetArtistNorm ||
    targetArtistNorm === 'spotify artist' ||
    exactArtistOnlyMatch ||
    titleExplicitlyCreditsArtist ||
    combinedCandNorm.includes(targetArtistNorm) ||
    artistCoverage >= 0.5;

  // Duration alignment & full-song integrity check
  let durationDeltaPenalty = 0;
  if (
    typeof target.durationSec === 'number' &&
    target.durationSec >= 90 &&
    typeof candidate.durationSec === 'number' &&
    candidate.durationSec > 0
  ) {
    const minExpected = Math.max(60, Math.round(target.durationSec * 0.62));
    if (candidate.durationSec < minExpected) {
      return { score: -60, accepted: false, reason: 'truncated fragment' };
    }
    const diff = Math.abs(candidate.durationSec - target.durationSec);
    if (candidate.durationSec > 900 || diff > 95) {
      return { score: -30, accepted: false, reason: 'duration mismatch' };
    }
    if (diff <= 8) durationDeltaPenalty = -15;
    else if (diff <= 15) durationDeltaPenalty = -6;
    else if (diff > 45) durationDeltaPenalty = 30;
    else if (diff > 25) durationDeltaPenalty = 16;
  }

  let score = titleCoverage * 65 + artistCoverage * 30 - durationDeltaPenalty;
  if (exactTitlePhrase) score += 20;
  if (exactArtistOnlyMatch) score += 22;
  else if (titleExplicitlyCreditsArtist) score += 12;
  if (/topic$/i.test(candidate.channelOrArtist || '') || /official audio/i.test(candidate.title || '')) {
    score += 14;
  } else if (/vevo$/i.test(candidate.channelOrArtist || '') || /official music video/i.test(candidate.title || '')) {
    score += 10;
  } else if (/lyrics?/i.test(candidate.title || '')) {
    score += 6;
  }

  const minTitleRequired = targetTitleTokens.length <= 2 ? 1.0 : 0.65;
  const targetCoreRaw = (target.title || '').replace(/\([^)]*\)/g, ' ').replace(/\[[^\]]*\]/g, ' ');
  const targetCoreNorm = normalizeTrackMatchText(targetCoreRaw);
  const targetCoreTokens = tokenizeMeaningful(targetCoreRaw);
  let coreHits = 0;
  for (const tok of targetCoreTokens) {
    if (candTitleTokens.has(tok) || candCombinedTokens.has(tok)) coreHits += 1;
  }
  const coreTitleCoverage = targetCoreTokens.length > 0 ? coreHits / targetCoreTokens.length : 0;
  const coreExactPhrase =
    targetCoreNorm.length >= 6 && (candTitleNorm.includes(targetCoreNorm) || targetCoreNorm.includes(candTitleNorm));
  const durWithinClose =
    typeof candidate.durationSec === 'number' &&
    typeof target.durationSec === 'number' &&
    target.durationSec >= 65 &&
    Math.abs(candidate.durationSec - target.durationSec) <= 18;
  const distinctiveTitleOnlyOk =
    durWithinClose &&
    ((targetTitleTokens.length >= 3 && titleCoverage >= 0.85 && exactTitlePhrase) ||
      (targetCoreTokens.length >= 3 && coreTitleCoverage >= 0.85 && (coreExactPhrase || coreTitleCoverage >= 1.0)));
  const accepted =
    (exactTitlePhrase || coreExactPhrase || titleCoverage >= minTitleRequired || (distinctiveTitleOnlyOk && coreTitleCoverage >= 0.85)) &&
    (artistMatched || distinctiveTitleOnlyOk) &&
    score >= (distinctiveTitleOnlyOk ? 50 : 55);

  return {
    score: Math.round(score),
    accepted,
    reason: accepted ? 'verified match' : `low confidence (${score})`,
  };
}

export function selectVerifiedYouTubeCandidates(
  target: { title: string; artist: string; durationSec?: number },
  rawCandidates: YouTubeSearchCandidate[],
  limit = 5,
): YouTubeSearchCandidate[] {
  const scored = rawCandidates
    .map((cand) => ({
      cand,
      res: scoreTrackMatch(target, {
        title: cand.title,
        channelOrArtist: cand.channel,
        durationSec: cand.durationSec,
        isLive: cand.isLive,
      }),
    }))
    .filter((item) => item.res.accepted)
    .sort((a, b) => b.res.score - a.res.score);

  return scored.slice(0, limit).map((s) => s.cand);
}
