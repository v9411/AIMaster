import { chromium, type BrowserContext, type Frame, type Page } from "playwright";
import { updateMeeting } from "../storage/jsonStorage";
import { upsertMeetingState } from "../storage/stateStore";
import {
  appendMeetingTranscriptItem,
  appendMeetingTranscriptText,
  getMeetingTranscriptItems,
} from "../storage/transcriptStore";
import { logError, logInfo, logWarn } from "../utils/logger";
import type { KeywordRule, Meeting, MeetingState, MonitorStatus, TranscriptItem } from "../types";

export interface SubtitleMonitorContext {
  meeting: Meeting;
  keywords: KeywordRule[];
  state?: MeetingState;
}

export interface SubtitleMonitorResult {
  items: TranscriptItem[];
  nextState: MeetingState;
}

export async function collectSubtitles(
  context: SubtitleMonitorContext,
): Promise<SubtitleMonitorResult> {
  // TODO: Implement live subtitle collection.
  return {
    items: [],
    nextState: {
      meetingId: context.meeting.id,
      status: "idle",
      mode: context.meeting.mode,
      lastSequence: 0,
      lastCapturedAt: null,
      matchedKeywordIds: [],
      notifiedKeywordRuleIds: [],
      updatedAt: new Date(0).toISOString(),
    },
  };
}

export interface LiveMonitorOptions {
  selector?: string;
  pollIntervalMs?: number;
  state?: MeetingState;
  isStopped?: () => boolean | Promise<boolean>;
  onTranscriptProcessed?: (
    item: TranscriptItem,
    state: MeetingState,
    context: { page: Page },
  ) => Promise<void> | void;
}

const DEFAULT_POLL_INTERVAL_MS = 2000;
const DEFAULT_EXTRACTION_RETRY_DELAY_MS = 500;
const DEFAULT_EXTRACTION_RETRY_COUNT = 8;
const DEFAULT_TEST_SUBTITLE_SELECTOR = ".subtitles-box";
const DEFAULT_LIVE_SUBTITLE_SELECTOR = ".incont";
const LIVE_SUBTITLE_READY_TIMEOUT_MS = 30000;
const LIVE_SEEN_CACHE_LIMIT = 3000;
const LIVE_RESTART_TEXT_DEDUPE_LIMIT = 20;
const WAITING_FAILURE_CATEGORIES = new Set(["selector-no-match", "all-frames-empty"]);
const LIVE_SUBTITLE_SELECTORS = [
  ".incont",
  ".incont .smi_word",
  ".smi_word",
];
const LIVE_SUBTITLE_TOGGLE_SELECTOR = ".btn_subtit_ai";
const LIVE_SUBTITLE_READY_SELECTOR = ".incont .smi_word, .smi_word";

export interface FrameExtractionSnapshot {
  frameIndex: number;
  frameUrl: string;
  frameName: string;
  elementCount: number;
  extractedCount: number;
  sample: string[];
  detached: boolean;
  errorMessage: string | null;
}

export interface SubtitleExtractionResult {
  texts: string[];
  liveLines: LiveSubtitleLine[];
  matchedFrameUrl: string | null;
  matchedFrameName: string | null;
  matchedFrameIndex: number | null;
  matchedElementCount: number;
  retryCount: number;
  frameSnapshots: FrameExtractionSnapshot[];
  failureCategory: string | null;
}

interface LiveSubtitleLine {
  key: string | null;
  text: string;
  isActive: boolean | null;
  color: string | null;
}

interface LiveUnseenLine {
  cacheKey: string;
  text: string;
  color: string | null;
}

type ExtractionMode = "test" | "live";

export function normalizeSubtitleText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export async function extractSubtitleTexts(
  page: Page,
  selector: string = DEFAULT_TEST_SUBTITLE_SELECTOR,
  options: { maxRetries?: number; retryDelayMs?: number } = {},
): Promise<SubtitleExtractionResult> {
  const maxRetries = options.maxRetries ?? DEFAULT_EXTRACTION_RETRY_COUNT;
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_EXTRACTION_RETRY_DELAY_MS;
  let latestResult: SubtitleExtractionResult = createEmptyExtractionResult();

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      latestResult = await extractSubtitleTextsOnce(page, selector);
    } catch (error) {
      if (!isFrameDetachedError(error)) {
        throw error;
      }

      latestResult = createEmptyExtractionResult();
      latestResult.retryCount = attempt;

      if (attempt < maxRetries) {
        await delay(retryDelayMs);
        continue;
      }

      throw error;
    }

    latestResult.retryCount = attempt;

    if (latestResult.texts.length > 0) {
      return latestResult;
    }

    if (attempt < maxRetries) {
      await delay(retryDelayMs);
    }
  }

  return latestResult;
}

export async function extractLiveSubtitleTexts(
  page: Page,
  selector: string = DEFAULT_LIVE_SUBTITLE_SELECTOR,
  options: { maxRetries?: number; retryDelayMs?: number } = {},
): Promise<SubtitleExtractionResult> {
  const maxRetries = options.maxRetries ?? DEFAULT_EXTRACTION_RETRY_COUNT;
  const retryDelayMs = options.retryDelayMs ?? DEFAULT_EXTRACTION_RETRY_DELAY_MS;
  let latestResult: SubtitleExtractionResult = createEmptyExtractionResult();

  for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
    try {
      latestResult = await extractLiveSubtitleTextsOnce(page, selector);
    } catch (error) {
      if (!isFrameDetachedError(error)) {
        throw error;
      }

      latestResult = createEmptyExtractionResult();
      latestResult.retryCount = attempt;

      if (attempt < maxRetries) {
        await delay(retryDelayMs);
        continue;
      }

      throw error;
    }

    latestResult.retryCount = attempt;

    if (latestResult.texts.length > 0) {
      return latestResult;
    }

    if (attempt < maxRetries) {
      await delay(retryDelayMs);
    }
  }

  return latestResult;
}

export function createIdleMeetingState(meeting: Meeting): MeetingState {
  return {
    meetingId: meeting.id,
    status: "idle",
    mode: meeting.mode,
    currentMonitorRunId: null,
    lastSequence: 0,
    lastCapturedAt: null,
    matchedKeywordIds: [],
    notifiedKeywordRuleIds: [],
    updatedAt: new Date().toISOString(),
  };
}

export async function runLiveMonitor(
  meeting: Meeting,
  options: LiveMonitorOptions = {},
): Promise<TranscriptItem[]> {
  const browser = await chromium.launch({
    headless: meeting.headless,
    args: ["--start-maximized"],
  });
  const { context, page } = await createFullscreenPage(browser);

  try {
    await logInfo("라이브 모드 시작", {
      scope: "monitor:live",
      meetingId: meeting.id,
      data: {
        url: meeting.url,
        selector: options.selector ?? DEFAULT_LIVE_SUBTITLE_SELECTOR,
      },
    });
    await page.goto(meeting.url, { waitUntil: "domcontentloaded" });
    await enableLiveSubtitlePanel(page, meeting);

    const initialState = options.state
      ? {
          ...createIdleMeetingState(meeting),
          ...options.state,
          currentMonitorRunId: options.state.currentMonitorRunId ?? null,
          matchedKeywordIds: options.state.matchedKeywordIds ?? [],
          notifiedKeywordRuleIds: options.state.notifiedKeywordRuleIds ?? [],
        }
      : createIdleMeetingState(meeting);
    const existingItems = await getMeetingTranscriptItems(meeting.id);
    const processedItems: TranscriptItem[] = [];
    let currentState: MeetingState = {
      ...initialState,
      status: "running",
      currentMonitorRunId: initialState.currentMonitorRunId ?? null,
      lastSequence: Math.max(initialState.lastSequence, existingItems.length),
      updatedAt: new Date().toISOString(),
    };
    let lastSavedText = existingItems[existingItems.length - 1]?.text ?? null;
    let persistedMeetingStatus: MonitorStatus = "running";
    const seenLiveKeys = new Set<string>();
    const seenLiveKeyQueue: string[] = [];

    for (const item of existingItems.slice(-LIVE_RESTART_TEXT_DEDUPE_LIMIT)) {
      rememberLiveKey(`text:${item.text}`, seenLiveKeys, seenLiveKeyQueue);
    }

    await upsertMeetingState(currentState);
    await logInfo("라이브 감시 시작 위치 확인", {
      scope: "monitor:live",
      meetingId: meeting.id,
      data: {
        previousLastSequence: initialState.lastSequence,
        existingItemCount: existingItems.length,
        stateTransition: "idle->running",
      },
    });

    while (!(await isStopRequested(options))) {
      const cycleId = `${meeting.id}-${Date.now()}`;
      const pollStartedAt = Date.now();
      let extractionResult = await extractLiveSubtitleTexts(
        page,
        options.selector ?? DEFAULT_LIVE_SUBTITLE_SELECTOR,
        {
          maxRetries: 1,
          retryDelayMs: 0,
        },
      );

      if (extractionResult.texts.length === 0) {
        await enableLiveSubtitlePanel(page, meeting, {
          forceRefresh: true,
          waitForReady: true,
        });
        extractionResult = await extractLiveSubtitleTexts(
          page,
          options.selector ?? DEFAULT_LIVE_SUBTITLE_SELECTOR,
          {
            maxRetries: 1,
            retryDelayMs: 0,
          },
        );
      }

      const subtitleTexts = extractionResult.texts;
      const unseenLines = getLiveUnseenLines(
        extractionResult.liveLines,
        subtitleTexts,
        seenLiveKeys,
        seenLiveKeyQueue,
        lastSavedText,
      );
      let savedCount = 0;
      let skippedCount = 0;
      const lastSequenceBefore = currentState.lastSequence;
      await logInfo("라이브 폴링 결과", {
        scope: "monitor:live",
        meetingId: meeting.id,
        data: {
          cycleId,
          pollStartedAt: new Date(pollStartedAt).toISOString(),
          pollEndedAt: new Date().toISOString(),
          durationMs: Date.now() - pollStartedAt,
          extractedCount: subtitleTexts.length,
          unseenCount: unseenLines.length,
          lastSequence: currentState.lastSequence,
          retryCount: extractionResult.retryCount,
          matchedFrameIndex: extractionResult.matchedFrameIndex,
          matchedFrameName: extractionResult.matchedFrameName,
          matchedFrameUrl: extractionResult.matchedFrameUrl,
          failureCategory: extractionResult.failureCategory,
        },
      });
      await logInfo("프레임 탐색 결과", {
        scope: "monitor:live",
        meetingId: meeting.id,
        data: {
          cycleId,
          frameCount: extractionResult.frameSnapshots.length,
          frames: extractionResult.frameSnapshots.map((snapshot) => ({
            frameIndex: snapshot.frameIndex,
            frameName: snapshot.frameName,
            frameUrl: snapshot.frameUrl,
            elementCount: snapshot.elementCount,
            extractedCount: snapshot.extractedCount,
            detached: snapshot.detached,
            errorMessage: snapshot.errorMessage,
            sample: snapshot.sample,
          })),
        },
      });
      if (subtitleTexts.length === 0) {
        const nextStatus = WAITING_FAILURE_CATEGORIES.has(extractionResult.failureCategory ?? "")
          ? "waiting"
          : "running";
        currentState = {
          ...currentState,
          status: nextStatus,
          updatedAt: new Date().toISOString(),
        };
        await upsertMeetingState(currentState);
        if (persistedMeetingStatus !== nextStatus) {
          await updateMeeting({
            id: meeting.id,
            status: nextStatus,
          });
          persistedMeetingStatus = nextStatus;
        }
        await logWarn("라이브 자막 0건 추출", {
          scope: "monitor:live",
          meetingId: meeting.id,
          data: {
            cycleId,
            selector: options.selector ?? DEFAULT_LIVE_SUBTITLE_SELECTOR,
            url: meeting.url,
            frameCount: extractionResult.frameSnapshots.length,
            failureCategory: extractionResult.failureCategory ?? "all-frames-empty",
          },
        });
      }

      for (const line of unseenLines) {
        const normalizedText = normalizeSubtitleText(line.text);
        if (!normalizedText) {
          skippedCount += 1;
          await logWarn("빈 자막 skip", {
            scope: "monitor:live",
            meetingId: meeting.id,
            data: {
              cycleId,
              sourceKey: line.cacheKey,
              skipReason: "empty-normalized",
            },
          });
          continue;
        }

        if (lastSavedText === normalizedText) {
          currentState = {
            ...currentState,
            lastSequence: currentState.lastSequence + 1,
            updatedAt: new Date().toISOString(),
          };
          await upsertMeetingState(currentState);
          skippedCount += 1;
          await logWarn("중복 자막 skip", {
            scope: "monitor:live",
            meetingId: meeting.id,
            data: {
              cycleId,
              text: normalizedText,
              sourceKey: line.cacheKey,
              lastSequence: currentState.lastSequence,
              skipReason: "duplicate-consecutive",
            },
          });
          continue;
        }

    const transcriptItem: TranscriptItem = {
      id: `${meeting.id}-${currentState.lastSequence + 1}`,
      meetingId: meeting.id,
      text: normalizedText,
      sequence: currentState.lastSequence + 1,
      capturedAt: new Date().toISOString(),
      subtitleColor: line.color ?? null,
    };

        await logInfo("새 자막 처리", {
          scope: "monitor:live",
          meetingId: meeting.id,
          data: {
            cycleId,
            sequence: transcriptItem.sequence,
            text: transcriptItem.text,
            sourceKey: line.cacheKey,
            capturedAt: transcriptItem.capturedAt,
            sourceFrameIndex: extractionResult.matchedFrameIndex,
          },
        });

        await appendMeetingTranscriptText(meeting.id, transcriptItem.text);
        await appendMeetingTranscriptItem(meeting.id, transcriptItem);

        currentState = {
          ...currentState,
          status: "running",
          lastSequence: transcriptItem.sequence,
          lastCapturedAt: transcriptItem.capturedAt,
          updatedAt: new Date().toISOString(),
        };

        await upsertMeetingState(currentState);
        if (persistedMeetingStatus !== "running") {
          await updateMeeting({
            id: meeting.id,
            status: "running",
          });
          persistedMeetingStatus = "running";
        }
        await options.onTranscriptProcessed?.(transcriptItem, currentState, { page });

        lastSavedText = transcriptItem.text;
        processedItems.push(transcriptItem);
        savedCount += 1;
      }

      await logInfo("라이브 사이클 요약", {
        scope: "monitor:live",
        meetingId: meeting.id,
        data: {
          cycleId,
          savedCount,
          skippedCount,
          lastSequenceBefore,
          lastSequenceAfter: currentState.lastSequence,
          stopRequested: await isStopRequested(options),
        },
      });

      if (await isStopRequested(options)) {
        break;
      }

      await delay(options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS);
    }

    currentState = {
      ...currentState,
      status: "stopped",
      updatedAt: new Date().toISOString(),
    };
    await upsertMeetingState(currentState);
    await logInfo("라이브 감시 종료", {
      scope: "monitor:live",
      meetingId: meeting.id,
      data: {
        finalLastSequence: currentState.lastSequence,
        stateTransition: "running->stopped",
      },
    });

    return processedItems;
  } catch (error) {
    await logError("라이브 감시 실패", {
      scope: "monitor:live",
      meetingId: meeting.id,
      data: {
        category: classifyMonitorError(error),
      },
      error,
    });
    throw error;
  } finally {
    await page.close();
    await context.close();
    await browser.close();
  }
}

async function isStopRequested(options: Pick<LiveMonitorOptions, "isStopped">): Promise<boolean> {
  return (await options.isStopped?.()) ?? false;
}

async function enableLiveSubtitlePanel(
  page: Page,
  meeting: Meeting,
  options: { forceRefresh?: boolean; waitForReady?: boolean } = {},
): Promise<void> {
  const forceRefresh = options.forceRefresh ?? false;
  const waitForReady = options.waitForReady ?? true;

  try {
    const toggle = page.locator(LIVE_SUBTITLE_TOGGLE_SELECTOR).first();
    const toggleCount = await toggle.count();

    if (toggleCount === 0) {
      await logWarn("AI 자막 버튼 없음", {
        scope: "monitor:live",
        meetingId: meeting.id,
        data: {
          selector: LIVE_SUBTITLE_TOGGLE_SELECTOR,
        },
      });
      return;
    }

    await toggle.waitFor({
      state: "visible",
      timeout: 10000,
    });

    const toggleState = await toggle.evaluate((element) => ({
      active: element.classList.contains("on"),
      display: window.getComputedStyle(element).display,
      title: element.getAttribute("title") ?? "",
    }));

    if (forceRefresh && toggleState.active && toggleState.display !== "none") {
      await toggle.click({ timeout: 5000, force: true });
      await delay(300);
      await toggle.click({ timeout: 5000, force: true });
      await logInfo("AI 자막 패널 재활성화", {
        scope: "monitor:live",
        meetingId: meeting.id,
        data: {
          selector: LIVE_SUBTITLE_TOGGLE_SELECTOR,
          previousTitle: toggleState.title,
        },
      });
    } else if (!toggleState.active && toggleState.display !== "none") {
      await toggle.click({ timeout: 5000, force: true });
      await logInfo("AI 자막 패널 활성화", {
        scope: "monitor:live",
        meetingId: meeting.id,
        data: {
          selector: LIVE_SUBTITLE_TOGGLE_SELECTOR,
          previousTitle: toggleState.title,
        },
      });
    }

    if (!waitForReady) {
      return;
    }

    await page.locator(LIVE_SUBTITLE_READY_SELECTOR).first().waitFor({
      state: "attached",
      timeout: LIVE_SUBTITLE_READY_TIMEOUT_MS,
    });
  } catch (error) {
    await logWarn("AI 자막 패널 활성화 대기 실패", {
      scope: "monitor:live",
      meetingId: meeting.id,
      data: {
        selector: LIVE_SUBTITLE_TOGGLE_SELECTOR,
        readySelector: LIVE_SUBTITLE_READY_SELECTOR,
      },
      error,
    });
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function createFullscreenPage(browser: Awaited<ReturnType<typeof chromium.launch>>): Promise<{
  context: BrowserContext;
  page: Page;
}> {
  const context = await browser.newContext({
    viewport: null,
  });
  const page = await context.newPage();

  if (browser.isConnected()) {
    await page.evaluate(() => {
      try {
        window.moveTo(0, 0);
        window.resizeTo(screen.availWidth, screen.availHeight);
      } catch {
        // ignore browser/window restrictions
      }
    });
  }

  return { context, page };
}

async function extractSubtitleTextsOnce(
  page: Page,
  selector: string,
): Promise<SubtitleExtractionResult> {
  return extractSubtitleTextsOnceForSelector(page, selector, "test");
}

async function extractLiveSubtitleTextsOnce(
  page: Page,
  selector: string,
): Promise<SubtitleExtractionResult> {
  let fallbackResult: SubtitleExtractionResult | null = null;

  for (const candidateSelector of getLiveSubtitleSelectorCandidates(selector)) {
    const result = await extractSubtitleTextsOnceForSelector(page, candidateSelector, "live");

    if (result.texts.length > 0) {
      return result;
    }

    if (
      !fallbackResult ||
      result.frameSnapshots.some((snapshot) => snapshot.elementCount > 0)
    ) {
      fallbackResult = result;
    }
  }

  return fallbackResult ?? createEmptyExtractionResult();
}

async function extractSubtitleTextsOnceForSelector(
  page: Page,
  selector: string,
  mode: ExtractionMode,
): Promise<SubtitleExtractionResult> {
  const frames = page.frames();
  const frameSnapshots: FrameExtractionSnapshot[] = [];
  let bestMatch: FrameExtractionSnapshot | null = null;
  let bestTexts: string[] = [];
  let bestLiveLines: LiveSubtitleLine[] = [];

  for (const [index, frame] of frames.entries()) {
    const snapshot = await inspectFrameForSubtitles(frame, index, selector, mode);
    frameSnapshots.push(snapshot);

    if (snapshot.extractedCount > bestTexts.length) {
      bestMatch = snapshot;
      const lines = await extractFrameSubtitleLines(frame, selector, mode);
      bestLiveLines = lines;
      bestTexts = lines.map((line) => line.text);
    }
  }

  return {
    texts: bestTexts,
    liveLines: bestLiveLines,
    matchedFrameUrl: bestMatch?.frameUrl ?? null,
    matchedFrameName: bestMatch?.frameName ?? null,
    matchedFrameIndex: bestMatch?.frameIndex ?? null,
    matchedElementCount: bestMatch?.elementCount ?? 0,
    retryCount: 0,
    frameSnapshots,
    failureCategory: bestTexts.length > 0 ? null : deriveFailureCategory(frameSnapshots),
  };
}

async function inspectFrameForSubtitles(
  frame: Frame,
  frameIndex: number,
  selector: string,
  mode: ExtractionMode,
): Promise<FrameExtractionSnapshot> {
  try {
    const elementCount = await frame.locator(selector).count();
    const lines = elementCount > 0 ? await extractFrameSubtitleLines(frame, selector, mode) : [];

    return {
      frameIndex,
      frameUrl: frame.url(),
      frameName: frame.name(),
      elementCount,
      extractedCount: lines.length,
      sample: lines.map((line) => line.text).slice(0, 5),
      detached: false,
      errorMessage: null,
    };
  } catch (error) {
    if (!isFrameDetachedError(error)) {
      throw error;
    }

    return {
      frameIndex,
      frameUrl: safeGetFrameUrl(frame),
      frameName: safeGetFrameName(frame),
      elementCount: 0,
      extractedCount: 0,
      sample: [],
      detached: true,
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }
}

async function extractFrameSubtitleLines(
  frame: Frame,
  selector: string,
  mode: ExtractionMode,
): Promise<LiveSubtitleLine[]> {
  const extractedLines = await frame.locator(selector).evaluateAll((elements, extractionMode) => {
    const results: LiveSubtitleLine[] = [];

    const pushText = (
      text: string | null | undefined,
      key: string | null = null,
      isActive: boolean | null = null,
      color: string | null = null,
    ): void => {
      results.push({
        key,
        text: text ?? "",
        isActive,
        color,
      });
    };

    const getInlineColor = (element: Element | null): string | null => {
      if (!element) {
        return null;
      }

      const htmlElement = element as HTMLElement;
      const color = htmlElement.style?.color ?? "";
      return color.trim().length > 0 ? color : null;
    };

    const getStxtKey = (element: Element): string | null => {
      const candidates = [element.id, ...Array.from(element.classList)];

      for (const candidate of candidates) {
        const match = candidate.match(/^stxt(\d+)$/);
        if (match) {
          return match[1];
        }
      }

      return null;
    };

    const isActiveLiveRow = (element: Element): boolean => {
      const target = element.matches(".smi_word")
        ? element
        : element.querySelector(".smi_word") ?? element;
      const span = target.querySelector("span");
      const style = span?.getAttribute("style") ?? target.getAttribute("style") ?? "";

      return /background\s*:\s*#cfe5f7|color\s*:\s*#0c2b80/i.test(style);
    };

    for (const element of elements) {
      if (extractionMode === "live") {
        if (element.matches(".incont")) {
          const liveRows = element.querySelectorAll(".smi_word");
          if (liveRows.length > 0) {
            for (const liveRow of liveRows) {
              pushText(
                liveRow.textContent,
                getStxtKey(liveRow),
                isActiveLiveRow(liveRow),
                getInlineColor(liveRow),
              );
            }
            continue;
          }

          pushText(element.textContent, null, null, getInlineColor(element));
          continue;
        }

        if (element.matches(".smi_word")) {
          pushText(
            element.textContent,
            getStxtKey(element),
            isActiveLiveRow(element),
            getInlineColor(element),
          );
          continue;
        }

        if (element.matches(".subtitles-box")) {
          const subtitleLines = element.querySelectorAll(".ls_subtittable");
          if (subtitleLines.length > 0) {
            for (const subtitleLine of subtitleLines) {
              pushText(
                subtitleLine.textContent,
                subtitleLine.id || null,
                null,
                getInlineColor(subtitleLine),
              );
            }
            continue;
          }
        }
      }

      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      let currentNode = walker.nextNode();

      while (currentNode) {
        const value = currentNode.textContent ?? "";
        pushText(value, null, null, getInlineColor(element));
        currentNode = walker.nextNode();
      }
    }

    return results;
  }, mode);

  const normalizedLines = extractedLines
    .map((line) => ({
      key: line.key,
      text: normalizeSubtitleText(line.text),
      isActive: line.isActive,
      color: line.color,
    }))
    .filter((line) => line.text.length > 0);

  return normalizedLines.filter((line, index, array) => {
    return index === 0 || array[index - 1].text !== line.text;
  });
}

function getLiveSubtitleSelectorCandidates(selector: string): string[] {
  const providedSelectors = selector
    .split(",")
    .map((candidate) => candidate.trim())
    .filter((candidate) => candidate.length > 0);

  return Array.from(new Set([...providedSelectors, ...LIVE_SUBTITLE_SELECTORS]));
}

function getLiveUnseenLines(
  liveLines: LiveSubtitleLine[],
  subtitleTexts: string[],
  seenKeys: Set<string>,
  seenKeyQueue: string[],
  lastSavedText: string | null,
): LiveUnseenLine[] {
  const sourceLines = getStableLiveSourceLines(liveLines, subtitleTexts);
  const unseenLines: LiveUnseenLine[] = [];

  for (const line of sourceLines) {
    const normalizedText = normalizeSubtitleText(line.text);
    if (!normalizedText) {
      continue;
    }

    const cacheKey = line.key
      ? `stxt:${line.key}:${normalizedText}`
      : `text:${normalizedText}`;
    const stableClassKey = line.key ? `stxt:${line.key}` : null;
    const recentTextKey = `text:${normalizedText}`;

    if (
      seenKeys.has(cacheKey) ||
      (stableClassKey && seenKeys.has(stableClassKey)) ||
      (line.key && seenKeys.has(recentTextKey))
    ) {
      rememberLiveKey(cacheKey, seenKeys, seenKeyQueue);
      continue;
    }

    if (!line.key && normalizedText === lastSavedText) {
      rememberLiveKey(cacheKey, seenKeys, seenKeyQueue);
      continue;
    }

    rememberLiveKey(cacheKey, seenKeys, seenKeyQueue);
    if (stableClassKey) {
      rememberLiveKey(stableClassKey, seenKeys, seenKeyQueue);
    }
    unseenLines.push({
      cacheKey,
      text: normalizedText,
      color: line.color,
    });
  }

  return unseenLines;
}

function getStableLiveSourceLines(
  liveLines: LiveSubtitleLine[],
  subtitleTexts: string[],
): LiveSubtitleLine[] {
  const sourceLines = liveLines.length > 0
    ? liveLines
    : subtitleTexts.map((text) => ({
        key: null,
        text,
        isActive: null,
        color: null,
      }));

  const completedLines = sourceLines.filter((line) => line.isActive === false);
  if (completedLines.length > 0) {
    return completedLines;
  }

  // Fallback for selectors that do not expose active-row styling.
  if (sourceLines.length <= 1) {
    return [];
  }

  return sourceLines.slice(0, -1);
}

function rememberLiveKey(
  cacheKey: string,
  seenKeys: Set<string>,
  seenKeyQueue: string[],
): void {
  if (seenKeys.has(cacheKey)) {
    return;
  }

  seenKeys.add(cacheKey);
  seenKeyQueue.push(cacheKey);

  while (seenKeyQueue.length > LIVE_SEEN_CACHE_LIMIT) {
    const expiredKey = seenKeyQueue.shift();
    if (expiredKey) {
      seenKeys.delete(expiredKey);
    }
  }
}

function createEmptyExtractionResult(): SubtitleExtractionResult {
  return {
    texts: [],
    liveLines: [],
    matchedFrameUrl: null,
    matchedFrameName: null,
    matchedFrameIndex: null,
    matchedElementCount: 0,
    retryCount: 0,
    frameSnapshots: [],
    failureCategory: null,
  };
}

function isFrameDetachedError(error: unknown): boolean {
  if (!(error instanceof Error)) {
    return false;
  }

  return error.message.toLowerCase().includes("frame was detached");
}

function safeGetFrameUrl(frame: Frame): string {
  try {
    return frame.url();
  } catch {
    return "";
  }
}

function safeGetFrameName(frame: Frame): string {
  try {
    return frame.name();
  } catch {
    return "";
  }
}

function deriveFailureCategory(frameSnapshots: FrameExtractionSnapshot[]): string {
  if (frameSnapshots.some((snapshot) => snapshot.detached)) {
    return "frame-detached";
  }

  if (frameSnapshots.length === 0) {
    return "no-frames";
  }

  if (frameSnapshots.every((snapshot) => snapshot.elementCount === 0)) {
    return "selector-no-match";
  }

  return "all-frames-empty";
}

function classifyMonitorError(error: unknown): string {
  if (!(error instanceof Error)) {
    return "unknown";
  }

  const message = error.message.toLowerCase();

  if (message.includes("frame was detached")) {
    return "frame-detached";
  }

  if (message.includes("timeout")) {
    return "timeout";
  }

  if (message.includes("navigation")) {
    return "navigation";
  }

  return "unknown";
}
