"""Unified benchmark script for Detection (P, R, F1, mAP) and Recognition (CER, WER)."""

import argparse
import csv
import json
from pathlib import Path
import sys
from typing import Any

REPO_ROOT = Path(__file__).resolve().parents[1]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))
if str(REPO_ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(REPO_ROOT / "backend"))

from postprocessing.lexicon import correct_khmer_word, normalize_khmer  # noqa: E402

DETECTION_MODELS: list[tuple[str, int]] = [
    ("khmer_word_det", 640),
    ("khmer_word_det_v2_words", 640),
    ("khmer_word_det_yolo11", 1024),
    ("khmer_word_det_yolo26", 1024),
]


def _levenshtein(seq_a: Any, seq_b: Any) -> int:
    """Compute Levenshtein edit distance for strings (CER) or token lists (WER)."""
    la, lb = len(seq_a), len(seq_b)
    if la == 0:
        return lb
    if lb == 0:
        return la
    prev = list(range(lb + 1))
    for i, ca in enumerate(seq_a, start=1):
        curr = [i] + [0] * lb
        for j, cb in enumerate(seq_b, start=1):
            cost = 0 if ca == cb else 1
            curr[j] = min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
        prev = curr
    return prev[lb]


def compute_f1(precision: float, recall: float) -> float:
    """Compute harmonic mean F1 score from precision and recall."""
    return (2.0 * precision * recall / (precision + recall)) if (precision + recall) > 0 else 0.0


def compute_cer_wer(
    pairs: list[tuple[str, str]],
    apply_lexicon: bool = False,
    lexicon_path: Path | None = None,
) -> dict[str, float]:
    """Compute Character Error Rate (CER), Word Error Rate (WER), and Exact Match."""
    total_chars = 0
    char_edits = 0
    total_words = 0
    word_edits = 0
    exact_matches = 0

    for ref_raw, hyp_raw in pairs:
        ref = normalize_khmer(ref_raw)
        hyp = (
            correct_khmer_word(hyp_raw, lexicon_path)
            if apply_lexicon and lexicon_path
            else normalize_khmer(hyp_raw)
        )
        total_chars += len(ref)
        char_edits += _levenshtein(ref, hyp)

        ref_words = ref.split() or ([ref] if ref else [])
        hyp_words = hyp.split() or ([hyp] if hyp else [])
        total_words += len(ref_words)
        word_edits += _levenshtein(ref_words, hyp_words)

        if ref == hyp:
            exact_matches += 1

    n = max(len(pairs), 1)
    return {
        "samples": len(pairs),
        "cer": char_edits / max(total_chars, 1),
        "wer": word_edits / max(total_words, 1),
        "exact_match": exact_matches / n,
    }


def benchmark_detection_from_logs() -> list[dict[str, Any]]:
    """Summarize best validation P, R, F1, mAP50, and mAP50-95 from each model's results.csv."""
    rows_out: list[dict[str, Any]] = []
    for model_id, imgsz in DETECTION_MODELS:
        csv_path = REPO_ROOT / model_id / "results.csv"
        if not csv_path.exists():
            continue
        with csv_path.open(encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        if not rows:
            continue
        best = max(rows, key=lambda r: float(r.get("metrics/mAP50-95(B)", 0)))
        p_val = float(best.get("metrics/precision(B)", 0))
        r_val = float(best.get("metrics/recall(B)", 0))
        rows_out.append(
            {
                "model": model_id,
                "imgsz": imgsz,
                "epoch": int(float(best.get("epoch", len(rows)))),
                "precision": round(p_val, 4),
                "recall": round(r_val, 4),
                "f1": round(compute_f1(p_val, r_val), 4),
                "map50": round(float(best.get("metrics/mAP50(B)", 0)), 4),
                "map50_95": round(float(best.get("metrics/mAP50-95(B)", 0)), 4),
            }
        )
    return rows_out


def benchmark_detection_live(
    data_yaml: Path,
    split: str,
    device: str,
) -> list[dict[str, Any]]:
    """Run live Ultralytics YOLO evaluation on all four models against a dataset YAML."""
    from ultralytics import YOLO

    rows_out: list[dict[str, Any]] = []
    for model_id, imgsz in DETECTION_MODELS:
        weights = REPO_ROOT / model_id / "weights" / "best.pt"
        if not weights.exists():
            continue
        metrics = YOLO(str(weights)).val(
            data=str(data_yaml),
            split=split,
            imgsz=imgsz,
            device=device,
            iou=0.5,
            verbose=False,
        )
        p_val = float(metrics.box.mp)
        r_val = float(metrics.box.mr)
        rows_out.append(
            {
                "model": model_id,
                "imgsz": imgsz,
                "precision": round(p_val, 4),
                "recall": round(r_val, 4),
                "f1": round(compute_f1(p_val, r_val), 4),
                "map50": round(float(metrics.box.map50), 4),
                "map50_95": round(float(metrics.box.map), 4),
            }
        )
    return rows_out


def benchmark_recognition_from_logs() -> dict[str, Any] | None:
    """Summarize best validation CER and exact-match accuracy from khmer_rec_crnn/results.csv."""
    csv_path = REPO_ROOT / "khmer_rec_crnn" / "results.csv"
    if not csv_path.exists():
        return None
    with csv_path.open(encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f))
    if not rows:
        return None
    best = min(rows, key=lambda r: float(r.get("val_cer", 1.0)))
    val_acc = float(best.get("val_acc", 0.0))
    return {
        "model": "khmer_rec_crnn/weights/best.pt",
        "epoch": int(float(best.get("epoch", len(rows)))),
        "val_cer": round(float(best.get("val_cer", 0.0)), 4),
        "val_wer_approx": round(1.0 - val_acc, 4),
        "val_exact_acc": round(val_acc, 4),
    }


def benchmark_recognition_live(
    labels_file: Path,
    images_dir: Path | None,
    apply_lexicon: bool,
) -> dict[str, Any]:
    """Run live CRNN inference on labeled word-crop images and compute CER, WER, and Exact Match."""
    import numpy as np
    from PIL import Image
    import torch

    from app.services.service import CRNN_HEIGHT, CRNN_WMAX, get_crnn_recognizer

    bundle = get_crnn_recognizer()
    if bundle is None:
        raise FileNotFoundError("khmer_rec_crnn/weights/best.pt not found.")
    model, chars, device = bundle

    items: list[tuple[Path, str]] = []
    if labels_file.suffix.lower() == ".csv":
        with labels_file.open(encoding="utf-8-sig", newline="") as f:
            for row in csv.DictReader(f):
                img_name = row.get("filename") or row.get("image") or ""
                text = row.get("text") or row.get("label") or ""
                if img_name and text:
                    img_path = (images_dir or labels_file.parent / "images") / img_name
                    if img_path.exists():
                        items.append((img_path, text))
    else:
        for line in labels_file.read_text(encoding="utf-8").splitlines():
            parts = line.split(maxsplit=1)
            if len(parts) == 2:
                img_path = (images_dir or labels_file.parent) / parts[0]
                if img_path.exists():
                    items.append((img_path, parts[1]))

    pairs: list[tuple[str, str]] = []
    batch_size = 64
    with torch.inference_mode():
        for start in range(0, len(items), batch_size):
            chunk = items[start : start + batch_size]
            tensors: list[torch.Tensor] = []
            for img_path, _ in chunk:
                im = Image.open(img_path).convert("L")
                w, h = im.size
                nw = max(16, min(CRNN_WMAX, round(w * CRNN_HEIGHT / max(h, 1))))
                arr = np.asarray(im.resize((nw, CRNN_HEIGHT), Image.BICUBIC), dtype=np.float32) / 255.0
                tensors.append(torch.from_numpy((arr - 0.5) / 0.5)[None])

            widths = [t.shape[-1] for t in tensors]
            max_w = (max(widths) + 3) // 4 * 4
            batch_tensor = torch.ones(len(tensors), 1, CRNN_HEIGHT, max_w)
            for idx, tensor in enumerate(tensors):
                batch_tensor[idx, :, :, : tensor.shape[-1]] = tensor
            lengths = torch.tensor(widths) // 4
            logits = model(batch_tensor.to(device)).float()
            best = logits.argmax(-1).cpu().tolist()
            for (_, ref_text), seq, seq_len in zip(chunk, best, lengths.tolist()):
                chars_out: list[str] = []
                prev = 0
                for k in seq[:seq_len]:
                    if k != prev and k != 0 and k - 1 < len(chars):
                        chars_out.append(chars[k - 1])
                    prev = k
                pairs.append((ref_text, "".join(chars_out)))

    lexicon_path = REPO_ROOT / "postprocessing" / "khmer_lexicon.txt"
    metrics = compute_cer_wer(pairs, apply_lexicon=apply_lexicon, lexicon_path=lexicon_path)
    return {
        "model": "khmer_rec_crnn/weights/best.pt",
        "apply_lexicon": apply_lexicon,
        **{k: round(v, 4) if isinstance(v, float) else v for k, v in metrics.items()},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Benchmark KWS AI Detection & Recognition models.")
    parser.add_argument("--det-data", type=Path, default=None, help="Path to YOLO data.yaml for live detection val")
    parser.add_argument("--split", default="test", choices=["val", "test"])
    parser.add_argument("--device", default="cpu")
    parser.add_argument("--rec-labels", type=Path, default=None, help="Path to recognition labels.csv or labels.txt")
    parser.add_argument("--rec-images", type=Path, default=None, help="Directory of recognition crop images")
    parser.add_argument("--apply-lexicon", action="store_true", help="Apply Khmer lexicon post-processing during CRNN eval")
    parser.add_argument("--out-json", type=Path, default=None, help="Optional path to save JSON benchmark summary")
    args = parser.parse_args()

    det_results = (
        benchmark_detection_live(args.det_data, args.split, args.device)
        if args.det_data
        else benchmark_detection_from_logs()
    )
    rec_results = (
        benchmark_recognition_live(args.rec_labels, args.rec_images, args.apply_lexicon)
        if args.rec_labels
        else benchmark_recognition_from_logs()
    )

    print("=== Detection Benchmark (P, R, F1, mAP) ===")
    for row in det_results:
        print(
            f"{row['model']:25s} | imgsz={row['imgsz']:4d} | "
            f"P={row['precision']:.4f} R={row['recall']:.4f} F1={row['f1']:.4f} "
            f"mAP50={row['map50']:.4f} mAP50-95={row['map50_95']:.4f}"
        )

    print("\n=== Recognition Benchmark (CER, WER) ===")
    print(json.dumps(rec_results, indent=2, ensure_ascii=False))

    if args.out_json:
        args.out_json.parent.mkdir(parents=True, exist_ok=True)
        args.out_json.write_text(
            json.dumps({"detection": det_results, "recognition": rec_results}, indent=2, ensure_ascii=False),
            encoding="utf-8",
        )
        print(f"\nSaved benchmark report to {args.out_json}")


if __name__ == "__main__":
    main()
