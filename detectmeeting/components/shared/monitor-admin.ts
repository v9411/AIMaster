export type MonitorMode = "test" | "live";
export type MonitorStatus = "idle" | "running" | "waiting" | "stopped" | "completed" | "error";

export interface MeetingItem {
  id: string;
  title: string;
  url: string;
  subtitleSelector: string;
  mode: MonitorMode;
  status: MonitorStatus;
  personMonitoringEnabled: boolean;
  emailNotificationEnabled: boolean;
  headless: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface KeywordItem {
  id: string;
  text: string;
  enabled: boolean;
  allowDuplicatePerMeeting: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ReportItem {
  id: string;
  meetingId: string;
  title: string;
  summary?: string;
  speaker?: string;
  matchedKeywords: string[];
  detectedKeyword?: string;
  detectedText?: string;
  detectedAt?: string;
  mailStatus?: "pending" | "sent" | "failed";
  mailError?: string | null;
  createdAt: string;
  transcriptCount?: number;
  transcriptFilePath?: string;
  bulletPoints?: string[];
}

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;

export interface MeetingFormState {
  title: string;
  url: string;
  subtitleSelector: string;
  mode: MonitorMode;
  personMonitoringEnabled: boolean;
  emailNotificationEnabled: boolean;
  headless: boolean;
}

export interface KeywordFormState {
  text: string;
  enabled: boolean;
  allowDuplicatePerMeeting: boolean;
}

export const initialMeetingForm: MeetingFormState = {
  title: "",
  url: "",
  subtitleSelector: ".subtitles-box",
  mode: "test",
  personMonitoringEnabled: false,
  emailNotificationEnabled: false,
  headless: true
};

export const initialKeywordForm: KeywordFormState = {
  text: "",
  enabled: true,
  allowDuplicatePerMeeting: false
};

export async function fetchJson<T>(input: RequestInfo | URL, init?: RequestInit): Promise<T> {
  const response = await fetch(input, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {})
    }
  });

  const payload = (await response.json().catch(() => null)) as
    | {
        success?: boolean;
        data?: T;
        error?: {
          message?: string;
        } | null;
      }
    | null;

  if (!response.ok) {
    const fallbackMessage =
      typeof payload === "object" &&
      payload !== null &&
      payload.error &&
      typeof payload.error.message === "string"
        ? payload.error.message
        : "요청 처리에 실패했습니다.";

    throw new Error(fallbackMessage);
  }

  if (!payload || payload.success !== true) {
    throw new Error("응답 형식이 올바르지 않습니다.");
  }

  if (!("data" in payload)) {
    throw new Error("응답 형식이 올바르지 않습니다.");
  }

  return payload.data as T;
}

export function getErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "알 수 없는 오류가 발생했습니다.";
}

export function getTimestamp(value: string): number {
  const timestamp = new Date(value).getTime();
  return Number.isNaN(timestamp) ? 0 : timestamp;
}

export function formatDateTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("ko-KR", {
    dateStyle: "short",
    timeStyle: "short"
  }).format(date);
}

export function getModeBadgeClass(mode: MonitorMode): string {
  return mode === "live" ? "badge red" : "badge blue";
}

export function getStatusBadgeClass(status: MonitorStatus): string {
  const map: Record<MonitorStatus, string> = {
    idle: "badge gray",
    running: "badge green",
    waiting: "badge orange",
    stopped: "badge orange",
    completed: "badge blue",
    error: "badge red"
  };

  return map[status];
}

export function getMailStatusBadgeClass(status: "pending" | "sent" | "failed"): string {
  const map = {
    pending: "badge orange",
    sent: "badge green",
    failed: "badge red"
  } as const;

  return map[status];
}
