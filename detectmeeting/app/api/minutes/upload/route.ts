import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { getMeetings, saveMeetings } from '@/server/storage/meetingStore';
import { getReports, saveReports } from '@/server/storage/reportStore';
import type { Meeting, ReportRecord } from '@/server/types';

// @ts-ignore
const pdf = require('pdf-parse');

const AZURE_OPENAI_ENDPOINT = "https://skax.ai-talentlab.com";
const AZURE_OPENAI_API_KEY = "atl-kzKITE9kyGzyc8L0C2oj7feu6sWGUsFZeh9sl2fY";
const AZURE_OPENAI_DEPLOYMENT = "gpt-5.4";
const AZURE_OPENAI_API_VERSION = "2024-12-01-preview";

async function verifyKeywordWithLLM(keyword: string, context: string, retries = 3): Promise<{ discussed: boolean, speaker: string, summary: string, opinion: string }> {
  const url = `${AZURE_OPENAI_ENDPOINT}/openai/deployments/${AZURE_OPENAI_DEPLOYMENT}/chat/completions?api-version=${AZURE_OPENAI_API_VERSION}`;
  
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "api-key": AZURE_OPENAI_API_KEY
        },
        body: JSON.stringify({
          messages: [
            {
              role: "system",
              content: "당신은 국회 회의록 전문 분석 AI입니다. 주어진 회의록 발췌문에서 특정 키워드가 실제로 국회의원이나 회의 참여자의 '직접적인 구두 발언'을 통해 의미 있게 논의되었는지 엄격하게 판단해야 합니다. 의안 번호 목록, 목차, 서면 제출된 법률안 리스트, 단순 안내문, 또는 누가 발언한 것인지 명확하지 않은 문서상의 단순 기재 내용에서 키워드가 발견된 경우는 절대로 논의된 것으로 간주하지 말고 무조건 discussed: false 로 응답하세요. 반드시 다음 JSON 포맷으로만 응답하세요: {\"discussed\": true/false, \"speaker\": \"해당 키워드를 직접 발언한 사람의 이름 및 직책 (단순 기재 내용이거나 파악 불가면 '미상')\", \"summary\": \"논의된 핵심 내용 1~2줄 요약 (논의되지 않았거나 리스트/목차의 일부라면 그 이유를 기재)\", \"opinion\": \"해당 키워드를 논의한 발언자의 회의 외 공식 석상에서의 최근 의미있는 발언이나 동향에 대해 당신이 알고 있는 지식을 바탕으로 1~2줄의 의견 추가\"}"
            },
            {
              role: "user",
              content: `[분석할 키워드]: ${keyword}\n\n[회의록 발췌문]:\n${context}`
            }
          ],
          temperature: 0.1,
          response_format: { type: "json_object" }
        })
      });
      
      if (response.status === 429) {
        // Rate limit hit - wait and retry
        console.warn(`Rate limit hit (429). Retrying in ${2000 * (attempt + 1)}ms...`);
        await new Promise(r => setTimeout(r, 2000 * (attempt + 1)));
        continue;
      }
      
      if (!response.ok) {
        console.error("LLM API Error:", await response.text());
        return { discussed: true, summary: "AI 분석 실패 (기본값 통과)", speaker: "미상", opinion: "" };
      }
      
      const data = await response.json();
      const result = JSON.parse(data.choices[0].message.content);
      return {
        discussed: result.discussed === true || result.discussed === "true",
        speaker: result.speaker || "미상",
        summary: result.summary || "내용 없음",
        opinion: result.opinion || ""
      };
    } catch (error) {
      console.error(`LLM Parsing Error (Attempt ${attempt + 1}):`, error);
      if (attempt === retries - 1) {
        return { discussed: true, speaker: "분석 실패", summary: "AI 분석 에러 (기본값 통과)", opinion: "" };
      }
      await new Promise(r => setTimeout(r, 2000));
    }
  }
  return { discussed: true, speaker: "분석 실패", summary: "AI 분석 에러 (기본값 통과)", opinion: "" };
}

interface KeywordEntry {
  id: string;
  text: string;
  enabled: boolean;
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const files = formData.getAll('files') as File[];

    if (!files || files.length === 0) {
      return NextResponse.json({ success: false, error: '파일이 업로드되지 않았습니다.' }, { status: 400 });
    }

    const minutesDir = path.join(process.cwd(), 'storage', 'uploads', 'minutes');
    if (!fs.existsSync(minutesDir)) {
      fs.mkdirSync(minutesDir, { recursive: true });
    }

    const meetings = await getMeetings();
    const reports = await getReports();

    // 2. 키워드 로드 (한 번만)
    const keywordsPath = path.join(process.cwd(), 'data', 'keywords.json');
    let keywordList: string[] = [];
    if (fs.existsSync(keywordsPath)) {
      const rawKeywords = fs.readFileSync(keywordsPath, 'utf8');
      const keywordsData: KeywordEntry[] = JSON.parse(rawKeywords);
      
      keywordsData.filter(k => k.enabled).forEach(k => {
        const words = k.text.split(',').map(w => w.trim()).filter(w => w.length > 0);
        keywordList.push(...words);
      });
      keywordList = [...new Set(keywordList)];
    }

    for (const file of files) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const filePath = path.join(minutesDir, file.name);

      fs.writeFileSync(filePath, buffer);

      // 1. 회의(Meeting) 등록
      const meetingId = crypto.randomUUID();
      const newMeeting: Meeting = {
        id: meetingId,
        title: `회의록 - ${file.name}`,
        url: filePath,
        subtitleSelector: ".subtitles-box",
        mode: "test", // 기본값
        status: "completed", // 이미 완료된 파일
        personMonitoringEnabled: false,
        emailNotificationEnabled: false,
        headless: true,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      meetings.push(newMeeting);

      // 3. 바로 PDF 파싱
      if (keywordList.length > 0) {
        try {
          const data = await pdf(buffer);
          const text = data.text;
          
          const matchedKeywords = keywordList.filter(keyword => text.includes(keyword));
          const sentences = text.split(/(?<=[.!?])\s+/);
          
          const newReports: ReportRecord[] = [];
          const runId = `monitor_run_${crypto.randomUUID()}`;
          
          // 토큰 한도(Rate Limit) 초과 방지를 위한 순차 처리 및 딜레이 적용
          for (const kw of matchedKeywords) {
            const kwIndices = sentences.map((s: string, i: number) => s.includes(kw) ? i : -1).filter((i: number) => i !== -1);
            
            if (kwIndices.length > 0) {
              // 컨텍스트 크기 최적화: 블록 최대 개수 2개로 제한
              const contextBlocks = kwIndices.slice(0, 2).map((idx: number) => {
                let startIdx = idx;
                // 이전 발언자를 찾는 범위 최대 20문장으로 대폭 축소 (기존 100문장)
                for (let i = idx; i >= Math.max(0, idx - 20); i--) {
                  if (sentences[i].includes('○')) {
                    startIdx = i;
                    break;
                  }
                }
                if (startIdx === idx) {
                  startIdx = Math.max(0, idx - 5); // 화자를 찾지 못하면 직전 5문장만
                }
                
                const endIdx = Math.min(sentences.length, idx + 4);
                return sentences.slice(startIdx, endIdx).join(' ');
              });
              
              let fullContext = contextBlocks.join('\n\n[...중략...]\n\n');
              
              // 최종 텍스트 길이 강제 제한 (토큰 과부하 원천 차단)
              if (fullContext.length > 2500) {
                fullContext = fullContext.substring(0, 2500) + "...(생략)";
              }

              const aiResult = await verifyKeywordWithLLM(kw, fullContext);
              
              if (aiResult.discussed) {
                const exactSentences = sentences.filter((s: string) => s.includes(kw)).slice(0, 5);
                
                newReports.push({
                  id: crypto.randomUUID(),
                  monitorRunId: runId,
                  meetingId: meetingId,
                  title: `[회의록] ${file.name} - ${kw} 관련 논의`,
                  summary: "[AI 요약] " + aiResult.summary + (aiResult.opinion ? "\n\n[발언자 동향/의견] " + aiResult.opinion : ""),
                  speaker: aiResult.speaker,
                  matchedKeywords: [kw],
                  detectedKeyword: kw,
                  detectedText: exactSentences[0] || "",
                  detectedAt: new Date().toISOString(),
                  meetingUrl: filePath,
                  transcriptCount: exactSentences.length,
                  transcriptFilePath: filePath,
                  bulletPoints: exactSentences.map((s: string) => "- " + s),
                  mailStatus: "pending" as const,
                  mailError: null,
                  createdAt: new Date().toISOString()
                });
              }
              
              // 다음 키워드 검증 전 API 요청 속도 조절 (1.5초 대기)
              await new Promise(r => setTimeout(r, 1500));
            }
          }

          if (newReports.length > 0) {
            reports.push(...newReports);
          }
          
        } catch (err) {
          console.error(`Error parsing PDF ${file.name}:`, err);
        }
      }
    }

    await saveMeetings(meetings);
    if (keywordList.length > 0) {
      await saveReports(reports);
    }

    return NextResponse.json({ success: true, message: '파일 업로드 및 자동 파싱이 완료되었습니다.' });
  } catch (error: any) {
    console.error('File upload error:', error);
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
