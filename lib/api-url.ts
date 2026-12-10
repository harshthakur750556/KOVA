const RAW_ORIGIN = (process.env.NEXT_PUBLIC_KOVA_API_ORIGIN || '').trim();

export function normalizeApiOrigin(raw: string | undefined | null): string {
  const cleaned = (raw || '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  if (/^https?:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(cleaned)) {
    return cleaned;
  }
  return '';
}

export function getApiOrigin(): string {
  return normalizeApiOrigin(RAW_ORIGIN);
}

export function resolveApiUrl(inputPath: string, overrideOrigin?: string): string {
  if (!inputPath) return inputPath;
  if (/^https?:\/\//i.test(inputPath) || inputPath.startsWith('blob:') || inputPath.startsWith('data:')) {
    return inputPath;
  }
  const origin = overrideOrigin !== undefined ? normalizeApiOrigin(overrideOrigin) : getApiOrigin();
  if (!origin) return inputPath;
  if (inputPath.startsWith('/api/') || inputPath === '/api') {
    return `${origin}${inputPath}`;
  }
  return inputPath;
}
