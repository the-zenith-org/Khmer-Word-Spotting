from io import BytesIO
from unittest.mock import patch

from app.core.core import settings
from app.main import app
from app.services.service import (
    _compute_dynamic_padded_crop,
    _sort_boxes_reading_order,
    _suppress_nested_boxes,
)
from fastapi.testclient import TestClient
from postprocessing.lexicon import correct_khmer_word

client = TestClient(app)


def test_root_endpoint():
    response = client.get("/")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "online"
    assert "Khmer Word Spotting" in data["system"]


def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert "status" in data
    assert "database" in data


def test_sort_boxes_reading_order():
    boxes = [
        {"id": 0, "bbox_x1": 200.0, "bbox_y1": 50.0, "bbox_x2": 260.0, "bbox_y2": 80.0},
        {"id": 0, "bbox_x1": 50.0, "bbox_y1": 52.0, "bbox_x2": 120.0, "bbox_y2": 82.0},
        {"id": 0, "bbox_x1": 100.0, "bbox_y1": 10.0, "bbox_x2": 180.0, "bbox_y2": 35.0},
    ]
    ordered = _sort_boxes_reading_order(boxes)
    assert [b["id"] for b in ordered] == [1, 2, 3]
    assert ordered[0]["bbox_y1"] == 10.0
    assert ordered[1]["bbox_x1"] == 50.0
    assert ordered[2]["bbox_x1"] == 200.0


def test_detect_rejects_unsupported_extension():
    response = client.post(
        "/api/detect",
        files={"file": ("notes.txt", BytesIO(b"hello"), "text/plain")},
    )
    assert response.status_code == 400
    assert "Unsupported file format" in response.json()["detail"]


def test_detect_endpoint_returns_detections():
    mock_result = {
        "document_id": None,
        "document_name": "sample.png",
        "file_type": "PNG",
        "total_pages": 1,
        "total_detections": 1,
        "duration_seconds": 0.12,
        "model_name": "khmer_word_det_v2_words/last.pt",
        "pages": [
            {
                "page_number": 1,
                "image_url": "/uploads/sample.png",
                "width": 640,
                "height": 480,
                "words": [
                    {
                        "id": 1,
                        "bbox_x1": 10.0,
                        "bbox_y1": 20.0,
                        "bbox_x2": 110.0,
                        "bbox_y2": 50.0,
                        "confidence_score": 0.92,
                        "label": "word",
                    }
                ],
            }
        ],
    }

    with (
        patch("app.api.api.detect_document_words", return_value=mock_result),
        patch("app.api.api._persist_detection_results", return_value=1),
    ):
        response = client.post(
            "/api/detect?conf=0.3",
            files={"file": ("sample.png", BytesIO(b"\x89PNG\r\n\x1a\n"), "image/png")},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["document_id"] == 1
    assert data["total_detections"] == 1
    assert data["pages"][0]["words"][0]["confidence_score"] == 0.92


def test_list_models_endpoint():
    response = client.get("/api/models")
    assert response.status_code == 200
    models = response.json()
    assert isinstance(models, list)
    ids = {m["id"] for m in models}
    assert "khmer_word_det" in ids
    assert "khmer_word_det_v2_words" in ids
    assert "khmer_word_det_yolo11" in ids
    assert "khmer_word_det_yolo26" in ids


def test_detect_rejects_invalid_model_name():
    response = client.post(
        "/api/detect?model=../secret.pt",
        files={"file": ("sample.png", BytesIO(b"\x89PNG\r\n\x1a\n"), "image/png")},
    )
    assert response.status_code == 400
    assert "Invalid model" in response.json()["detail"]


def test_dynamic_bbox_padding_handoff():
    box = {"bbox_x1": 100.0, "bbox_y1": 50.0, "bbox_x2": 200.0, "bbox_y2": 100.0}
    x1, y1, x2, y2 = _compute_dynamic_padded_crop(box, page_width=500, page_height=500)
    assert (x1, y1, x2, y2) == (96, 44, 204, 109)
    assert (y2 - 100) > (50 - y1)


def test_khmer_lexicon_postprocessing():
    assert correct_khmer_word("កម្ពុជា", settings.KHMER_LEXICON_PATH) == "កម្ពុជា"
    assert correct_khmer_word("កម្ពុជ", settings.KHMER_LEXICON_PATH) == "កម្ពុជា"
    assert correct_khmer_word("២០២៦", settings.KHMER_LEXICON_PATH) == "២០២៦"


def test_suppress_nested_boxes_removes_subword_duplicates():
    compound = {"bbox_x1": 100.0, "bbox_y1": 20.0, "bbox_x2": 220.0, "bbox_y2": 50.0, "confidence_score": 0.85}
    sub1 = {"bbox_x1": 102.0, "bbox_y1": 21.0, "bbox_x2": 158.0, "bbox_y2": 49.0, "confidence_score": 0.88}
    sub2 = {"bbox_x1": 160.0, "bbox_y1": 21.0, "bbox_x2": 218.0, "bbox_y2": 49.0, "confidence_score": 0.86}
    kept = _suppress_nested_boxes([compound, sub1, sub2])
    assert len(kept) == 1
    assert kept[0]["bbox_x2"] == 220.0
