import type { MonitorMode, MonitorStatus } from "./meeting";

export interface TranscriptItem {
  id: string;
  meetingId: string;
  text: string;
  sequence: number;
  capturedAt: string;
  subtitleColor?: string | null;
}

export interface MeetingState {
  meetingId: string;
  status: MonitorStatus;
  mode: MonitorMode;
  currentMonitorRunId?: string | null;
  lastSequence: number;
  lastCapturedAt: string | null;
  matchedKeywordIds: string[];
  notifiedKeywordRuleIds: string[];
  updatedAt: string;
}
