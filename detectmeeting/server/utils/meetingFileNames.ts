import path from "node:path";
import type { Meeting } from "../types";
import { getMeetings } from "../storage/meetingStore";
import {
  getLogsDirPath,
  getMeetingLogPath,
  getMeetingTranscriptRawPath,
  getMeetingTranscriptTextPath,
  getTranscriptsDirPath,
} from "./filePaths";

const MAX_TITLE_LENGTH = 80;

type MeetingFileInfo = Pick<Meeting, "id" | "title" | "createdAt">;

export function getReadableMeetingTranscriptTextPath(meeting: MeetingFileInfo): string {
  return path.join(getTranscriptsDirPath(), `${buildMeetingFileBaseName(meeting)}.txt`);
}

export function getReadableMeetingTranscriptRawPath(meeting: MeetingFileInfo): string {
  return path.join(getTranscriptsDirPath(), `${buildMeetingFileBaseName(meeting)}.raw.json`);
}

export function getReadableMeetingLogPath(meeting: MeetingFileInfo): string {
  return path.join(getLogsDirPath(), `${buildMeetingFileBaseName(meeting)}.log`);
}

export async function resolveMeetingTranscriptTextPath(meetingId: string): Promise<string> {
  const meeting = await findMeeting(meetingId);
  return meeting
    ? getReadableMeetingTranscriptTextPath(meeting)
    : getMeetingTranscriptTextPath(meetingId);
}

export async function resolveMeetingTranscriptRawPath(meetingId: string): Promise<string> {
  const meeting = await findMeeting(meetingId);
  return meeting
    ? getReadableMeetingTranscriptRawPath(meeting)
    : getMeetingTranscriptRawPath(meetingId);
}

export async function resolveMeetingLogPath(meetingId: string): Promise<string> {
  const meeting = await findMeeting(meetingId);
  return meeting ? getReadableMeetingLogPath(meeting) : getMeetingLogPath(meetingId);
}

export function getLegacyMeetingTranscriptTextPath(meetingId: string): string {
  return getMeetingTranscriptTextPath(meetingId);
}

export function getLegacyMeetingTranscriptRawPath(meetingId: string): string {
  return getMeetingTranscriptRawPath(meetingId);
}

export function getLegacyMeetingLogPath(meetingId: string): string {
  return getMeetingLogPath(meetingId);
}

function buildMeetingFileBaseName(meeting: MeetingFileInfo): string {
  const timestamp = formatTimestampForFileName(meeting.createdAt);
  const title = sanitizeFileNamePart(meeting.title) || "meeting";
  const shortId = meeting.id.slice(0, 8);

  return `${timestamp}_${title}_${shortId}`;
}

function sanitizeFileNamePart(value: string): string {
  return value
    .replace(/[<>:"/\\|?*\u0000-\u001F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_TITLE_LENGTH)
    .trim()
    .replace(/[. ]+$/g, "");
}

function formatTimestampForFileName(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "unknown-date";
  }

  const year = date.getFullYear();
  const month = pad2(date.getMonth() + 1);
  const day = pad2(date.getDate());
  const hour = pad2(date.getHours());
  const minute = pad2(date.getMinutes());
  const second = pad2(date.getSeconds());

  return `${year}${month}${day}_${hour}${minute}${second}`;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

async function findMeeting(meetingId: string): Promise<Meeting | null> {
  const meetings = await getMeetings();
  return meetings.find((meeting) => meeting.id === meetingId) ?? null;
}
