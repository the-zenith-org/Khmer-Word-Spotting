import os
import shutil
from pathlib import Path
from uuid import uuid4

from app.db.db import Base, engine, get_db
from app.models.model import Document, WordSpottingResult
from app.schemas.schema import (
    BBox,
    DetectionResponse,
    DocumentResponse,
    SearchResultItem,
    WeightModelInfo,
    WordSpottingResultResponse,
)
from app.services.service import (
    detect_document_words,
    list_available_weights,
    resolve_weight_path,
)
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}

router = APIRouter()

# Auto-create tables if they don't exist
try:
    Base.metadata.create_all(bind=engine)
except Exception as e:  # noqa: BLE001
    print(f"[Database Warning] Table creation skipped or deferred: {e}")

UPLOAD_DIR = os.path.join(os.getcwd(), "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


@router.get("/documents", response_model=list[DocumentResponse])
def get_documents(db: Session = Depends(get_db)):
    """List all uploaded documents."""
    return db.query(Document).order_by(Document.created_at.desc()).all()


@router.post("/documents/upload", response_model=DocumentResponse)
def upload_document(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Upload a new PDF or image document for word spotting processing."""
    file_path = os.path.join(UPLOAD_DIR, file.filename)
    
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    doc = Document(
        filename=file.filename,
        file_path=file_path,
        total_pages=1,
        status="pending",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


@router.get("/documents/{document_id}", response_model=DocumentResponse)
def get_document(document_id: int, db: Session = Depends(get_db)):
    """Retrieve document by ID."""
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return doc


@router.get("/documents/{document_id}/words", response_model=list[WordSpottingResultResponse])
def get_document_words(
    document_id: int,
    page: int | None = Query(None, description="Filter by page number"),
    db: Session = Depends(get_db),
):
    """Retrieve recognized word spots for a given document."""
    query = db.query(WordSpottingResult).filter(WordSpottingResult.document_id == document_id)
    if page is not None:
        query = query.filter(WordSpottingResult.page_number == page)
    return query.all()


@router.get("/search", response_model=list[SearchResultItem])
def search_keywords(
    q: str = Query(..., description="Khmer keyword or character to search for"),
    min_confidence: float = Query(0.5, ge=0.0, le=1.0, description="Minimum confidence threshold"),
    document_id: int | None = Query(None, description="Optional document filter"),
    db: Session = Depends(get_db),
):
    """Search for words matching a query text across documents."""
    query = (
        db.query(WordSpottingResult, Document)
        .join(Document, WordSpottingResult.document_id == Document.id)
        .filter(WordSpottingResult.recognized_text.ilike(f"%{q}%"))
        .filter(WordSpottingResult.confidence_score >= min_confidence)
    )
    
    if document_id:
        query = query.filter(WordSpottingResult.document_id == document_id)
        
    results = query.all()
    
    output = []
    for word, doc in results:
        output.append(
            SearchResultItem(
                document_id=doc.id,
                filename=doc.filename,
                page_number=word.page_number,
                bbox=BBox(
                    x1=word.bbox_x1,
                    y1=word.bbox_y1,
                    x2=word.bbox_x2,
                    y2=word.bbox_y2,
                ),
                recognized_text=word.recognized_text,
                confidence_score=word.confidence_score,
            )
        )
    return output


def _persist_detection_results(
    db: Session,
    filename: str,
    file_path: Path,
    detection_data: dict,
    existing_doc: Document | None = None,
) -> int | None:
    """Persist detected bounding boxes to PostgreSQL; returns document_id or None if DB is offline."""
    try:
        if existing_doc is None:
            doc = Document(
                filename=filename,
                file_path=str(file_path),
                total_pages=detection_data["total_pages"],
                status="completed",
            )
            db.add(doc)
            db.flush()
        else:
            doc = existing_doc
            doc.total_pages = detection_data["total_pages"]
            doc.status = "completed"
            db.query(WordSpottingResult).filter(
                WordSpottingResult.document_id == doc.id
            ).delete()

        for page in detection_data["pages"]:
            for word in page["words"]:
                db.add(
                    WordSpottingResult(
                        document_id=doc.id,
                        page_number=page["page_number"],
                        bbox_x1=word["bbox_x1"],
                        bbox_y1=word["bbox_y1"],
                        bbox_x2=word["bbox_x2"],
                        bbox_y2=word["bbox_y2"],
                        recognized_text=word["label"],
                        confidence_score=word["confidence_score"],
                    )
                )

        db.commit()
        return doc.id
    except Exception as e:  # noqa: BLE001
        db.rollback()
        print(f"[Database Warning] Could not persist detection results: {e}")
        return None


@router.get("/models", response_model=list[WeightModelInfo])
def get_available_models():
    """List available YOLO weight files (.pt) for detection."""
    return list_available_weights()


@router.post("/detect", response_model=DetectionResponse)
def detect_words_in_upload(
    file: UploadFile = File(...),
    conf: float = Query(0.25, ge=0.05, le=0.95, description="YOLO confidence threshold"),
    model: str | None = Query(None, description="Weight filename from weights directory"),
    db: Session = Depends(get_db),
):
    """Upload an image or PDF and run YOLO Khmer word detection."""
    original_name = Path(file.filename or "document.png").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext}'. Allowed: PDF, JPG, PNG.",
        )

    try:
        resolved_model_path = resolve_weight_path(model)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e

    uploads_root = Path(UPLOAD_DIR)
    uploads_root.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid4().hex[:8]}_{original_name}"
    saved_path = uploads_root / stored_name

    with saved_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    try:
        detection_data = detect_document_words(
            file_path=saved_path,
            uploads_root=uploads_root,
            original_filename=original_name,
            conf=conf,
            model_path=resolved_model_path,
        )
    except FileNotFoundError as e:
        raise HTTPException(status_code=503, detail=str(e)) from e
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e

    doc_id = _persist_detection_results(
        db=db,
        filename=original_name,
        file_path=saved_path,
        detection_data=detection_data,
    )
    detection_data["document_id"] = doc_id
    return detection_data


@router.post("/documents/{document_id}/detect", response_model=DetectionResponse)
def detect_words_for_document(
    document_id: int,
    conf: float = Query(0.25, ge=0.05, le=0.95, description="YOLO confidence threshold"),
    model: str | None = Query(None, description="Weight filename from weights directory"),
    db: Session = Depends(get_db),
):
    """Run YOLO Khmer word detection on a previously uploaded document."""
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    saved_path = Path(doc.file_path)
    if not saved_path.exists():
        raise HTTPException(status_code=404, detail="Document file is missing from storage")

    try:
        resolved_model_path = resolve_weight_path(model)
        detection_data = detect_document_words(
            file_path=saved_path,
            uploads_root=Path(UPLOAD_DIR),
            original_filename=doc.filename,
            conf=conf,
            model_path=resolved_model_path,
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except FileNotFoundError as e:
        raise HTTPException(status_code=503, detail=str(e)) from e

    _persist_detection_results(
        db=db,
        filename=doc.filename,
        file_path=saved_path,
        detection_data=detection_data,
        existing_doc=doc,
    )
    detection_data["document_id"] = doc.id
    return detection_data

