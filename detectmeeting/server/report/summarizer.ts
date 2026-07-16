import type { TranscriptItem } from "../types";

export interface SummaryResult {
  title: string;
  summary: string;
  bulletPoints: string[];
}

export async function summarizeTranscript(
  transcriptItems: TranscriptItem[],
): Promise<SummaryResult> {
  const normalizedTexts = transcriptItems
    .map((item) => item.text.replace(/\s+/g, " ").trim())
    .filter((text) => text.length >= 2);

  // 최근 20초 (자막 20줄) 분량의 발언을 추출
  const recentContextTexts = normalizedTexts.slice(-20);
  const fullContextString = recentContextTexts.join(" ");

  const uniqueTexts = normalizedTexts.filter((text, index, array) => array.indexOf(text) === index);
  const recentUniqueTexts = uniqueTexts.slice(-5);
  const bulletPoints = recentUniqueTexts.map((text) => `- ${text}`);

  const summaryParts: string[] = [];
  
  if (recentContextTexts.length > 0) {
    summaryParts.push(`[발언 원문 컨텍스트 (감지 시점 기준 직전 20줄)]\n${fullContextString}`);
  }

  return {
    title:
      uniqueTexts[0] !== undefined
        ? `회의 요약 - ${shortenText(uniqueTexts[0], 30)}`
        : "회의 요약 - 내용 없음",
    summary:
      summaryParts.join("\n\n") || "요약 가능한 자막이 충분하지 않습니다.",
    bulletPoints,
  };
}

function shortenText(text: string, maxLength: number): string {
  if (text.length <= maxLength) {
    return text;
  }

  return `${text.slice(0, maxLength - 3)}...`;
}

const AZURE_OPENAI_ENDPOINT = "https://skax.ai-talentlab.com";
const AZURE_OPENAI_API_KEY = "atl-kzKITE9kyGzyc8L0C2oj7feu6sWGUsFZeh9sl2fY";
const AZURE_OPENAI_DEPLOYMENT = "gpt-5.4";
const AZURE_OPENAI_API_VERSION = "2024-12-01-preview";

export async function generateFinalMeetingSummaryWithLLM(
  transcriptText: string,
  detectedKeywords: { keyword: string; speakers: string[] }[]
): Promise<string> {
  const url = `${AZURE_OPENAI_ENDPOINT}/openai/deployments/${AZURE_OPENAI_DEPLOYMENT}/chat/completions?api-version=${AZURE_OPENAI_API_VERSION}`;
  
  // 전체 자막이 너무 길 경우 토큰 제한을 고려하여 앞부분 일부를 자름
  const safeTranscript = transcriptText.length > 50000 ? transcriptText.substring(0, 50000) + "...\n[최대 길이 초과로 중략]" : transcriptText;
  const keywordString = detectedKeywords.length > 0 
    ? detectedKeywords.map(d => `- ${d.keyword} (발언자: ${d.speakers.join(", ")})`).join("\n") 
    : "없음";

  const prompt = `당신은 국회 회의록 전문 요약 AI입니다.
이번 회의에서 감지된 주요 키워드와 발언자 목록은 다음과 같습니다:
${keywordString}

전체 회의 내용(자막 텍스트)을 바탕으로:
1. 위 키워드들이 각각 어떤 발언자에 의해, 어떤 문맥과 목적으로 발언되었는지 분석하세요.
2. 회의의 전체적인 주요 안건과 핵심 흐름을 요약하세요.
3. 발언자들의 주요 의견과 대립되는 관점이 있다면 함께 정리하세요.
결과는 불필요한 인사말 없이, 보고서 형식(Markdown)으로 작성해주세요.`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "api-key": AZURE_OPENAI_API_KEY
      },
      body: JSON.stringify({
        messages: [
          { role: "system", content: prompt },
          { role: "user", content: `[회의 텍스트]:\n${safeTranscript}` }
        ],
        temperature: 0.2
      })
    });

    if (!response.ok) {
      console.error("LLM Final Summary Error:", await response.text());
      return "최종 요약을 생성하는 도중 AI 서버 오류가 발생했습니다.";
    }

    const data = await response.json();
    return data.choices[0].message.content;
  } catch (error) {
    console.error("LLM Final Summary Exception:", error);
    return "최종 요약을 생성하는 도중 시스템 오류가 발생했습니다.";
  }
}

