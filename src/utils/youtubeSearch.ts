const ADULT_TERMS = [
  'porn', 'pornhub', 'xvideos', 'xnxx', 'xhamster', 'redtube', 'youporn',
  'hentai', 'nhentai', 'rule34', 'brazzers', 'onlyfans', 'chaturbate',
  'stripchat', 'xxx', 'nude', 'nsfw', 'sex video', 'hot sex', 'erotic',
  'boobs', 'naked', 'adult video', '18+ video',
];

export function containsAdultKeyword(text: string): boolean {
  const lower = (text || '').toLowerCase();
  if (!lower) return false;
  return ADULT_TERMS.some((term) => lower.includes(term));
}

export interface LiveYouTubeSearchResult {
  youtubeId: string;
  title: string;
  channelName: string;
  duration: string;
}

function parseDurationToSeconds(text: string): number {
  const parts = (text || '').split(':').map((p) => Number(p.trim()));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

function formatSecDuration(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return 'Lecture';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

async function fetchWithShortTimeout(url: string, ms = 7000): Promise<Response> {
  const controller = new AbortController();
  const id = window.setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    window.clearTimeout(id);
  }
}

function parseYouTubeResultsHtml(html: string): LiveYouTubeSearchResult[] {
  const results: LiveYouTubeSearchResult[] = [];
  const seen = new Set<string>();
  const match = html.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/);
  if (!match) return results;

  try {
    const data = JSON.parse(match[1]) as Record<string, unknown>;
    const walk = (node: unknown) => {
      if (!node || typeof node !== 'object' || results.length >= 15) return;
      if (Array.isArray(node)) {
        for (const item of node) walk(item);
        return;
      }
      const obj = node as Record<string, unknown>;
      if (obj.videoRenderer && typeof obj.videoRenderer === 'object') {
        const vr = obj.videoRenderer as {
          videoId?: string;
          title?: { runs?: Array<{ text?: string }>; simpleText?: string };
          ownerText?: { runs?: Array<{ text?: string }> };
          longBylineText?: { runs?: Array<{ text?: string }> };
          lengthText?: { simpleText?: string };
        };
        const vid = vr.videoId;
        const title =
          vr.title?.runs?.map((r) => r.text ?? '').join('') || vr.title?.simpleText || '';
        const duration = vr.lengthText?.simpleText || '';
        const channelName =
          vr.ownerText?.runs?.[0]?.text ||
          vr.longBylineText?.runs?.[0]?.text ||
          'YouTube';
        if (vid && title && !seen.has(vid)) {
          const secs = parseDurationToSeconds(duration);
          // Skip Shorts / ultra-short clips (< 65s) when duration is known
          if (secs === 0 || secs >= 65) {
            seen.add(vid);
            results.push({ youtubeId: vid, title, channelName, duration: duration || 'Lecture' });
          }
        }
        return;
      }
      for (const val of Object.values(obj)) {
        walk(val);
      }
    };
    walk(data);
  } catch {
    // Ignore parse errors
  }
  return results;
}

/**
 * Searches real YouTube lectures (filtering out Shorts and optionally adult keywords).
 * Uses CapacitorHttp on Android to bypass WebView CORS cleanly.
 */
export async function searchYouTubeLectures(
  rawQuery: string,
  adultFilterEnabled: boolean,
): Promise<LiveYouTubeSearchResult[]> {
  const query = rawQuery.trim();
  if (!query) return [];
  if (adultFilterEnabled && containsAdultKeyword(query)) {
    throw new Error('Blocked by Always-On Adult Content Filter.');
  }

  const encoded = encodeURIComponent(query);
  const filterResults = (list: LiveYouTubeSearchResult[]) =>
    list.filter((item) => {
      if (adultFilterEnabled && containsAdultKeyword(`${item.title} ${item.channelName}`)) {
        return false;
      }
      return true;
    });

  // 1. Direct YouTube search JSON (works natively with CapacitorHttp enabled)
  try {
    const res = await fetchWithShortTimeout(
      `https://www.youtube.com/results?search_query=${encoded}&sp=EgIQAQ%3D%3D`,
    );
    if (res.ok) {
      const html = await res.text();
      const parsed = filterResults(parseYouTubeResultsHtml(html));
      if (parsed.length > 0) return parsed;
    }
  } catch {
    // Fall through to public APIs
  }

  // 2. Piped public API fallback
  try {
    const res = await fetchWithShortTimeout(
      `https://pipedapi.kavin.rocks/search?q=${encoded}&filter=videos`,
    );
    if (res.ok) {
      const data = (await res.json()) as {
        items?: Array<{
          url?: string;
          title?: string;
          uploaderName?: string;
          duration?: number;
          isShort?: boolean;
        }>;
      };
      const items = (data.items ?? [])
        .filter((it) => !it.isShort && (typeof it.duration !== 'number' || it.duration >= 65))
        .map((it) => {
          const m = (it.url ?? '').match(/[?&]v=([a-zA-Z0-9_-]{11})/);
          return {
            youtubeId: m ? m[1] : '',
            title: it.title ?? '',
            channelName: it.uploaderName ?? 'YouTube',
            duration: formatSecDuration(it.duration ?? 0),
          };
        })
        .filter((r) => Boolean(r.youtubeId && r.title));
      const filtered = filterResults(items);
      if (filtered.length > 0) return filtered.slice(0, 15);
    }
  } catch {
    // Fall through to Invidious
  }

  // 3. Invidious public API fallback
  try {
    const res = await fetchWithShortTimeout(
      `https://inv.nadeko.net/api/v1/search?q=${encoded}&type=video`,
    );
    if (res.ok) {
      const data = (await res.json()) as Array<{
        videoId?: string;
        title?: string;
        author?: string;
        lengthSeconds?: number;
      }>;
      if (Array.isArray(data)) {
        const items = data
          .filter((it) => it.videoId && it.title && (it.lengthSeconds ?? 0) >= 65)
          .map((it) => ({
            youtubeId: it.videoId!,
            title: it.title!,
            channelName: it.author ?? 'YouTube',
            duration: formatSecDuration(it.lengthSeconds ?? 0),
          }));
        const filtered = filterResults(items);
        if (filtered.length > 0) return filtered.slice(0, 15);
      }
    }
  } catch {
    // All providers unreachable
  }

  throw new Error('Could not load live YouTube results. Check your internet connection or paste a YouTube link below.');
}
