"""
Usage:
  python python/main.py enroll --image <path>
  python python/main.py recognize --image <path>

Install:
  pip install -r python/requirements.txt

This CLI always writes a JSON object to stdout.
On failure it also writes a human-readable message to stderr and exits with code 1.

Engine notes:
  - Uses OpenCV DNN face detector + OpenCV SFace recognizer.
  - ONNX model files are downloaded automatically on first run.
"""

from __future__ import annotations

import argparse
import json
import os
import ssl
import sys
import urllib.request
from typing import Any

import cv2


_FACE_DETECTOR = None
_FACE_RECOGNIZER = None


def _emit(payload: dict[str, Any], exit_code: int = 0, error_message: str | None = None) -> None:
    sys.stdout.write(json.dumps(payload, ensure_ascii=False))
    sys.stdout.flush()

    if error_message:
        sys.stderr.write(error_message)
        sys.stderr.flush()

    raise SystemExit(exit_code)


def _models_dir() -> str:
    return os.environ.get("FACE_MODELS_DIR", os.path.join(os.path.dirname(__file__), "models"))


def _detector_model_path() -> str:
    return os.environ.get(
        "FACE_DETECTOR_MODEL_PATH",
        os.path.join(_models_dir(), "face_detection_yunet_2023mar.onnx"),
    )


def _recognizer_model_path() -> str:
    return os.environ.get(
        "FACE_RECOGNIZER_MODEL_PATH",
        os.path.join(_models_dir(), "face_recognition_sface_2021dec.onnx"),
    )


def _download_file(url: str, target_path: str) -> None:
    os.makedirs(os.path.dirname(target_path), exist_ok=True)
    context = ssl.create_default_context()

    try:
        with urllib.request.urlopen(url, context=context) as response:
            data = response.read()
        with open(target_path, "wb") as file_obj:
            file_obj.write(data)
    except Exception as error:  # noqa: BLE001
        _emit(
            {
                "ok": False,
                "error": f"모델 파일 다운로드에 실패했습니다: {target_path} ({error})",
            },
            exit_code=1,
            error_message=str(error),
        )


def _ensure_models() -> tuple[str, str]:
    detector_path = _detector_model_path()
    recognizer_path = _recognizer_model_path()

    detector_url = (
        "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/"
        "face_detection_yunet_2023mar.onnx"
    )
    recognizer_url = (
        "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/"
        "face_recognition_sface_2021dec.onnx"
    )

    if not os.path.isfile(detector_path):
        _download_file(detector_url, detector_path)

    if not os.path.isfile(recognizer_path):
        _download_file(recognizer_url, recognizer_path)

    return detector_path, recognizer_path


def _get_engines() -> tuple[Any, Any]:
    global _FACE_DETECTOR, _FACE_RECOGNIZER

    if _FACE_DETECTOR is None or _FACE_RECOGNIZER is None:
        detector_model, recognizer_model = _ensure_models()
        _FACE_DETECTOR = cv2.FaceDetectorYN.create(
            detector_model,
            "",
            (320, 320),
            0.9,
            0.3,
            5000,
        )
        _FACE_RECOGNIZER = cv2.FaceRecognizerSF.create(recognizer_model, "")

    return _FACE_DETECTOR, _FACE_RECOGNIZER


def _ensure_image_exists(image_path: str) -> None:
    if not os.path.isfile(image_path):
        _emit(
            {
                "ok": False,
                "error": f"이미지 파일을 찾을 수 없습니다: {image_path}",
            },
            exit_code=1,
            error_message=f"Image not found: {image_path}",
        )


def _detect_faces(image_path: str) -> list[dict[str, Any]]:
    image = cv2.imread(image_path)
    if image is None:
        _emit(
            {
                "ok": False,
                "error": f"이미지 파일을 읽을 수 없습니다: {image_path}",
            },
            exit_code=1,
            error_message=f"Failed to read image: {image_path}",
        )

    detector, recognizer = _get_engines()
    height, width = image.shape[:2]
    detector.setInputSize((width, height))
    _, detected = detector.detect(image)

    if detected is None:
        return []

    faces: list[dict[str, Any]] = []
    for face in detected:
        x, y, w, h = [float(value) for value in face[:4]]
        aligned = recognizer.alignCrop(image, face)
        embedding = recognizer.feature(aligned)

        x1 = int(round(x))
        y1 = int(round(y))
        x2 = int(round(x + w))
        y2 = int(round(y + h))
        faces.append(
            {
                "bbox": [x1, y1, x2, y2],
                "embedding": [float(value) for value in embedding.flatten().tolist()],
            }
        )

    return faces


def handle_enroll(image_path: str) -> None:
    _ensure_image_exists(image_path)
    faces = _detect_faces(image_path)

    if len(faces) == 0:
        _emit(
            {
                "ok": False,
                "faceCount": 0,
                "error": "등록용 이미지에서 얼굴을 찾지 못했습니다.",
            },
            exit_code=1,
            error_message="No face found for enrollment.",
        )

    if len(faces) > 1:
        _emit(
            {
                "ok": False,
                "faceCount": len(faces),
                "error": "등록용 이미지에는 얼굴이 1개만 있어야 합니다.",
            },
            exit_code=1,
            error_message="Multiple faces found for enrollment.",
        )

    _emit(
        {
            "ok": True,
            "faceCount": 1,
            "face": faces[0],
        }
    )


def handle_recognize(image_path: str) -> None:
    _ensure_image_exists(image_path)
    faces = _detect_faces(image_path)

    _emit(
        {
            "ok": True,
            "faceCount": len(faces),
            "faces": faces,
        }
    )


def main() -> None:
    parser = argparse.ArgumentParser(description="Face analysis CLI")
    subparsers = parser.add_subparsers(dest="command", required=True)

    enroll_parser = subparsers.add_parser(
        "enroll",
        help="Analyze one face for enrollment",
    )
    enroll_parser.add_argument("--image", required=True, help="Absolute or relative image path")

    recognize_parser = subparsers.add_parser(
        "recognize",
        help="Analyze faces for recognition",
    )
    recognize_parser.add_argument("--image", required=True, help="Absolute or relative image path")

    args = parser.parse_args()

    try:
        if args.command == "enroll":
            handle_enroll(args.image)
            return

        if args.command == "recognize":
            handle_recognize(args.image)
            return

        _emit(
            {
                "ok": False,
                "error": f"지원하지 않는 명령입니다: {args.command}",
            },
            exit_code=1,
            error_message=f"Unsupported command: {args.command}",
        )
    except SystemExit:
        raise
    except Exception as error:  # noqa: BLE001
        _emit(
            {
                "ok": False,
                "error": f"얼굴 분석 중 예외가 발생했습니다: {error}",
            },
            exit_code=1,
            error_message=str(error),
        )


if __name__ == "__main__":
    main()
