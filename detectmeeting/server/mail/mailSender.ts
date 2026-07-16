import nodemailer from "nodemailer";
import type { MailPayload } from "../types";
import { logError, logInfo } from "../utils/logger";

export interface MailSendResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export async function sendMail(payload: MailPayload): Promise<MailSendResult> {
  const host = process.env.SMTP_HOST;
  const port = process.env.SMTP_PORT;
  const user = process.env.SMTP_USER;
  const pass = process.env.SMTP_PASS;
  const secure = process.env.SMTP_SECURE === "true";
  const from = payload.from ?? process.env.SMTP_FROM ?? user;

  if (!host || !port || !user || !pass || !from) {
    const error =
      "SMTP environment variables are missing. Required: SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM(optional when SMTP_USER is set).";
    await logError("SMTP 설정 누락", {
      scope: "mail",
      data: {
        category: "smtp-config-missing",
        hasHost: Boolean(host),
        hasPort: Boolean(port),
        hasUser: Boolean(user),
        hasPass: Boolean(pass),
        hasFrom: Boolean(from),
        recipientCount: payload.to.length,
      },
      error,
    });
    return {
      success: false,
      error,
    };
  }

  try {
    await logInfo("메일 전송 요청", {
      scope: "mail",
      data: {
        category: "mail-send-requested",
        recipientCount: payload.to.length,
        recipients: payload.to,
        subject: payload.subject,
        attachmentCount: payload.attachments?.length ?? 0,
      },
    });
    const transporter = nodemailer.createTransport({
      host,
      port: Number(port),
      secure,
      auth: {
        user,
        pass,
      },
    });

    const result = await transporter.sendMail({
      from,
      to: payload.to.join(", "),
      subject: payload.subject,
      text: payload.text,
      html: payload.html,
      attachments: payload.attachments,
    });

    return {
      success: true,
      messageId: result.messageId,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown mail send error";
    await logError("메일 전송 실패", {
      scope: "mail",
      data: {
        category: "mail-send-failed",
        recipientCount: payload.to.length,
        recipients: payload.to,
        subject: payload.subject,
      },
      error,
    });
    return {
      success: false,
      error: message,
    };
  }
}
