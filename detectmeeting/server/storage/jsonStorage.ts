import { randomUUID } from "node:crypto";
import type { KeywordRule, Meeting, MonitorMode, MonitorStatus, ReportRecord } from "../types";
import { dataFilePaths } from "../utils/filePaths";
import { nowIsoString } from "../utils/time";
import { readJsonFile, writeJsonFile } from "./jsonStore";

const DEFAULT_TEST_SUBTITLE_SELECTOR = ".subtitles-box";
const DEFAULT_LIVE_SUBTITLE_SELECTOR = ".incont";

export class StorageValidationError extends Error {
  public readonly status: number;
  public readonly code: string;

  constructor(
    message: string,
    status: number,
    code: string,
  ) {
    super(message);
    this.name = "StorageValidationError";
    this.status = status;
    this.code = code;
  }
}

export interface CreateMeetingInput {
  title: string;
  url: string;
  subtitleSelector?: string;
  mode?: MonitorMode;
  status?: MonitorStatus;
  personMonitoringEnabled?: boolean;
  headless?: boolean;
}

export interface UpdateMeetingInput {
  id: string;
  title?: string;
  url?: string;
  subtitleSelector?: string;
  mode?: MonitorMode;
  status?: MonitorStatus;
  personMonitoringEnabled?: boolean;
  headless?: boolean;
}

export interface CreateKeywordInput {
  text: string;
  enabled?: boolean;
  allowDuplicatePerMeeting?: boolean;
}

export interface UpdateKeywordInput {
  id: string;
  text?: string;
  enabled?: boolean;
  allowDuplicatePerMeeting?: boolean;
}

export async function listMeetings(): Promise<Meeting[]> {
  const meetings = await readJsonFile<Meeting[]>(dataFilePaths.meetings, []);
  return meetings
    .map((meeting) => normalizeMeetingRecord(meeting))
    .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
}

export async function createMeeting(input: CreateMeetingInput): Promise<Meeting> {
  const payload = requireObject(input);
  const title = requireNonEmptyString(payload.title, "title");
  const url = requireNonEmptyString(payload.url, "url");
  const mode = validateMode(payload.mode ?? "test");
  const subtitleSelector = normalizeSubtitleSelector(
    payload.subtitleSelector,
    mode === "live" ? DEFAULT_LIVE_SUBTITLE_SELECTOR : DEFAULT_TEST_SUBTITLE_SELECTOR,
  );
  const status = validateStatus(payload.status ?? "idle");
  const personMonitoringEnabled = requireBoolean(
    payload.personMonitoringEnabled ?? false,
    "personMonitoringEnabled",
  );
  const emailNotificationEnabled = requireBoolean(
    payload.emailNotificationEnabled ?? false,
    "emailNotificationEnabled",
  );
  const headless = requireBoolean(payload.headless ?? true, "headless");
  const meetings = await listMeetings();

  if (meetings.some((meeting) => meeting.url === url)) {
    throw new StorageValidationError("Meeting URL already exists.", 409, "MEETING_URL_DUPLICATE");
  }

  const timestamp = nowIsoString();
  const meeting: Meeting = {
    id: randomUUID(),
    title,
    url,
    subtitleSelector,
    mode,
    status,
    personMonitoringEnabled,
    emailNotificationEnabled,
    headless,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  await writeJsonFile(dataFilePaths.meetings, [...meetings, meeting]);

  return meeting;
}

export async function updateMeeting(input: UpdateMeetingInput): Promise<Meeting> {
  const payload = requireObject(input);
  const meetingId = requireNonEmptyString(payload.id, "id");
  const meetings = await listMeetings();
  const index = meetings.findIndex((meeting) => meeting.id === meetingId);

  if (index < 0) {
    throw new StorageValidationError("Meeting not found.", 404, "MEETING_NOT_FOUND");
  }

  const current = meetings[index];
  const nextUrl =
    payload.url === undefined ? current.url : requireNonEmptyString(payload.url, "url");

  if (meetings.some((meeting) => meeting.id !== meetingId && meeting.url === nextUrl)) {
    throw new StorageValidationError("Meeting URL already exists.", 409, "MEETING_URL_DUPLICATE");
  }

  const updated: Meeting = {
    ...current,
    title:
      payload.title === undefined ? current.title : requireNonEmptyString(payload.title, "title"),
    url: nextUrl,
    subtitleSelector:
      payload.subtitleSelector === undefined
        ? current.subtitleSelector
        : normalizeSubtitleSelector(payload.subtitleSelector, current.subtitleSelector),
    mode: payload.mode === undefined ? current.mode : validateMode(payload.mode),
    status: payload.status === undefined ? current.status : validateStatus(payload.status),
    personMonitoringEnabled:
      payload.personMonitoringEnabled === undefined
        ? current.personMonitoringEnabled ?? false
        : requireBoolean(payload.personMonitoringEnabled, "personMonitoringEnabled"),
    emailNotificationEnabled:
      payload.emailNotificationEnabled === undefined
        ? current.emailNotificationEnabled ?? false
        : requireBoolean(payload.emailNotificationEnabled, "emailNotificationEnabled"),
    headless:
      payload.headless === undefined
        ? current.headless ?? true
        : requireBoolean(payload.headless, "headless"),
    updatedAt: nowIsoString(),
  };

  const nextMeetings = [...meetings];
  nextMeetings[index] = updated;
  await writeJsonFile(dataFilePaths.meetings, nextMeetings);

  return updated;
}

export async function deleteMeeting(id: string): Promise<void> {
  const meetingId = requireNonEmptyString(id, "id");
  const meetings = await listMeetings();
  const nextMeetings = meetings.filter((meeting) => meeting.id !== meetingId);

  if (nextMeetings.length === meetings.length) {
    throw new StorageValidationError("Meeting not found.", 404, "MEETING_NOT_FOUND");
  }

  await writeJsonFile(dataFilePaths.meetings, nextMeetings);
}

export async function listKeywords(): Promise<KeywordRule[]> {
  return (await readJsonFile<KeywordRule[]>(dataFilePaths.keywords, [])).sort((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );
}

export async function createKeyword(input: CreateKeywordInput): Promise<KeywordRule> {
  const payload = requireObject(input);
  const text = requireNonEmptyString(payload.text, "text");
  const timestamp = nowIsoString();
  const keyword: KeywordRule = {
    id: randomUUID(),
    text,
    enabled: payload.enabled === undefined ? true : requireBoolean(payload.enabled, "enabled"),
    allowDuplicatePerMeeting:
      payload.allowDuplicatePerMeeting === undefined
        ? false
        : requireBoolean(payload.allowDuplicatePerMeeting, "allowDuplicatePerMeeting"),
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  const keywords = await listKeywords();
  await writeJsonFile(dataFilePaths.keywords, [...keywords, keyword]);

  return keyword;
}

export async function updateKeyword(input: UpdateKeywordInput): Promise<KeywordRule> {
  const payload = requireObject(input);
  const keywordId = requireNonEmptyString(payload.id, "id");
  const keywords = await listKeywords();
  const index = keywords.findIndex((keyword) => keyword.id === keywordId);

  if (index < 0) {
    throw new StorageValidationError("Keyword not found.", 404, "KEYWORD_NOT_FOUND");
  }

  const current = keywords[index];
  const updated: KeywordRule = {
    ...current,
    text: payload.text === undefined ? current.text : requireNonEmptyString(payload.text, "text"),
    enabled:
      payload.enabled === undefined ? current.enabled : requireBoolean(payload.enabled, "enabled"),
    allowDuplicatePerMeeting:
      payload.allowDuplicatePerMeeting === undefined
        ? current.allowDuplicatePerMeeting
        : requireBoolean(payload.allowDuplicatePerMeeting, "allowDuplicatePerMeeting"),
    updatedAt: nowIsoString(),
  };

  const nextKeywords = [...keywords];
  nextKeywords[index] = updated;
  await writeJsonFile(dataFilePaths.keywords, nextKeywords);

  return updated;
}

export async function deleteKeyword(id: string): Promise<void> {
  const keywordId = requireNonEmptyString(id, "id");
  const keywords = await listKeywords();
  const nextKeywords = keywords.filter((keyword) => keyword.id !== keywordId);

  if (nextKeywords.length === keywords.length) {
    throw new StorageValidationError("Keyword not found.", 404, "KEYWORD_NOT_FOUND");
  }

  await writeJsonFile(dataFilePaths.keywords, nextKeywords);
}

export async function listReports(): Promise<ReportRecord[]> {
  return (await readJsonFile<ReportRecord[]>(dataFilePaths.reports, [])).sort((left, right) =>
    getReportSortTimestamp(right).localeCompare(getReportSortTimestamp(left)),
  );
}

function getReportSortTimestamp(report: ReportRecord): string {
  return report.detectedAt ?? report.createdAt;
}

function requireNonEmptyString(value: unknown, fieldName: string): string {
  if (typeof value !== "string") {
    throw new StorageValidationError(`${fieldName} must be a string.`, 400, "INVALID_INPUT");
  }

  const trimmed = value.trim();

  if (!trimmed) {
    throw new StorageValidationError(`${fieldName} must not be empty.`, 400, "INVALID_INPUT");
  }

  return trimmed;
}

function requireObject(value: unknown): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new StorageValidationError("Request body must be a JSON object.", 400, "INVALID_INPUT");
  }

  return value as Record<string, unknown>;
}

function normalizeSubtitleSelector(
  value: unknown,
  defaultSelector: string = DEFAULT_TEST_SUBTITLE_SELECTOR,
): string {
  if (value === undefined || value === null) {
    return defaultSelector;
  }

  return requireNonEmptyString(value, "subtitleSelector");
}

function requireBoolean(value: unknown, fieldName: string): boolean {
  if (typeof value !== "boolean") {
    throw new StorageValidationError(`${fieldName} must be a boolean.`, 400, "INVALID_INPUT");
  }

  return value;
}

function validateMode(value: unknown): MonitorMode {
  if (value === "test" || value === "live") {
    return value;
  }

  throw new StorageValidationError("mode must be either 'test' or 'live'.", 400, "INVALID_INPUT");
}

function validateStatus(value: unknown): MonitorStatus {
  if (
    value === "idle" ||
    value === "running" ||
    value === "waiting" ||
    value === "stopped" ||
    value === "completed" ||
    value === "error"
  ) {
    return value;
  }

  throw new StorageValidationError(
    "status must be one of: idle, running, waiting, stopped, completed, error.",
    400,
    "INVALID_INPUT",
  );
}

function normalizeMeetingRecord(meeting: Meeting): Meeting {
  return {
    ...meeting,
    personMonitoringEnabled: meeting.personMonitoringEnabled ?? false,
    headless: meeting.headless ?? true,
  };
}
