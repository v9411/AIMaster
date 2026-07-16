import { chromium, type Page } from "playwright";
import { upsertMeetingState } from "../storage/stateStore";
import {
  appendMeetingTranscriptItem,
  appendMeetingTranscriptText,
} from "../storage/transcriptStore";
import { logError, logInfo, logWarn } from "../utils/logger";
import type { Meeting, MeetingState, TranscriptItem } from "../types";
import {
  createIdleMeetingState,
  createFullscreenPage,
  extractSubtitleTexts,
  normalizeSubtitleText,
} from "./subtitleMonitor";

export interface TestPlaybackOptions {
  intervalMs?: number;
  selector?: string;
  state?: MeetingState;
  isStopped?: () => boolean | Promise<boolean>;
  onTranscriptProcessed?: (
    item: TranscriptItem,
    state: MeetingState,
    context: { page: Page },
  ) => Promise<void> | void;
}

const DEFAULT_INTERVAL_MS = 10; // 테스트 모드는 대기 시간 없이 초고속(터보)으로 전체 자막 분석

export async function runTestPlayback(
  meeting: Meeting,
  options: TestPlaybackOptions = {},
): Promise<TranscriptItem[]> {
  const browser = await chromium.launch({
    headless: meeting.headless,
    args: ["--start-maximized"],
  });
  const { context, page } = await createFullscreenPage(browser);

  try {
    await logInfo("테스트 모드 시작", {
      scope: "monitor:test",
      meetingId: meeting.id,
      data: {
        url: meeting.url,
        selector: options.selector ?? ".subtitles-box",
      },
    });
    await page.goto(meeting.url, { waitUntil: "domcontentloaded" });

    const extractionResult = await extractSubtitleTexts(page, options.selector ?? ".subtitles-box");
    const subtitleTexts = extractionResult.texts;
    const subtitleLines = extractionResult.liveLines;
    await logInfo("프레임 탐색 결과", {
      scope: "monitor:test",
      meetingId: meeting.id,
      data: {
        retryCount: extractionResult.retryCount,
        frames: extractionResult.frameSnapshots.map((snapshot) => ({
          frameIndex: snapshot.frameIndex,
          frameName: snapshot.frameName,
          frameUrl: snapshot.frameUrl,
          elementCount: snapshot.elementCount,
          extractedCount: snapshot.extractedCount,
          detached: snapshot.detached,
          errorMessage: snapshot.errorMessage,
        })),
      },
    });
    await logInfo("선택 프레임", {
      scope: "monitor:test",
      meetingId: meeting.id,
      data: {
        retryCount: extractionResult.retryCount,
        matchedFrameIndex: extractionResult.matchedFrameIndex,
        matchedFrameName: extractionResult.matchedFrameName,
        matchedFrameUrl: extractionResult.matchedFrameUrl,
        matchedElementCount: extractionResult.matchedElementCount,
      },
    });
    await logInfo("자막 추출 결과", {
      scope: "monitor:test",
      meetingId: meeting.id,
      data: {
        extractedCount: subtitleTexts.length,
        selector: options.selector ?? ".subtitles-box",
        sample: subtitleTexts.slice(0, 5),
        retryCount: extractionResult.retryCount,
      },
    });
    if (subtitleTexts.length === 0) {
      await logWarn("자막 0건 추출", {
        scope: "monitor:test",
        meetingId: meeting.id,
        data: {
          selector: options.selector ?? ".subtitles-box",
          url: meeting.url,
          frameCount: extractionResult.frameSnapshots.length,
        },
      });
      throw new Error("No subtitle text was extracted from any frame.");
    }
    const initialState = options.state
      ? {
          ...createIdleMeetingState(meeting),
          ...options.state,
          currentMonitorRunId: options.state.currentMonitorRunId ?? null,
          matchedKeywordIds: options.state.matchedKeywordIds ?? [],
          notifiedKeywordRuleIds: options.state.notifiedKeywordRuleIds ?? [],
        }
      : createIdleMeetingState(meeting);
    let currentState: MeetingState = {
      ...initialState,
      status: "running",
      currentMonitorRunId: initialState.currentMonitorRunId ?? null,
      updatedAt: new Date().toISOString(),
    };
    const processedItems: TranscriptItem[] = [];
    const startIndex = Math.max(0, initialState.lastSequence);

    await upsertMeetingState(currentState);
    await logInfo("재생 시작 위치 확인", {
      scope: "monitor:test",
      meetingId: meeting.id,
      data: {
        startIndex,
        previousLastSequence: initialState.lastSequence,
      },
    });

    for (let index = startIndex; index < subtitleTexts.length; index += 1) {
      if (await isStopRequested(options)) {
        currentState = {
          ...currentState,
          status: "stopped",
          currentMonitorRunId: currentState.currentMonitorRunId ?? null,
          updatedAt: new Date().toISOString(),
        };

        await upsertMeetingState(currentState);
        await logWarn("중지 요청 수신", {
          scope: "monitor:test",
          meetingId: meeting.id,
          data: {
            stoppedAtSequence: currentState.lastSequence,
          },
        });
        break;
      }

      const normalizedText = normalizeSubtitleText(subtitleTexts[index] ?? "");
      if (!normalizedText) {
        await logWarn("빈 자막 skip", {
          scope: "monitor:test",
          meetingId: meeting.id,
          data: {
            sourceIndex: index,
          },
        });
        continue;
      }

      const previousItem = processedItems[processedItems.length - 1];
      if (previousItem && previousItem.text === normalizedText) {
        await logWarn("연속 중복 자막 skip", {
          scope: "monitor:test",
          meetingId: meeting.id,
          data: {
            sourceIndex: index,
            text: normalizedText,
          },
        });
        continue;
      }

      const transcriptItem: TranscriptItem = {
        id: `${meeting.id}-${index + 1}`,
        meetingId: meeting.id,
        text: normalizedText,
        sequence: index + 1,
        capturedAt: new Date().toISOString(),
        subtitleColor: subtitleLines[index]?.color ?? null,
      };

      await logInfo("1초 자막 처리", {
        scope: "monitor:test",
        meetingId: meeting.id,
        data: {
          sequence: transcriptItem.sequence,
          text: transcriptItem.text,
        },
      });

      await appendMeetingTranscriptText(meeting.id, transcriptItem.text);
      await appendMeetingTranscriptItem(meeting.id, transcriptItem);

      currentState = {
        ...currentState,
        lastSequence: transcriptItem.sequence,
        lastCapturedAt: transcriptItem.capturedAt,
        updatedAt: new Date().toISOString(),
      };

      await upsertMeetingState(currentState);

      processedItems.push(transcriptItem);
      await options.onTranscriptProcessed?.(transcriptItem, currentState, { page });

      if (index < subtitleTexts.length - 1) {
        await delay(options.intervalMs ?? DEFAULT_INTERVAL_MS);
      }
    }

    if (!(await isStopRequested(options))) {
      currentState = {
        ...currentState,
        status: "completed",
        currentMonitorRunId: null,
        updatedAt: new Date().toISOString(),
      };

      await upsertMeetingState(currentState);
      await logInfo("테스트 재생 완료", {
        scope: "monitor:test",
        meetingId: meeting.id,
        data: {
          processedCount: processedItems.length,
          extractedCount: subtitleTexts.length,
          finalLastSequence: currentState.lastSequence,
          finalStatus: currentState.status,
        },
      });
    }

    return processedItems;
  } catch (error) {
    await logError("테스트 재생 실패", {
      scope: "monitor:test",
      meetingId: meeting.id,
      error,
    });
    throw error;
  } finally {
    await page.close();
    await context.close();
    await browser.close();
  }
}

export async function playTestTranscript(
  meeting: Meeting,
  transcriptItems: TranscriptItem[],
  options: TestPlaybackOptions = {},
): Promise<TranscriptItem[]> {
  void transcriptItems;
  return runTestPlayback(meeting, options);
}

async function isStopRequested(options: Pick<TestPlaybackOptions, "isStopped">): Promise<boolean> {
  return (await options.isStopped?.()) ?? false;
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}
