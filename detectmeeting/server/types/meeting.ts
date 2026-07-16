export type MonitorMode = "test" | "live";

export type MonitorStatus =
  | "idle"
  | "running"
  | "waiting"
  | "stopped"
  | "completed"
  | "error";

export interface Meeting {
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
