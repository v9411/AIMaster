"use client";

import { useState } from "react";
import type { RecognizedFace } from "@/lib/types/face";

interface FaceBoxViewerProps {
  imageUrl: string | null;
  imageAlt: string;
  faces: RecognizedFace[];
  emptyMessage?: string;
}

function decisionLabel(decision: RecognizedFace["decision"]) {
  switch (decision) {
    case "match":
      return "일치";
    case "uncertain":
      return "불확실";
    case "unknown":
      return "미등록 가능";
    default:
      return decision;
  }
}

export function FaceBoxViewer({
  imageUrl,
  imageAlt,
  faces,
  emptyMessage = "선택된 이미지가 없습니다.",
}: FaceBoxViewerProps) {
  const [imageSize, setImageSize] = useState({ width: 1, height: 1 });

  function toPercent(value: number, axis: "x" | "y" | "width" | "height") {
    if (value <= 1) {
      return value * 100;
    }

    const base = axis === "x" || axis === "width" ? imageSize.width : imageSize.height;
    return base > 0 ? (value / base) * 100 : 0;
  }

  if (!imageUrl) {
    return (
      <div className="status">
        <p className="helper-text">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <div className="face-box-viewer">
      <div className="face-box-viewer__stage">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={imageUrl}
          alt={imageAlt}
          className="face-box-viewer__image"
          onLoad={(event) =>
            setImageSize({
              width: event.currentTarget.naturalWidth,
              height: event.currentTarget.naturalHeight,
            })
          }
        />
        <div className="face-box-viewer__overlay" aria-hidden="true">
          {faces.map((face, index) => (
            <div
              key={face.faceId}
              className={`face-box face-box--${face.decision}`}
              style={{
                left: `${toPercent(face.faceBox.x, "x")}%`,
                top: `${toPercent(face.faceBox.y, "y")}%`,
                width: `${toPercent(face.faceBox.width, "width")}%`,
                height: `${toPercent(face.faceBox.height, "height")}%`,
              }}
            >
              <span className="face-box__label">
                얼굴 {index + 1} · {decisionLabel(face.decision)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
