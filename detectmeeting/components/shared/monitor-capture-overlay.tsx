"use client";

import { useState } from "react";
import type { RecognizedFace } from "@/lib/types/face";

interface MonitorCaptureOverlayProps {
  imageUrl: string | null;
  imageAlt: string;
  faces: RecognizedFace[];
  emptyMessage?: string;
}

function decisionClass(decision: RecognizedFace["decision"]): string {
  switch (decision) {
    case "match":
      return "monitor-face-box--match";
    case "uncertain":
      return "monitor-face-box--uncertain";
    case "unknown":
      return "monitor-face-box--unknown";
    default:
      return "";
  }
}

function indexClass(decision: RecognizedFace["decision"]): string {
  switch (decision) {
    case "match":
      return "monitor-face-box__index--match";
    case "uncertain":
      return "monitor-face-box__index--uncertain";
    case "unknown":
      return "monitor-face-box__index--unknown";
    default:
      return "";
  }
}

export function MonitorCaptureOverlay({
  imageUrl,
  imageAlt,
  faces,
  emptyMessage = "선택된 이미지가 없습니다.",
}: MonitorCaptureOverlayProps) {
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });

  function toPercent(value: number, axis: "x" | "y" | "width" | "height"): number {
    if (value <= 1) {
      return Math.max(0, Math.min(100, value * 100));
    }

    const base = axis === "x" || axis === "width" ? imageSize.width : imageSize.height;
    return base > 0 ? Math.max(0, Math.min(100, (value / base) * 100)) : 0;
  }

  if (!imageUrl) {
    return (
      <div className="status">
        <p className="helper-text">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="monitor-capture-stage">
      <div className="monitor-capture-stage__frame">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={imageAlt}
          className="monitor-capture-stage__image"
          onLoad={(event) =>
            setImageSize({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          }
        />
        <div className="monitor-capture-stage__overlay" aria-hidden="true">
          {faces.map((face, index) => (
            <div
              key={face.faceId}
              className={`monitor-face-box ${decisionClass(face.decision)}`}
              style={{
                left: `${toPercent(face.faceBox.x, "x")}%`,
                top: `${toPercent(face.faceBox.y, "y")}%`,
                width: `${toPercent(face.faceBox.width, "width")}%`,
                height: `${toPercent(face.faceBox.height, "height")}%`,
              }}
            >
              <span className={`monitor-face-box__index ${indexClass(face.decision)}`}>{index + 1}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
