from io import BytesIO
from types import SimpleNamespace
from unittest.mock import Mock, patch

from app.core.core import settings
from app.db.db import Base, get_db
from app.main import app
from app.models.model import Document, WordSpottingResult
from app.services.service import (
    _compute_dynamic_padded_crop,
    _sort_boxes_reading_order,
    _suppress_nested_boxes,
)
from fastapi.testclient import TestClient

from postprocessing.lexicon import correct_khmer_word
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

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


def test_document_file_endpoint_serves_pdf_with_cors(tmp_path):
    pdf_content = b"%PDF-1.4 test document"
    pdf_path = tmp_path / "sample.pdf"
    pdf_path.write_bytes(pdf_content)
    document = SimpleNamespace(file_path=str(pdf_path))
    db = Mock()
    db.query.return_value.filter.return_value.first.return_value = document

    app.dependency_overrides[get_db] = lambda: db
    try:
        response = client.get(
            "/api/documents/1/file",
            headers={"Origin": "http://localhost:5173"},
        )
    finally:
        app.dependency_overrides.pop(get_db, None)

    assert response.status_code == 200
    assert response.headers["content-type"] == "application/pdf"
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
    assert response.content == pdf_content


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
    for model in models:
        assert {"id", "name", "description", "size_mb", "is_default"}.issubset(model.keys())


def test_model_paths_resolve_from_models_directory(tmp_path, monkeypatch):
    from app.services import service

    weight_paths = {}
    for model_id, _ in service.TRAINED_MODEL_CATALOG:
        weight_path = (
            tmp_path / "models" / model_id / model_id / "weights" / "best.pt"
        )
        weight_path.parent.mkdir(parents=True)
        weight_path.touch()
        weight_paths[model_id] = weight_path

    monkeypatch.setattr(service, "_get_repo_root", lambda: tmp_path)
    default_model_id = "khmer_word_det_yolo26"
    monkeypatch.setattr(
        service.settings,
        "YOLO_MODEL_PATH",
        str(weight_paths[default_model_id]),
    )

    available = service.list_available_weights()
    assert {model["id"] for model in available} == set(weight_paths)
    assert {
        model["id"] for model in available if model["is_default"]
    } == {default_model_id}
    for model_id, expected_path in weight_paths.items():
        assert service.resolve_weight_path(model_id) == str(expected_path)


def test_detection_uses_model_specific_inference_settings(tmp_path, monkeypatch):
    from app.services import service

    uploads_root = tmp_path / "uploads"
    page_path = uploads_root / "pages" / "page.png"
    model = Mock()
    model.predict.return_value = [SimpleNamespace(boxes=None)]
    monkeypatch.setattr(service, "get_yolo_model", lambda model_path=None: model)
    monkeypatch.setattr(
        service,
        "_prepare_page_images",
        lambda **kwargs: [(1, page_path, 100, 100)],
    )

    for model_id, expected_config in service.MODEL_INFERENCE_CONFIG.items():
        model_path = tmp_path / "models" / model_id / "weights" / "best.pt"
        service.detect_document_words(
            file_path=tmp_path / "document.pdf",
            uploads_root=uploads_root,
            original_filename="document.pdf",
            model_path=str(model_path),
        )
        predict_kwargs = model.predict.call_args.kwargs
        assert (predict_kwargs["imgsz"], predict_kwargs["max_det"]) == expected_config


def test_detect_rejects_invalid_model_name():
    response = client.post(
        "/api/detect?model=../secret.pt",
        files={"file": ("sample.png", BytesIO(b"\x89PNG\r\n\x1a\n"), "image/png")},
    )
    assert response.status_code == 400
    assert "Invalid model" in response.json()["detail"]


def test_dynamic_bbox_padding_handoff():
    box = {"bbox_x1": 100.0, "bbox_y1": 50.0, "bbox_x2": 200.0, "bbox_y2": 100.0}
    assert _compute_dynamic_padded_crop(box, page_width=500, page_height=500) == (98, 48, 202, 102)
    assert _compute_dynamic_padded_crop(box, page_width=1240, page_height=1754) == (96, 46, 204, 104)
    assert _compute_dynamic_padded_crop(box, page_width=2480, page_height=3508) == (92, 42, 208, 108)
    assert _compute_dynamic_padded_crop(box, page_width=201, page_height=101)[2:] == (201, 101)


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


def test_suppress_nested_boxes_brings_back_word_when_its_cover_is_removed():
    cover = {"bbox_x1": 0.0, "bbox_y1": 0.0, "bbox_x2": 200.0, "bbox_y2": 30.0, "confidence_score": 0.40}
    left = {"bbox_x1": 0.0, "bbox_y1": 0.0, "bbox_x2": 98.0, "bbox_y2": 30.0, "confidence_score": 0.45}
    right = {"bbox_x1": 100.0, "bbox_y1": 0.0, "bbox_x2": 199.0, "bbox_y2": 28.0, "confidence_score": 0.90}
    kept = _suppress_nested_boxes([cover, left, right])
    assert sorted(b["bbox_x1"] for b in kept) == [0.0, 100.0]


def test_search_finds_phrase_across_boxes(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 't.db'}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    doc = Document(filename="a.pdf", file_path="a.pdf", total_pages=1, status="completed")
    session.add(doc)
    session.flush()
    for i, word in enumerate(["ក្រសួង", "អភិវឌ្ឍន៍", "ជនបទ", "Phnom", "Penh", "ខែចេត្រ"]):
        session.add(
            WordSpottingResult(
                document_id=doc.id, page_number=1, line_number=1, word_index=i + 1,
                bbox_x1=i * 100, bbox_y1=0, bbox_x2=i * 100 + 90, bbox_y2=30, page_width=600, page_height=800,
                recognized_text=word, normalized_text=word, confidence_score=0.9,
            )
        )
    session.commit()
    app.dependency_overrides[get_db] = lambda: session
    try:
        def boxes(q, **params):
            found = client.get("/api/search", params={"q": q, **params}).json()
            return [(r["bbox"]["x1"], r["bbox"]["x2"]) for r in found]

        assert boxes("អភិវឌ្ឍន៍ជនបទ") == [(100, 290)]
        assert boxes("អភិវឌ្ឍន៍ ជនបទ") == [(100, 290)]
        assert boxes("phnom penh") == [(300, 490)]
        assert boxes("ជនបទ") == [(200, 290)]
        assert boxes("ឍន៍ជន", exact=True) == []
        assert boxes("អភិវឌ្ឍន៍ជនបទ", exact=True) == [(100, 290)]
        assert boxes("ជនបទក្រសួង") == []
        assert boxes("ខែ ចេត្រ") == [(500, 590)]
    finally:
        app.dependency_overrides.pop(get_db)
        session.close()
        engine.dispose()
