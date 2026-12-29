import re
import sys
import time
import unicodedata
from collections.abc import Callable
from pathlib import Path
from typing import Any

from app.core.core import BASE_DIR, settings
from PIL import Image

if str(BASE_DIR) not in sys.path:
    sys.path.append(str(BASE_DIR))


_yolo_model: Any = None
_loaded_model_path: str | None = None
_crnn_bundle: tuple[Any, list[str], str] | None = None

CRNN_HEIGHT = 48
CRNN_WMAX = 768
CRNN_MARGIN = 4 / 1754  # share of the longer page side: 4 px on an A4 page at 150 DPI


class JobCancelledError(Exception):
    """Raised when an active processing job is cancelled by the user."""

TRAINED_MODEL_CATALOG: list[tuple[str, str]] = [
    ("khmer_word_det", "YOLOv8l • 640px input • max 300 detections"),
    ("khmer_word_det_v2_words", "YOLOv8l v2 (words) • 640px input • max 300 detections"),
    ("khmer_word_det_yolo11", "YOLO11 • 1024px input • max 300 detections"),
    ("khmer_word_det_yolo26", "YOLO26l • 1024px input • max 1000 detections"),
    ("khmer_word_det_yolo26_words", "YOLO26l (one word per box) • 1024px input • max 1000 detections"),
]

MODEL_INFERENCE_CONFIG: dict[str, tuple[int, int]] = {
    "khmer_word_det": (640, 300),
    "khmer_word_det_v2_words": (640, 300),
    "khmer_word_det_yolo11": (1024, 300),
    "khmer_word_det_yolo26": (1024, 1000),
    "khmer_word_det_yolo26_words": (1024, 1000),
}


def normalize_khmer_text(text: str) -> str:
    """Normalize Khmer Unicode text for consistent indexing and search."""
    cleaned = re.sub(r"[\u200b\u200c\u200d\ufeff]", "", text.strip())
    return unicodedata.normalize("NFC", cleaned)


def _get_repo_root() -> Path:
    """Return the repository root containing trained model directories."""
    return Path(__file__).resolve().parents[3]


def _get_weights_dir() -> Path:
    """Return the configured directory containing YOLO .pt weight files."""
    configured = Path(settings.YOLO_WEIGHTS_DIR)
    if configured.exists():
        return configured
    return Path(settings.YOLO_MODEL_PATH).parent


def _get_model_weights_dir(model_id: str) -> Path:
    """Find a model's weights in either the repository root or models directory."""
    repo_root = _get_repo_root()
    model_dirs = (
        repo_root / model_id,
        repo_root / "models" / model_id,
        repo_root / "models" / model_id / model_id,
    )
    for model_dir in model_dirs:
        weights_dir = model_dir / "weights"
        if any((weights_dir / name).is_file() for name in ("best.pt", "last.pt")):
            return weights_dir
    return repo_root / "models" / model_id / "weights"


def _get_model_inference_config(model_path: Path) -> tuple[int, int]:
    """Return the evaluation image size and detection limit for a known model."""
    for model_id, config in MODEL_INFERENCE_CONFIG.items():
        if model_id in model_path.parts:
            return config
    return 640, settings.DETECTION_MAX_DET


def list_available_weights() -> list[dict[str, Any]]:
    """List the trained detection models (or fallback to weights directory)."""
    default_path = Path(settings.YOLO_MODEL_PATH).resolve()
    items: list[dict[str, Any]] = []

    for model_id, description in TRAINED_MODEL_CATALOG:
        weights_dir = _get_model_weights_dir(model_id)
        best_pt = weights_dir / "best.pt"
        last_pt = weights_dir / "last.pt"
        pt_file = best_pt if best_pt.exists() else last_pt
        if pt_file.exists():
            items.append(
                {
                    "id": model_id,
                    "name": model_id,
                    "description": description,
                    "size_mb": round(pt_file.stat().st_size / (1024 * 1024), 1),
                    "is_default": pt_file.resolve() == default_path,
                }
            )

    if items:
        return items

    weights_dir = _get_weights_dir()
    if not weights_dir.exists():
        return []

    for pt_file in sorted(weights_dir.glob("*.pt"), key=lambda p: p.name.lower()):
        items.append(
            {
                "id": pt_file.name,
                "name": pt_file.name,
                "description": "YOLO detection checkpoint",
                "size_mb": round(pt_file.stat().st_size / (1024 * 1024), 1),
                "is_default": pt_file.resolve() == default_path,
            }
        )
    return items


def resolve_weight_path(model_name: str | None) -> str | None:
    """Resolve a model ID (e.g. 'khmer_word_det_yolo11') or .pt filename safely."""
    if not model_name:
        return None

    clean_name = model_name.strip()
    if Path(clean_name).name != clean_name:
        raise ValueError("Invalid model identifier.")

    known_ids = {m_id for m_id, _ in TRAINED_MODEL_CATALOG}
    if clean_name in known_ids:
        weights_dir = _get_model_weights_dir(clean_name)
        for candidate_name in ("best.pt", "last.pt"):
            candidate = weights_dir / candidate_name
            if candidate.exists():
                return str(candidate)
        raise FileNotFoundError(f"Weight file not found for model '{clean_name}'.")

    if not clean_name.endswith(".pt"):
        raise ValueError("Invalid model identifier. Expected a known model ID or '.pt' filename.")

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
            "Set YOLO_MODEL_PATH or place best.pt in the model weights directory."
        )

    path_str = str(resolved_path)
    if _yolo_model is None or _loaded_model_path != path_str:
        from ultralytics import YOLO

        _yolo_model = YOLO(path_str)
        _loaded_model_path = path_str

    return _yolo_model


def _build_crnn_model(n_chars: int) -> Any:
    """Build the CRNN architecture matching khmer_rec_crnn_v2/weights/best.pt."""
    from torch import nn

    def block(in_ch: int, out_ch: int) -> list[nn.Module]:
        return [
            nn.Conv2d(in_ch, out_ch, 3, padding=1, bias=False),
            nn.BatchNorm2d(out_ch),
            nn.ReLU(True),
        ]

    class CRNN(nn.Module):
        def __init__(self, num_chars: int) -> None:
            super().__init__()
            self.cnn = nn.Sequential(
                *block(1, 64),
                nn.MaxPool2d(2),
                *block(64, 128),
                nn.MaxPool2d(2),
                *block(128, 256),
                *block(256, 256),
                nn.MaxPool2d((2, 1)),
                *block(256, 384),
                *block(384, 384),
                nn.MaxPool2d((2, 1)),
            )
            self.proj = nn.Linear(384 * 3, 384)
            self.rnn = nn.LSTM(
                384,
                256,
                num_layers=2,
                bidirectional=True,
                batch_first=True,
                dropout=0.2,
            )
            self.out = nn.Linear(512, num_chars + 1)

        def forward(self, x: Any) -> Any:
            feat = self.cnn(x)
            b, c, h, t = feat.shape
            seq = self.proj(feat.permute(0, 3, 1, 2).reshape(b, t, c * h))
            seq, _ = self.rnn(seq)
            return self.out(seq)

    return CRNN(n_chars)


def get_crnn_recognizer() -> tuple[Any, list[str], str] | None:
    """Lazily load and cache the Khmer CRNN text recognition model if available."""
    global _crnn_bundle

    if _crnn_bundle is not None:
        return _crnn_bundle

    crnn_path = Path(settings.CRNN_MODEL_PATH)
    if not crnn_path.exists():
        return None

    import torch

    device = "cuda" if torch.cuda.is_available() else "cpu"
    ckpt = torch.load(str(crnn_path), map_location="cpu", weights_only=True)
    chars: list[str] = list(ckpt["chars"])
    model = _build_crnn_model(len(chars)).to(device)
    model.load_state_dict(ckpt["model"])
    model.eval()
    _crnn_bundle = (model, chars, device)
    return _crnn_bundle


def _compute_dynamic_padded_crop(
    box: dict[str, Any],
    page_width: int,
    page_height: int,
) -> tuple[int, int, int, int]:
    """Pad a word box by a thin margin that scales with page resolution, like the recognizer's training crops."""
    pad = max(2, round(max(page_width, page_height) * CRNN_MARGIN))

    x1 = max(0, int(box["bbox_x1"]) - pad)
    y1 = max(0, int(box["bbox_y1"]) - pad)
    x2 = min(page_width, int(box["bbox_x2"]) + pad)
    y2 = min(page_height, int(box["bbox_y2"]) + pad)
    return x1, y1, x2, y2


def _recognize_word_crops(page_img_path: Path, boxes: list[dict[str, Any]]) -> list[str]:
    """Run width-bucketed CRNN Khmer text recognition on dynamically padded word crops."""
    if not boxes:
        return []

    bundle = get_crnn_recognizer()
    if bundle is None:
        return [b.get("label", "khmer_word") for b in boxes]

    import numpy as np
    import torch

    model, chars, device = bundle
    page_gray = Image.open(page_img_path).convert("L")
    indexed_crops: list[tuple[int, torch.Tensor]] = []

    for orig_idx, box in enumerate(boxes):
        x1, y1, x2, y2 = _compute_dynamic_padded_crop(
            box=box,
            page_width=page_gray.width,
            page_height=page_gray.height,
        )
        if x2 <= x1 or y2 <= y1:
            crop = Image.new("L", (16, CRNN_HEIGHT), color=255)
        else:
            crop = page_gray.crop((x1, y1, x2, y2))

        w, h = crop.size
        nw = max(16, min(CRNN_WMAX, round(w * CRNN_HEIGHT / max(h, 1))))
        arr = np.asarray(crop.resize((nw, CRNN_HEIGHT), Image.BICUBIC), dtype=np.float32) / 255.0
        norm = (arr - 0.5) / 0.5
        indexed_crops.append((orig_idx, torch.from_numpy(norm)[None]))

    # Sort by width so similarly sized words are batched together, minimizing padding waste
    indexed_crops.sort(key=lambda item: item[1].shape[-1])

    recognized = [""] * len(boxes)
    batch_size = 32
    with torch.inference_mode():
        for start in range(0, len(indexed_crops), batch_size):
            chunk = indexed_crops[start : start + batch_size]
            widths = [t.shape[-1] for _, t in chunk]
            max_w = (max(widths) + 3) // 4 * 4
            batch_tensor = torch.ones(len(chunk), 1, CRNN_HEIGHT, max_w)
            for idx, (_, tensor) in enumerate(chunk):
                batch_tensor[idx, :, :, : tensor.shape[-1]] = tensor
            lengths = torch.tensor(widths) // 4
            with torch.autocast("cuda", dtype=torch.bfloat16, enabled=device == "cuda"):
                logits = model(batch_tensor.to(device)).float()
            best = logits.argmax(-1).cpu().tolist()
            for (orig_idx, _), seq, seq_len in zip(chunk, best, lengths.tolist()):
                chars_out: list[str] = []
                prev = 0
                for k in seq[:seq_len]:
                    if k != prev and k != 0 and k - 1 < len(chars):
                        chars_out.append(chars[k - 1])
                    prev = k
                recognized[orig_idx] = "".join(chars_out)

    return recognized


def _overlap_of_smaller(a: dict[str, Any], b: dict[str, Any]) -> float:
    """Return the shared area as a fraction of the smaller box."""
    width = min(a["bbox_x2"], b["bbox_x2"]) - max(a["bbox_x1"], b["bbox_x1"])
    height = min(a["bbox_y2"], b["bbox_y2"]) - max(a["bbox_y1"], b["bbox_y1"])
    if width <= 0 or height <= 0:
        return 0.0
    return width * height / min(_box_area(a), _box_area(b))


def _box_area(box: dict[str, Any]) -> float:
    return max(0.0, float(box["bbox_x2"]) - float(box["bbox_x1"])) * max(
        0.0, float(box["bbox_y2"]) - float(box["bbox_y1"])
    )


def _suppress_nested_boxes(
    boxes: list[dict[str, Any]],
    ios_threshold: float = 0.65,
) -> list[dict[str, Any]]:
    """Remove redundant nested sub-word boxes that overlap a compound word box."""
    if len(boxes) <= 1:
        return boxes

    by_area_desc = sorted(boxes, key=lambda b: (_box_area(b), b["confidence_score"]), reverse=True)
    kept: list[dict[str, Any]] = []

    for candidate in by_area_desc:
        cand_area = _box_area(candidate)
        if cand_area <= 0:
            continue

        suppressed = False
        to_replace: list[int] = []

        for idx, existing in enumerate(kept):
            ix1 = max(candidate["bbox_x1"], existing["bbox_x1"])
            iy1 = max(candidate["bbox_y1"], existing["bbox_y1"])
            ix2 = min(candidate["bbox_x2"], existing["bbox_x2"])
            iy2 = min(candidate["bbox_y2"], existing["bbox_y2"])
            if ix2 <= ix1 or iy2 <= iy1:
                continue

            inter_area = (ix2 - ix1) * (iy2 - iy1)
            min_area = min(cand_area, _box_area(existing))
            if min_area > 0 and (inter_area / min_area) >= ios_threshold:
                if candidate["confidence_score"] - existing["confidence_score"] > 0.15:
                    to_replace.append(idx)
                else:
                    suppressed = True
                    break

        if not suppressed:
            for idx in reversed(to_replace):
                kept.pop(idx)
            kept.append(candidate)

    # A box dropped for a bigger one comes back if that bigger box was itself replaced, or its text is lost
    for box in sorted(boxes, key=lambda b: b["confidence_score"], reverse=True):
        if _box_area(box) > 0 and all(_overlap_of_smaller(box, k) < 0.35 for k in kept):
            kept.append(box)

    return kept


def _sort_boxes_reading_order(boxes: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Group detected boxes into lines, sort left-to-right, and assign IDs and line numbers."""
    if not boxes:
        return []

    # Sort initially by vertical center then horizontal start
    by_y = sorted(
        boxes,
        key=lambda b: ((b["bbox_y1"] + b["bbox_y2"]) / 2.0, b["bbox_x1"]),
    )

    lines: list[list[dict[str, Any]]] = []
    line_centers: list[float] = []
    line_heights: list[float] = []

    for box in by_y:
        cy = (box["bbox_y1"] + box["bbox_y2"]) / 2.0
        bh = max(box["bbox_y2"] - box["bbox_y1"], 10.0)

        matched_idx = None
        for idx, (lcy, lh) in enumerate(zip(line_centers, line_heights)):
            tolerance = max(12.0, min(lh, bh) * 0.55)
            if abs(cy - lcy) <= tolerance:
                matched_idx = idx
                break

        if matched_idx is None:
            lines.append([box])
            line_centers.append(cy)
            line_heights.append(bh)
        else:
            lines[matched_idx].append(box)
            n = len(lines[matched_idx])
            line_centers[matched_idx] = (line_centers[matched_idx] * (n - 1) + cy) / n
            line_heights[matched_idx] = (line_heights[matched_idx] * (n - 1) + bh) / n

    # Sort lines top-to-bottom, and words within each line left-to-right
    ordered_lines = [sorted(line, key=lambda b: b["bbox_x1"]) for _, line in sorted(zip(line_centers, lines))]

    ordered: list[dict[str, Any]] = []
    global_id = 1
    for line_num, line in enumerate(ordered_lines, start=1):
        for word_idx, box in enumerate(line, start=1):
            box["id"] = global_id
            box["line_number"] = line_num
            box["word_index"] = word_idx
            ordered.append(box)
            global_id += 1

    return ordered


def get_pdf_page_count(file_path: Path) -> int:
    """Validate a PDF file and return its total page count."""
    import fitz

    with fitz.open(file_path) as doc:
        if doc.page_count < 1:
            raise ValueError("The uploaded PDF has no pages.")
        return doc.page_count


def _save_page_png(pix: Any, out_path: Path) -> None:
    """Save a rendered page. PyMuPDF's own PNG writer takes about 3x longer for the same file size."""
    Image.frombytes("RGB", (pix.width, pix.height), pix.samples).save(out_path, compress_level=1)


def render_pdf_page_image(
    file_path: Path,
    pages_dir: Path,
    file_stem: str,
    page_number: int,
) -> tuple[Path, int, int]:
    """Render a specific 1-based PDF page to PNG if not already rendered."""
    import fitz

    pages_dir.mkdir(parents=True, exist_ok=True)
    out_path = pages_dir / f"{file_stem}_page_{page_number}.png"

    if out_path.exists():
        with Image.open(out_path) as img:
            return out_path, img.width, img.height

    with fitz.open(file_path) as doc:
        if page_number < 1 or page_number > doc.page_count:
            raise ValueError(f"Page {page_number} is out of range (1..{doc.page_count}).")
        page = doc[page_number - 1]
        pix = page.get_pixmap(dpi=settings.PDF_RENDER_DPI)
        _save_page_png(pix, out_path)
        return out_path, pix.width, pix.height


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
                out_path = pages_dir / f"{file_stem}_page_{page_index}.png"
                if out_path.exists():
                    with Image.open(out_path) as img:
                        rendered.append((page_index, out_path, img.width, img.height))
                else:
                    pix = page.get_pixmap(dpi=settings.PDF_RENDER_DPI)
                    _save_page_png(pix, out_path)
                    rendered.append((page_index, out_path, pix.width, pix.height))
        return rendered

    raise ValueError(f"Unsupported file format: {ext}")


def detect_document_words(
    file_path: Path,
    uploads_root: Path,
    original_filename: str,
    conf: float | None = None,
    model_path: str | None = None,
    on_progress: Callable[[str, int, int, int], None] | None = None,
    should_cancel: Callable[[], bool] | None = None,
) -> dict[str, Any]:
    """Run batched YOLO Khmer word detection + width-bucketed CRNN recognition."""
    start_time = time.perf_counter()
    conf_threshold = conf if conf is not None else settings.DETECTION_CONF_THRESHOLD
    resolved_model_path = Path(model_path or settings.YOLO_MODEL_PATH)
    imgsz, max_det = _get_model_inference_config(resolved_model_path)

    if should_cancel and should_cancel():
        raise JobCancelledError("Processing cancelled by user.")

    if on_progress:
        on_progress("PDF Page Extraction", 15, 0, 1)

    model = get_yolo_model(model_path=model_path)
    pages_dir = uploads_root / "pages"
    page_images = _prepare_page_images(
        file_path=file_path,
        pages_dir=pages_dir,
        file_stem=file_path.stem,
    )
    total_pages = len(page_images)
    pages_output: list[dict[str, Any]] = []
    total_detections = 0

    import torch

    use_half = torch.cuda.is_available()
    batch_size = max(1, settings.YOLO_BATCH_SIZE)

    for batch_start in range(0, total_pages, batch_size):
        if should_cancel and should_cancel():
            raise JobCancelledError("Processing cancelled by user.")

        batch = page_images[batch_start : batch_start + batch_size]
        first_page_num = batch[0][0]
        if on_progress:
            base_pct = 20 + int(((first_page_num - 1) / max(total_pages, 1)) * 60)
            on_progress("Khmer Text Detection", base_pct, first_page_num, total_pages)

        results_list = model.predict(
            source=[str(p[1]) for p in batch],
            conf=conf_threshold,
            iou=settings.DETECTION_IOU_THRESHOLD,
            max_det=max_det,
            imgsz=imgsz,
            half=use_half,
            verbose=False,
        )

        for (page_number, page_img_path, width, height), res in zip(batch, results_list):
            if should_cancel and should_cancel():
                raise JobCancelledError("Processing cancelled by user.")
            raw_boxes: list[dict[str, Any]] = []
            if res.boxes is not None:
                names = res.names or {}
                # One copy from the GPU per page; reading box by box waits for the GPU each time
                for x1, y1, x2, y2, score, cls_id in res.boxes.data.tolist():
                    label = str(names.get(int(cls_id), "khmer_word"))

                    raw_boxes.append(
                        {
                            "id": 0,
                            "line_number": 1,
                            "word_index": 1,
                            "bbox_x1": round(x1, 2),
                            "bbox_y1": round(y1, 2),
                            "bbox_x2": round(x2, 2),
                            "bbox_y2": round(y2, 2),
                            "confidence_score": round(score, 4),
                            "label": label,
                            "recognized_text": "",
                            "normalized_text": "",
                        }
                    )

            if on_progress:
                rec_pct = 20 + int(((page_number - 0.5) / max(total_pages, 1)) * 60)
                on_progress("Khmer Text Recognition", rec_pct, page_number, total_pages)

            deduped_boxes = _suppress_nested_boxes(raw_boxes)
            ordered_boxes = _sort_boxes_reading_order(deduped_boxes)
            recognized_texts = _recognize_word_crops(page_img_path, ordered_boxes)

            for box, text in zip(ordered_boxes, recognized_texts):
                box["recognized_text"] = text
                box["normalized_text"] = normalize_khmer_text(text)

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

    if on_progress:
        on_progress("Word and Line Extraction", 85, total_pages, total_pages)

    duration_seconds = round(time.perf_counter() - start_time, 2)
    return {
        "document_id": None,
        "document_name": original_filename,
        "file_type": file_path.suffix.lstrip(".").upper(),
        "total_pages": total_pages,
        "total_detections": total_detections,
        "duration_seconds": duration_seconds,
        "model_name": f"{resolved_model_path.parent.parent.name}/{resolved_model_path.name}",
        "pages": pages_output,
    }
