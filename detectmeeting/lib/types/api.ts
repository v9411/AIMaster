import type {
  Person,
  PersonImage,
  RegisterPersonResult,
  RecognizeResult,
} from "@/lib/types/face";
import type { PersonAssemblyHistoryRecord } from "@/lib/types/assembly";
export type {
  AssemblyMemberHistoryItem,
  AssemblyMemberHistoryResponse,
  PersonAssemblyHistoryRecord,
} from "@/lib/types/assembly";

export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiErrorPayload {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

export interface CreatePersonResponse {
  person: Person;
}

export interface DeletePersonResponse {
  personId: string;
}

export interface MonitorLogEntry {
  id: string;
  triggeredAt: string;
  subtitleText: string;
  capturePath: string;
  reportId?: string;
  captureMode?: string;
  source?: "assembly" | "meeting";
  meetingId?: string;
  meetingTitle?: string;
  triggerKeywords?: string[];
  triggerReason?: string;
  captureError?: string | null;
  recognizeResult: RecognizeResult | null;
  recognizeError: string | null;
  captureAttempts?: MonitorCaptureAttempt[];
}

export interface MonitorCaptureAttempt {
  attemptIndex: number;
  capturePath: string;
  captureMode: string;
  similarity: number | null;
  captureError: string | null;
  recognizeResult: RecognizeResult | null;
  recognizeError: string | null;
  selected: boolean;
}

export type RegisterPersonResponse = RegisterPersonResult;
export type RecognizeResponse = RecognizeResult;
export interface MonitorLogsResponse {
  logs: MonitorLogEntry[];
}

export interface ClearMonitorLogsResponse {
  deletedLogCount: number;
  deletedCaptureCount: number;
}

export interface DeleteMonitorLogResponse {
  deletedLog: MonitorLogEntry;
  deletedCapture: boolean;
}

export interface PersonDirectoryEntry {
  person: Person;
  representativeImage: PersonImage | null;
  assemblyHistory: PersonAssemblyHistoryRecord | null;
}

export interface PersonDirectoryResponse {
  entries: PersonDirectoryEntry[];
}

export interface NaverImageSearchItem {
  title: string;
  link: string;
  thumbnail: string;
  sizeheight?: string;
  sizewidth?: string;
}

export interface NaverImageSearchResponse {
  total: number;
  start: number;
  display: number;
  items: NaverImageSearchItem[];
}
