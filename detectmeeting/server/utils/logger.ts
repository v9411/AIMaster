import { appendFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { getErrorLogPath } from "./filePaths";
import { resolveMeetingLogPath } from "./meetingFileNames";

type LogLevel = "INFO" | "WARN" | "ERROR";

interface LogContext {
  scope: string;
  meetingId?: string;
  monitorRunId?: string;
  data?: Record<string, unknown>;
  error?: unknown;
}

export async function logInfo(message: string, context: LogContext): Promise<void> {
  await writeLog("INFO", message, context);
}

export async function logWarn(message: string, context: LogContext): Promise<void> {
  await writeLog("WARN", message, context);
}

export async function logError(message: string, context: LogContext): Promise<void> {
  await writeLog("ERROR", message, context);
}

async function writeLog(level: LogLevel, message: string, context: LogContext): Promise<void> {
  const line = formatLogLine(level, message, context);
  const targetPath = context.meetingId
    ? await resolveMeetingLogPath(context.meetingId)
    : getErrorLogPath();

  if (level === "ERROR") {
    console.error(line.trim());
  } else if (level === "WARN") {
    console.warn(line.trim());
  } else {
    console.info(line.trim());
  }

  await appendLine(targetPath, line);

  if (level === "ERROR" && context.meetingId) {
    await appendLine(getErrorLogPath(), line);
  }
}

function formatLogLine(level: LogLevel, message: string, context: LogContext): string {
  const timestamp = new Date().toISOString();
  const scopeLabel = formatScope(context.scope);
  const runLabel = context.monitorRunId ? `[run:${context.monitorRunId}]` : "";
  const meetingLabel = context.meetingId ? `[meeting:${context.meetingId}]` : "";
  const dataLabel = formatData(context.data);
  const errorLabel = formatError(context.error);

  return `${timestamp} [${level}]${scopeLabel}${runLabel}${meetingLabel} ${message}${dataLabel}${errorLabel}\n`;
}

async function appendLine(filePath: string, line: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await appendFile(filePath, line, "utf-8");
}

function normalizeError(error: unknown): Record<string, unknown> | null {
  if (!error) {
    return null;
  }

  if (error instanceof Error) {
    return {
      name: error.name,
      message: error.message,
      stack: error.stack ?? null,
    };
  }

  return {
    value: String(error),
  };
}

function formatScope(scope: string): string {
  const mapped = scope
    .split(":")
    .map((part) => part.toUpperCase())
    .join("][");

  return mapped ? ` [${mapped}]` : "";
}

function formatData(data: Record<string, unknown> | undefined): string {
  if (!data) {
    return "";
  }

  const entries = Object.entries(data)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${stringifyValue(value)}`);

  if (entries.length === 0) {
    return "";
  }

  return ` | ${entries.join(" | ")}`;
}

function formatError(error: unknown): string {
  const normalized = normalizeError(error);
  if (!normalized) {
    return "";
  }

  const message = normalized.message ?? normalized.value ?? "unknown error";
  const stack = normalized.stack ? ` | stack=${String(normalized.stack).replace(/\s+/g, " ")}` : "";
  return ` | error=${String(message)}${stack}`;
}

function stringifyValue(value: unknown): string {
  if (typeof value === "string") {
    return `"${value.replace(/\s+/g, " ").trim()}"`;
  }

  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map((item) => stringifyValue(item)).join(", ")}]`;
  }

  if (typeof value === "object" && value !== null) {
    return JSON.stringify(value);
  }

  return String(value);
}
