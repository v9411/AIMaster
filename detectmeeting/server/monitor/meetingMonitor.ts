import { spawn } from "node:child_process";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

import { createServerServices } from "@/lib/api/server";
import { createId } from "@/lib/storage/id";
import { appendMonitorLog, deleteMonitorCaptures } from "../storage/monitorLogStore";
import { sendMail } from "../mail/mailSender";
import {
  buildReport,
  buildReportMailBody,
  buildReportMailHtml,
  buildReportMailSubject,
} from "../report/reportBuilder";
import { generateFinalMeetingSummaryWithLLM } from "../report/summarizer";
import {
  appendMailReport,
} from "../storage/mailReportStore";
import { getKeywords } from "../storage/keywordStore";
import {
  getReports,
  saveReports,
} from "../storage/reportStore";
import { getStates, upsertMeetingState } from "../storage/stateStore";
import { clearMeetingTranscripts, getMeetingTranscriptItems } from "../storage/transcriptStore";
import { listMeetings, updateMeeting } from "../storage/jsonStorage";
import { logError, logInfo, logWarn } from "../utils/logger";
import { appPaths } from "@/lib/utils/paths";
import type { MonitorCaptureAttempt } from "@/lib/types/api";
import type { RecognizeResult } from "@/lib/types/face";
import type { Meeting, MeetingState, MonitorMode, MonitorStatus, ReportRecord } from "../types";
import type { Page } from "playwright";
import { detectKeywords } from "./keywordDetector";
import { createIdleMeetingState, runLiveMonitor } from "./subtitleMonitor";
import { runTestPlayback } from "./testPlayback";

interface MonitorRegistryEntry {
  monitorRunId: string;
  meetingId: string;
  mode: MonitorMode;
  startedAt: string;
  stopRequested: boolean;
  promise: Promise<void>;
}

const monitorRegistry = new Map<string, MonitorRegistryEntry>();

export function getMonitorRegistry(): ReadonlyMap<string, MonitorRegistryEntry> {
  return monitorRegistry;
}

export async function startMonitor(meeting: Meeting): Promise<void> {
  const existingEntry = monitorRegistry.get(meeting.id);
  if (existingEntry) {
    throw new Error(`Monitor is already running for meeting: ${meeting.id}`);
  }

  const monitorRunId = createId("monitor_run");
  const entry: MonitorRegistryEntry = {
    monitorRunId,
    meetingId: meeting.id,
    mode: meeting.mode,
    startedAt: new Date().toISOString(),
    stopRequested: false,
    promise: Promise.resolve(),
  };

  const execution = runMonitorExecution(meeting, entry).finally(() => {
    monitorRegistry.delete(meeting.id);
  });

  entry.promise = execution;
  monitorRegistry.set(meeting.id, entry);

  await upsertMeetingState({
    ...createIdleMeetingState(meeting),
    status: "running",
    currentMonitorRunId: monitorRunId,
    updatedAt: new Date().toISOString(),
  });

  await persistMeetingStatus(meeting, "running");
  await logInfo("모니터 시작", {
    scope: "monitor",
    meetingId: meeting.id,
    data: {
      category: "state-transition",
      monitorRunId,
      mode: meeting.mode,
      url: meeting.url,
      selector: meeting.subtitleSelector,
      personMonitoringEnabled: meeting.personMonitoringEnabled,
      stateTransition: `idle->running`,
    },
  });
}

export async function startTestMonitor(meeting: Meeting): Promise<void> {
  await startMonitor({
    ...meeting,
    mode: "test",
  });
}

export async function stopMonitor(meetingId: string): Promise<boolean> {
  const entry = monitorRegistry.get(meetingId);
  if (!entry) {
    return false;
  }

  entry.stopRequested = true;
  await logWarn("모니터 중지 플래그 설정", {
    scope: "monitor",
    meetingId,
    data: {
      category: "stop-requested",
      mode: entry.mode,
    },
  });
  return true;
}

async function runMonitorExecution(
  meeting: Meeting,
  entry: MonitorRegistryEntry,
): Promise<void> {
  const states = await getStates();
  const initialState = states[meeting.id]
    ? normalizeMeetingState(meeting, states[meeting.id])
    : createIdleMeetingState(meeting);
  const recognizePersonService = meeting.personMonitoringEnabled
    ? createServerServices().recognizePersonService
    : null;

  try {
    if (meeting.mode === "live") {
      await runLiveMonitor(meeting, {
        selector: meeting.subtitleSelector,
        state: initialState,
        isStopped: () => isMonitorStopRequested(meeting.id),
        onTranscriptProcessed: async (item, state, context) => {
          await handleTranscriptProcessed(
            meeting,
            item,
            state,
            context.page,
            recognizePersonService,
            entry.monitorRunId,
          );
        },
      });
    } else {
      await runTestPlayback(meeting, {
        selector: meeting.subtitleSelector,
        state: initialState,
        isStopped: () => isMonitorStopRequested(meeting.id),
        onTranscriptProcessed: async (item, state, context) => {
          await handleTranscriptProcessed(
            meeting,
            item,
            state,
            context.page,
            recognizePersonService,
            entry.monitorRunId,
          );
        },
      });
    }

    const stopRequested = entry.stopRequested || (await isPersistedMeetingStopped(meeting.id));
    const finalStatus: MonitorStatus = stopRequested
      ? meeting.mode === "test"
        ? "idle"
        : "stopped"
      : meeting.mode === "test"
        ? "completed"
        : "running";

    if (finalStatus === "completed" || finalStatus === "stopped" || finalStatus === "idle") {
      const allReports = await getReports();
      const myReports = allReports.filter((r) => r.monitorRunId === entry.monitorRunId && r.detectedKeyword && r.detectedKeyword !== "종합요약");
      
      if (myReports.length > 0) {
        const keywordMap = new Map<string, Set<string>>();
        for (const r of myReports) {
          const kw = r.detectedKeyword;
          if (kw) {
            if (!keywordMap.has(kw)) keywordMap.set(kw, new Set());
            keywordMap.get(kw)!.add(r.speaker || "미상");
          }
        }
        
        const keywordData = Array.from(keywordMap.entries()).map(([kw, speakers]) => ({
          keyword: kw,
          speakers: Array.from(speakers)
        }));
        
        const keywords = keywordData.map(d => d.keyword);
        const transcriptItems = await getMeetingTranscriptItems(meeting.id);
        const fullTranscriptText = transcriptItems.map((item) => item.text).join(" ");
        
        if (fullTranscriptText.length > 10) {
          await logInfo("최종 AI 요약 생성 시작", { scope: "monitor", meetingId: meeting.id });
          const aiSummary = await generateFinalMeetingSummaryWithLLM(fullTranscriptText, keywordData);
          
          const allSpeakers = Array.from(new Set(keywordData.flatMap(d => d.speakers))).filter(s => s !== "미상");
          const speakerText = allSpeakers.length > 0 ? allSpeakers.join(", ") : "다수 발언자";

          const finalReport: ReportRecord = {
            id: createId("report"),
            monitorRunId: entry.monitorRunId,
            meetingId: meeting.id,
            title: `[종합 요약] ${meeting.title} - AI 전체 회의 분석`,
            summary: aiSummary,
            speaker: speakerText,
            matchedKeywords: keywords,
            detectedKeyword: "종합요약",
            detectedText: "AI가 생성한 전체 회의록 맥락 종합 요약본입니다.",
            detectedAt: new Date().toISOString(),
            meetingUrl: meeting.url,
            transcriptCount: transcriptItems.length,
            transcriptFilePath: myReports[0]?.transcriptFilePath ?? "",
            bulletPoints: ["- 전체 회의 내용 AI 기반 문맥 분석 완료"],
            mailStatus: "pending",
            mailError: null,
            createdAt: new Date().toISOString(),
          };
          
          allReports.push(finalReport);
          await saveReports(allReports);
          await logInfo("최종 AI 요약 생성 완료", { scope: "monitor", meetingId: meeting.id });
        }
      }
    }

    if (stopRequested && meeting.mode === "test") {
      await resetTestRunData(meeting);
    }

    await persistMeetingStatus(meeting, finalStatus);
    await logInfo("모니터 실행 종료", {
      scope: "monitor",
      meetingId: meeting.id,
      data: {
        category: "state-transition",
        monitorRunId: entry.monitorRunId,
        mode: meeting.mode,
        finalStatus,
        stateTransition: `running->${finalStatus}`,
      },
    });
  } catch (error) {
    const latestStates = await getStates();
    const latestState = latestStates[meeting.id]
      ? normalizeMeetingState(meeting, latestStates[meeting.id])
      : initialState;
    const nextState = {
      ...latestState,
      status: "error" as const,
      updatedAt: new Date().toISOString(),
    };
    await upsertMeetingState(nextState);
    await persistMeetingStatus(meeting, "error");

    await logError("모니터 실행 실패", {
      scope: "monitor",
      meetingId: meeting.id,
      error,
      data: {
      category: "monitor-execution-failed",
      monitorRunId: entry.monitorRunId,
      mode: meeting.mode,
    },
  });
}
}

async function isMonitorStopRequested(meetingId: string): Promise<boolean> {
  if (monitorRegistry.get(meetingId)?.stopRequested) {
    return true;
  }

  return isPersistedMeetingStopped(meetingId);
}

async function isPersistedMeetingStopped(meetingId: string): Promise<boolean> {
  const states = await getStates();
  if (states[meetingId]?.status === "stopped") {
    return true;
  }

  const meetings = await listMeetings();
  return meetings.some((meeting) => meeting.id === meetingId && meeting.status === "stopped");
}

async function handleTranscriptProcessed(
  meeting: Meeting,
  item: { id: string; text: string; capturedAt: string; subtitleColor?: string | null },
  state: MeetingState,
  page: Page,
  recognizePersonService: ReturnType<typeof createServerServices>["recognizePersonService"] | null,
  monitorRunId: string,
): Promise<void> {
  const keywordRules = await getKeywords();
  const cycleId = `${meeting.id}-${item.id}-${state.lastSequence}`;
  let shouldShowCompletionBanner = false;
  await logInfo("후처리 시작", {
    scope: "monitor:postprocess",
    meetingId: meeting.id,
    monitorRunId,
    data: {
      cycleId,
      monitorRunId,
      transcriptItemId: item.id,
      text: item.text,
      sequence: state.lastSequence,
      subtitleColor: item.subtitleColor ?? null,
      keywordRuleCount: keywordRules.length,
    },
  });

  const matches = detectKeywords(
    [
      {
        id: item.id,
        meetingId: meeting.id,
        text: item.text,
        sequence: state.lastSequence,
        capturedAt: item.capturedAt,
        subtitleColor: item.subtitleColor ?? null,
      },
    ],
    keywordRules,
  );

  if (matches.length === 0) {
    await logInfo("키워드 매칭 없음", {
    scope: "monitor:postprocess",
    meetingId: meeting.id,
    monitorRunId,
    data: {
      cycleId,
      monitorRunId,
      transcriptItemId: item.id,
    },
  });
    return;
  }

  await logInfo("키워드 매칭 감지", {
    scope: "monitor:postprocess",
    meetingId: meeting.id,
    monitorRunId,
    data: {
      cycleId,
      monitorRunId,
      transcriptItemId: item.id,
      matchCount: matches.length,
      matches: matches.map((match) => ({
        keywordId: match.keywordId,
        keyword: match.keyword,
      })),
    },
  });

  const alreadyNotified = new Set(state.notifiedKeywordRuleIds ?? []);
  const newMatches = matches.filter((match) => {
    const matchedRule = keywordRules.find((rule) => rule.id === match.keywordId);
    if (!matchedRule) {
      return false;
    }

    if (matchedRule.allowDuplicatePerMeeting) {
      return true;
    }

    return !alreadyNotified.has(match.keywordId);
  });

  if (newMatches.length === 0) {
    await logWarn("중복 정책으로 발송 skip", {
    scope: "monitor:postprocess",
    meetingId: meeting.id,
    monitorRunId,
    data: {
      cycleId,
      monitorRunId,
      transcriptItemId: item.id,
      duplicateBlockedRules: matches.map((match) => match.keywordId),
    },
  });
    return;
  }

  const transcriptItems = await getMeetingTranscriptItems(meeting.id);
  const reports = await getReports();
  const mailReportEntries: Array<Parameters<typeof appendMailReport>[0]> = [];
  await logInfo("누적 자막/리포트 로드", {
    scope: "monitor:postprocess",
    meetingId: meeting.id,
    monitorRunId,
    data: {
      cycleId,
      monitorRunId,
      transcriptCount: transcriptItems.length,
      existingReportCount: reports.length,
      newMatchCount: newMatches.length,
    },
  });
  let nextState: MeetingState = normalizeMeetingState(meeting, state);

  for (const match of newMatches) {
    const matchedRules = keywordRules.filter((rule) => rule.id === match.keywordId);
    if (matchedRules.length === 0) {
      continue;
    }

    const report = await buildReport({
      meeting,
      transcriptItems,
      matchedRules,
      detectedKeyword: match.keyword,
      detectedText: match.transcriptText,
      detectedAt: match.matchedAt,
      monitorRunId,
    });
    await logInfo("리포트 생성", {
      scope: "monitor:postprocess",
      meetingId: meeting.id,
      monitorRunId,
      data: {
        cycleId,
        monitorRunId,
        reportId: report.id,
        keyword: match.keyword,
        transcriptCount: report.transcriptCount,
      },
    });

    if (meeting.personMonitoringEnabled && recognizePersonService) {
      const captureResult = await captureMeetingMonitorLog({
        meeting,
        item,
        page,
        recognizePersonService,
        keywordMatches: [match],
        reportId: report.id,
      });
      shouldShowCompletionBanner = true;
      if (captureResult.bestSpeakerName) {
        report.speaker = captureResult.bestSpeakerName;
      }
    }

    const recipientList = parseRecipientList(process.env.ALERT_MAIL_TO);
    const subject = buildReportMailSubject(report, meeting);
    const text = buildReportMailBody(report, meeting);
    const html = buildReportMailHtml(report, meeting);
    const attachments = [
      {
        filename: `${meeting.id}.txt`,
        path: report.transcriptFilePath,
      },
    ];
    await logInfo("메일 발송 준비", {
      scope: "monitor:postprocess",
      meetingId: meeting.id,
      monitorRunId,
      data: {
        cycleId,
        monitorRunId,
        recipientCount: recipientList.length,
        recipients: recipientList,
        transcriptFilePath: report.transcriptFilePath,
      },
    });
    let mailResult: { success: boolean; error?: string; messageId?: string } = { success: false, error: "알림 설정이 꺼져 있습니다.", messageId: undefined };
    
    if (meeting.emailNotificationEnabled) {
      if (recipientList.length > 0) {
        mailResult = await sendMail({
          to: recipientList,
          subject,
          text,
          html,
          attachments,
        });
      } else {
        mailResult = { success: false, error: "ALERT_MAIL_TO is not configured.", messageId: undefined };
      }
    }

    report.mailStatus = meeting.emailNotificationEnabled
      ? (mailResult.success ? "sent" : "failed")
      : "pending";
    report.mailError = mailResult.error ?? null;

    reports.push(report);
    mailReportEntries.push({
      reportId: report.id,
      meetingId: meeting.id,
      meetingTitle: meeting.title,
      reportTitle: report.title,
      detectedKeyword: report.detectedKeyword,
      detectedText: report.detectedText,
      detectedAt: report.detectedAt,
      recipients: recipientList,
      subject,
      text,
      html,
      attachments,
      transcriptCount: report.transcriptCount,
      transcriptFilePath: report.transcriptFilePath,
      mailStatus: meeting.emailNotificationEnabled ? (mailResult.success ? "sent" : "failed") : "pending",
      mailError: mailResult.error ?? null,
      messageId: mailResult.messageId ?? null,
    });
    nextState = {
      ...nextState,
      matchedKeywordIds: Array.from(
        new Set([...(nextState.matchedKeywordIds ?? []), match.keywordId]),
      ),
      notifiedKeywordRuleIds: Array.from(
        new Set([...(nextState.notifiedKeywordRuleIds ?? []), match.keywordId]),
      ),
      updatedAt: new Date().toISOString(),
    };

    if (!mailResult.success) {
      await logError("메일 발송 실패", {
        scope: "monitor:postprocess",
        meetingId: meeting.id,
        monitorRunId,
        data: {
          cycleId,
          monitorRunId,
          category: "mail-send-failed",
          keyword: match.keyword,
          reportId: report.id,
        },
        error: mailResult.error ?? "unknown error",
      });
    } else {
      await logInfo("메일 발송 성공", {
        scope: "monitor:postprocess",
        meetingId: meeting.id,
        monitorRunId,
        data: {
          cycleId,
          monitorRunId,
          keyword: match.keyword,
          reportId: report.id,
          messageId: mailResult.messageId ?? null,
        },
      });
    }
  }

  await saveReports(reports);
  for (const mailReportEntry of mailReportEntries) {
    try {
      await appendMailReport(mailReportEntry);
    } catch (error) {
      await logError("메일 리포트 저장 실패", {
        scope: "monitor:postprocess",
        meetingId: meeting.id,
        monitorRunId,
        data: {
          cycleId,
          monitorRunId,
          reportId: mailReportEntry.reportId,
          keyword: mailReportEntry.detectedKeyword,
        },
        error,
      });
    }
  }
  await upsertMeetingState(nextState);
  await logInfo("후처리 상태 저장", {
    scope: "monitor:postprocess",
    meetingId: meeting.id,
    monitorRunId,
    data: {
      cycleId,
      monitorRunId,
      matchedKeywordIds: nextState.matchedKeywordIds,
      notifiedKeywordRuleIds: nextState.notifiedKeywordRuleIds,
      reportCount: reports.length,
    },
  });

  if (shouldShowCompletionBanner) {
    await showMonitorCompletionBanner(page, "리포팅 완료");
  }
}

async function captureMeetingMonitorLog(input: {
  meeting: Meeting;
  item: { id: string; text: string; capturedAt: string; subtitleColor?: string | null };
  page: Page;
  recognizePersonService: ReturnType<typeof createServerServices>["recognizePersonService"];
  keywordMatches: Array<{ keywordId: string; keyword: string }>;
  reportId?: string;
}): Promise<{ captureSucceeded: boolean; bestSpeakerName?: string | null }> {
  await mkdir(appPaths.monitorCapturesDir, { recursive: true });

  const triggeredAt = new Date().toISOString();
  const captureMode = process.env.ASSEMBLY_CAPTURE_MODE?.trim() || "screen_region";
  const captureAttempts: MonitorCaptureAttempt[] = [];

  for (let attemptIndex = 1; attemptIndex <= MONITOR_CAPTURE_ATTEMPTS; attemptIndex += 1) {
    const capturePath = path.join(
      appPaths.monitorCapturesDir,
      `${createId("monitor_capture")}.png`,
    );

    let captureError: string | null = null;
    let recognizeResult: RecognizeResult | null = null;
    let recognizeError: string | null = null;

    try {
      if (captureMode === "screen_region") {
        await captureScreenRegion(capturePath);
      } else {
        await input.page.screenshot({
          path: capturePath,
          fullPage: false,
        });
      }

      const fileBuffer = await readFile(capturePath);
      const captureFile = new globalThis.File([fileBuffer], path.basename(capturePath), {
        type: "image/png",
      });

      recognizeResult = await input.recognizePersonService.execute(captureFile, {
        persistLog: false,
        cleanupUpload: true,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (recognizeResult) {
        recognizeError = message;
      } else {
        captureError = message;
        recognizeError = message;
      }
    }

    captureAttempts.push({
      attemptIndex,
      capturePath,
      captureMode,
      similarity: getRecognizeSimilarity(recognizeResult),
      captureError,
      recognizeResult,
      recognizeError,
      selected: false,
    });

    if (attemptIndex < MONITOR_CAPTURE_ATTEMPTS) {
      await sleep(MONITOR_CAPTURE_INTERVAL_MS);
    }
  }

  const selectedAttempt = captureAttempts.reduce<MonitorCaptureAttempt | null>((best, current) => {
    if (!best) {
      return current;
    }

    return scoreCaptureAttempt(current) > scoreCaptureAttempt(best) ? current : best;
  }, null);

  if (selectedAttempt) {
    selectedAttempt.selected = true;
  }

  await appendMonitorLog({
    id: createId("monitor_log"),
    triggeredAt,
    subtitleText: input.item.text,
    capturePath: selectedAttempt?.capturePath ?? captureAttempts[0]?.capturePath ?? "",
    reportId: input.reportId,
    captureMode,
    source: "meeting",
    meetingId: input.meeting.id,
    meetingTitle: input.meeting.title,
    triggerKeywords: input.keywordMatches.map((match) => match.keyword),
    triggerReason: "keyword_detected",
    captureError: selectedAttempt?.captureError ?? null,
    recognizeResult: selectedAttempt?.recognizeResult ?? null,
    recognizeError: selectedAttempt?.recognizeError ?? null,
    captureAttempts,
  });

  const discardedCapturePaths = captureAttempts
    .filter((attempt) => !attempt.selected)
    .map((attempt) => attempt.capturePath);
  await deleteMonitorCaptures(discardedCapturePaths);

  let bestSpeakerName: string | null = null;
  if (selectedAttempt?.recognizeResult?.recognizedFaces) {
    const faces = selectedAttempt.recognizeResult.recognizedFaces;
    if (faces.length > 0) {
      const bestFace = faces.reduce((best, f) => f.similarity > best.similarity ? f : best);
      if (bestFace.predictedName && bestFace.predictedName.toLowerCase() !== "unknown") {
        bestSpeakerName = bestFace.predictedName;
      }
    }
  }

  return {
    captureSucceeded: Boolean(selectedAttempt && !selectedAttempt.captureError),
    bestSpeakerName,
  };
}

async function showMonitorCompletionBanner(page: Page, message: string): Promise<void> {
  try {
    await page.evaluate((text) => {
      const existing = document.getElementById("monitor-completion-banner");
      if (existing) {
        existing.remove();
      }

      const banner = document.createElement("div");
      banner.id = "monitor-completion-banner";
      banner.textContent = text;
      banner.setAttribute("role", "status");
      banner.setAttribute("aria-live", "polite");
      banner.style.cssText = [
        "position: fixed",
        "right: 28px",
        "bottom: 28px",
        "z-index: 2147483647",
        "padding: 16px 22px",
        "border-radius: 14px",
        "background: linear-gradient(135deg, rgba(244, 63, 94, 0.98), rgba(249, 115, 22, 0.98))",
        "color: #ffffff",
        "font-size: 16px",
        "font-weight: 800",
        "letter-spacing: -0.02em",
        "box-shadow: 0 18px 40px rgba(244, 63, 94, 0.42), 0 0 0 1px rgba(255, 255, 255, 0.22) inset",
        "border: 1px solid rgba(255, 255, 255, 0.28)",
        "text-shadow: 0 1px 2px rgba(0, 0, 0, 0.28)",
        "pointer-events: none",
      ].join(";");
      banner.style.transform = "translateY(8px)";
      banner.style.opacity = "0";
      banner.style.transition = "opacity 180ms ease, transform 180ms ease";

      document.body.appendChild(banner);
      requestAnimationFrame(() => {
        banner.style.opacity = "1";
        banner.style.transform = "translateY(0)";
      });

      window.setTimeout(() => {
        banner.style.opacity = "0";
        banner.style.transform = "translateY(8px)";
        banner.remove();
      }, 3500);
    }, message);
  } catch {
    // Ignore overlay failures; capture/reporting should not fail because of UI decoration.
  }
}

async function captureScreenRegion(outputPath: string): Promise<void> {
  const captureScriptPath = path.join(appPaths.rootDir, "scripts", "capture-screen.ps1");
  const x = Number(process.env.ASSEMBLY_CAPTURE_X || 0);
  const y = Number(process.env.ASSEMBLY_CAPTURE_Y || 0);
  const width = Number(process.env.ASSEMBLY_CAPTURE_WIDTH || 1280);
  const height = Number(process.env.ASSEMBLY_CAPTURE_HEIGHT || 720);

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      "powershell",
      [
        "-NoProfile",
        "-ExecutionPolicy",
        "Bypass",
        "-File",
        captureScriptPath,
        "-OutputPath",
        outputPath,
        "-X",
        String(x),
        "-Y",
        String(y),
        "-Width",
        String(width),
        "-Height",
        String(height),
      ],
      {
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    let stderr = "";

    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });

    child.on("error", (error) => {
      reject(new Error(`화면 캡쳐 프로세스 실행에 실패했습니다: ${error.message}`));
    });

    child.on("close", (code) => {
      if (code !== 0) {
        reject(
          new Error(
            `화면 캡쳐에 실패했습니다. ${stderr.trim() || `exit code ${code}`}`,
          ),
        );
        return;
      }

      resolve();
    });
  });
}

function parseRecipientList(value: string | undefined): string[] {
  if (!value) {
    return [];
  }

  return value
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

const MONITOR_CAPTURE_ATTEMPTS = 5;
const MONITOR_CAPTURE_INTERVAL_MS = 1000;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    globalThis.setTimeout(resolve, ms);
  });
}

function getRecognizeSimilarity(result: RecognizeResult | null): number | null {
  const faces = result?.recognizedFaces ?? [];

  if (faces.length === 0) {
    return null;
  }

  return faces.reduce((best, face) => Math.max(best, face.similarity), -1);
}

function scoreCaptureAttempt(attempt: MonitorCaptureAttempt): number {
  if (attempt.captureError) {
    return Number.NEGATIVE_INFINITY;
  }

  return attempt.similarity ?? -1;
}

function normalizeMeetingState(meeting: Meeting, state: MeetingState): MeetingState {
  return {
    ...createIdleMeetingState(meeting),
    ...state,
    matchedKeywordIds: state.matchedKeywordIds ?? [],
    notifiedKeywordRuleIds: state.notifiedKeywordRuleIds ?? [],
  };
}

async function persistMeetingStatus(
  meeting: Meeting,
  status: MonitorStatus,
): Promise<void> {
  try {
    await updateMeeting({
      id: meeting.id,
      status,
    });
  } catch (error) {
    await logError("회의 상태 저장 실패", {
      scope: "monitor",
      meetingId: meeting.id,
      data: {
        category: "meeting-status-save-failed",
        nextStatus: status,
      },
      error,
    });
  }
}

export async function cleanupTestRunData(meeting: Meeting): Promise<void> {
  await resetTestRunData(meeting);
}

async function resetTestRunData(meeting: Meeting): Promise<void> {
  await clearMeetingTranscripts(meeting.id);
  await upsertMeetingState(createIdleMeetingState(meeting));
  await updateMeeting({
    id: meeting.id,
    status: "idle",
  });
}
