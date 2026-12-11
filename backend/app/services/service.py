import time
from pathlib import Path
from typing import Any

from app.core.core import settings
from PIL import Image

_yolo_model: Any = None
_loaded_model_path: str | None = None


def _get_weights_dir() -> Path:
    """Return the configured directory containing YOLO .pt weight files."""
    configured = Path(settings.YOLO_WEIGHTS_DIR)
    if configured.exists():
        return configured
    return Path(settings.YOLO_MODEL_PATH).parent


def list_available_weights() -> list[dict[str, Any]]:
    """List available .pt weight files in the weights directory."""
    weights_dir = _get_weights_dir()
    if not weights_dir.exists():
        return []

    default_path = Path(settings.YOLO_MODEL_PATH).resolve()
    items: list[dict[str, Any]] = []
    for pt_file in sorted(weights_dir.glob("*.pt"), key=lambda p: p.name.lower()):
        items.append(
            {
                "name": pt_file.name,
                "size_mb": round(pt_file.stat().st_size / (1024 * 1024), 1),
                "is_default": pt_file.resolve() == default_path,
            }
        )
    return items


def resolve_weight_path(model_name: str | None) -> str | None:
    """Resolve a weight filename safely within the weights directory."""
    if not model_name:
        return None

    clean_name = model_name.strip()
    if Path(clean_name).name != clean_name or not clean_name.endswith(".pt"):
        raise ValueError("Invalid model weight filename. Expected a '.pt' filename.")

    candidate = _get_weights_dir() / clean_name
    if not candidate.exists():
        raise FileNotFoundError(f"Weight file '{clean_name}' not found in weights directory.")
    return str(candidate)


def get_yolo_model(model_path: str | None = None) -> Any:
    """Lazily load and cache the YOLO word detection model."""
    global _yolo_model, _loaded_model_path

    resolved_path = Path(model_path or settings.YOLO_MODEL_PATH)
    if not resolved_path.exists():
        raise FileNotFoundError(
            f"YOLO model weights not found at '{resolved_path}'. "
            "Set YOLO_MODEL_PATH or place last.pt in khmer_word_det_v2_words/weights/."
        )

    path_str = str(resolved_path)
    if _yolo_model is None or _loaded_model_path != path_str:
        from ultralytics import YOLO

        _yolo_model = YOLO(path_str)
        _loaded_model_path = path_str

    return _yolo_model


def _sort_boxes_reading_order(boxes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Sort bounding boxes roughly top-to-bottom, left-to-right and assign 1-based IDs."""
    sorted_boxes = sorted(
        boxes,
        key=lambda b: (round(b["bbox_y1"] / 15), b["bbox_x1"]),
    )
    for idx, box in enumerate(sorted_boxes, start=1):
        box["id"] = idx
    return sorted_boxes


def _prepare_page_images(
    file_path: Path,
    pages_dir: Path,
    file_stem: str,
) -> list[tuple[int, Path, int, int]]:
    """Convert an uploaded image or PDF into a list of (page_number, image_path, width, height)."""
    ext = file_path.suffix.lower()

    if ext in {".jpg", ".jpeg", ".png"}:
        with Image.open(file_path) as img:
            width, height = img.size
        return [(1, file_path, width, height)]

    if ext == ".pdf":
        import fitz

        pages_dir.mkdir(parents=True, exist_ok=True)
        rendered: list[tuple[int, Path, int, int]] = []
        with fitz.open(file_path) as doc:
            for page_index, page in enumerate(doc, start=1):
                pix = page.get_pixmap(dpi=200)
                out_path = pages_dir / f"{file_stem}_page_{page_index}.png"
                pix.save(str(out_path))
                rendered.append((page_index, out_path, pix.width, pix.height))
        return rendered

    raise ValueError(f"Unsupported file format: {ext}")


def detect_document_words(
    file_path: Path,
    uploads_root: Path,
    original_filename: str,
    conf: float | None = None,
    model_path: str | None = None,
) -> dict[str, Any]:
    """Run YOLO Khmer word detection across all pages of an image or PDF document."""
    start_time = time.perf_counter()
    conf_threshold = conf if conf is not None else settings.DETECTION_CONF_THRESHOLD

    model = get_yolo_model(model_path=model_path)
    pages_dir = uploads_root / "pages"
    page_images = _prepare_page_images(
        file_path=file_path,
        pages_dir=pages_dir,
        file_stem=file_path.stem,
    )

    pages_output: list[dict[str, Any]] = []
    total_detections = 0

    for page_number, page_img_path, width, height in page_images:
        results = model.predict(
            source=str(page_img_path),
            conf=conf_threshold,
            iou=settings.DETECTION_IOU_THRESHOLD,
            max_det=settings.DETECTION_MAX_DET,
            verbose=False,
        )

        raw_boxes: list[dict[str, Any]] = []
        if results and results[0].boxes is not None:
            names = results[0].names or {}
            for box in results[0].boxes:
                x1, y1, x2, y2 = box.xyxy[0].tolist()
                score = float(box.conf[0].item())
                cls_id = int(box.cls[0].item()) if box.cls is not None else 0
                label = str(names.get(cls_id, "word"))

                raw_boxes.append(
                    {
                        "id": 0,
                        "bbox_x1": round(x1, 2),
                        "bbox_y1": round(y1, 2),
                        "bbox_x2": round(x2, 2),
                        "bbox_y2": round(y2, 2),
                        "confidence_score": round(score, 4),
                        "label": label,
                    }
                )

        ordered_boxes = _sort_boxes_reading_order(raw_boxes)
        total_detections += len(ordered_boxes)

        rel_path = page_img_path.relative_to(uploads_root).as_posix()
        pages_output.append(
            {
                "page_number": page_number,
                "image_url": f"/uploads/{rel_path}",
                "width": width,
                "height": height,
                "words": ordered_boxes,
            }
        )

    duration_seconds = round(time.perf_counter() - start_time, 2)
    resolved_model = Path(model_path or settings.YOLO_MODEL_PATH)

    return {
        "document_id": None,
        "document_name": original_filename,
        "file_type": file_path.suffix.lstrip(".").upper(),
        "total_pages": len(pages_output),
        "total_detections": total_detections,
        "duration_seconds": duration_seconds,
        "model_name": f"{resolved_model.parent.parent.name}/{resolved_model.name}",
        "pages": pages_output,
    }
