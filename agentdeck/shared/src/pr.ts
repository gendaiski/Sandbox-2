const PR_RE = /https?:\/\/[A-Za-z0-9.-]+\/[\w.-]+\/[\w.-]+\/(?:pull|-\/merge_requests)\/\d+/g;

/** Finds pull/merge request URLs in free text. Heuristic: no agent hook supplies PR links. Max 20, de-duplicated, order kept. */
export function extractPrUrls(text: string | undefined | null): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  for (const m of text.matchAll(PR_RE)) {
    seen.add(m[0]);
    if (seen.size >= 20) break;
  }
  return [...seen];
}

/** "#123" style label from a PR URL. */
export function prNumber(url: string): string {
  const m = /(\d+)\/?$/.exec(url);
  return m?.[1] ? `#${m[1]}` : url;
}
