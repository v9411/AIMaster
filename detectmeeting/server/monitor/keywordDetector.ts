import type { KeywordRule, TranscriptItem } from "../types";

export interface KeywordMatch {
  keywordId: string;
  keyword: string;
  transcriptItemId: string;
  transcriptText: string;
  matchedAt: string;
}

export function detectKeywords(
  transcriptItems: TranscriptItem[],
  rules: KeywordRule[],
): KeywordMatch[] {
  const activeRules = rules.filter((rule) => rule.enabled);
  const matches: KeywordMatch[] = [];

  for (const transcriptItem of transcriptItems) {
    const normalizedText = transcriptItem.text.toLocaleLowerCase();

    for (const rule of activeRules) {
      const keywordTokens = rule.text.split(',').map(w => w.trim()).filter(w => w.length > 0);
      
      for (const keyword of keywordTokens) {
        if (normalizedText.includes(keyword.toLocaleLowerCase())) {
          matches.push({
            keywordId: rule.id,
            keyword,
            transcriptItemId: transcriptItem.id,
            transcriptText: transcriptItem.text,
            matchedAt: transcriptItem.capturedAt,
          });
        }
      }
    }
  }

  return matches;
}
