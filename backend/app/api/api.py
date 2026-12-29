import os
import shutil
from datetime import UTC, datetime
from pathlib import Path
from uuid import uuid4

from app.core.core import BACKEND_DIR
from app.db.db import Base, SessionLocal, engine, get_db
from app.models.model import Document, ProcessingJob, WordSpottingResult
from app.schemas.schema import (
    BBox,
    DetectionResponse,
    DocumentPageResponse,
    DocumentResponse,
    ProcessDocumentRequest,
    ProcessingJobResponse,
    SearchResultItem,
    WeightModelInfo,
    WordSpottingResultResponse,
)
from app.services.service import (
    JobCancelledError,
    detect_document_words,
    get_pdf_page_count,
    list_available_weights,
    normalize_khmer_text,
    render_pdf_page_image,
    resolve_weight_path,
)
from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import func, text, tuple_
from sqlalchemy.orm import Session

ALLOWED_EXTENSIONS = {".pdf", ".jpg", ".jpeg", ".png"}
MAX_UPLOAD_BYTES = 25 * 1024 * 1024
_cancelled_jobs: set[int] = set()

router = APIRouter()


def _ensure_schema_columns() -> None:
    """Create tables and safely add new columns if an older PostgreSQL schema already exists."""
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name != "postgresql":
        return

    alter_statements = [
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS selected_model_id VARCHAR(120)",
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS error_message TEXT",
        "ALTER TABLE word_spotting_results ADD COLUMN IF NOT EXISTS line_number INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE word_spotting_results ADD COLUMN IF NOT EXISTS word_index INTEGER NOT NULL DEFAULT 1",
        "ALTER TABLE word_spotting_results ADD COLUMN IF NOT EXISTS page_width INTEGER",
        "ALTER TABLE word_spotting_results ADD COLUMN IF NOT EXISTS page_height INTEGER",
    ]
    with engine.begin() as conn:
        for stmt in alter_statements:
            conn.execute(text(stmt))


try:
    _ensure_schema_columns()
except Exception as e:  # noqa: BLE001
    print(f"[Database Warning] Table creation skipped or deferred: {e}")

UPLOAD_DIR = str(BACKEND_DIR / "uploads")
os.makedirs(UPLOAD_DIR, exist_ok=True)


def _serialize_document(doc: Document, db: Session) -> DocumentResponse:
    word_count = (
        db.query(func.count(WordSpottingResult.id))
        .filter(WordSpottingResult.document_id == doc.id)
        .scalar()
        or 0
    )
    latest_job = (
        db.query(ProcessingJob.id)
        .filter(ProcessingJob.document_id == doc.id)
        .order_by(ProcessingJob.id.desc())
        .first()
    )
    return DocumentResponse(
        id=doc.id,
        filename=doc.filename,
        file_path=doc.file_path,
        total_pages=doc.total_pages,
        selected_model_id=doc.selected_model_id,
        status=doc.status,
        error_message=doc.error_message,
        word_count=int(word_count),
        latest_job_id=latest_job[0] if latest_job else None,
        created_at=doc.created_at,
    )


@router.get("/documents", response_model=list[DocumentResponse])
def get_documents(db: Session = Depends(get_db)):
    """List all uploaded documents with word counts and latest job IDs in O(1) queries."""
    docs = db.query(Document).order_by(Document.created_at.desc()).all()
    if not docs:
        return []

    word_counts = dict(
        db.query(WordSpottingResult.document_id, func.count(WordSpottingResult.id))
        .group_by(WordSpottingResult.document_id)
        .all()
    )
    latest_jobs = dict(
        db.query(ProcessingJob.document_id, func.max(ProcessingJob.id))
        .group_by(ProcessingJob.document_id)
        .all()
    )

    return [
        DocumentResponse(
            id=doc.id,
            filename=doc.filename,
            file_path=doc.file_path,
            total_pages=doc.total_pages,
            selected_model_id=doc.selected_model_id,
            status=doc.status,
            error_message=doc.error_message,
            word_count=int(word_counts.get(doc.id, 0)),
            latest_job_id=latest_jobs.get(doc.id),
            created_at=doc.created_at,
        )
        for doc in docs
    ]


@router.post("/documents/upload", response_model=DocumentResponse)
def upload_document(file: UploadFile = File(...), db: Session = Depends(get_db)):
    """Upload and validate a PDF or image document for Khmer recognition."""
    original_name = Path(file.filename or "document.pdf").name
    ext = Path(original_name).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext}'. Please upload a PDF, JPG, or PNG file.",
        )

    uploads_root = Path(UPLOAD_DIR)
    uploads_root.mkdir(parents=True, exist_ok=True)
    stored_name = f"{uuid4().hex[:8]}_{original_name}"
    saved_path = uploads_root / stored_name

    with saved_path.open("wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    if saved_path.stat().st_size > MAX_UPLOAD_BYTES:
        saved_path.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="File size exceeds the 25 MB limit.")

    total_pages = 1
    if ext == ".pdf":
        try:
            total_pages = get_pdf_page_count(saved_path)
        except Exception as e:
            saved_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=400,
                detail=f"Corrupted or unreadable PDF file: {e}",
            ) from e

    doc = Document(
        filename=original_name,
        file_path=str(saved_path),
        total_pages=total_pages,
        status="pending",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return _serialize_document(doc, db)


@router.get("/documents/{document_id}", response_model=DocumentResponse)
def get_document(document_id: int, db: Session = Depends(get_db)):
    """Retrieve document metadata by ID."""
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    return _serialize_document(doc, db)


@router.get("/documents/{document_id}/file")
def get_document_file(document_id: int, db: Session = Depends(get_db)):
    """Serve the original uploaded document through the CORS-enabled API."""
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    file_path = Path(doc.file_path)
    if not file_path.is_file():
        raise HTTPException(status_code=404, detail="Original document file not found")

    return FileResponse(
        file_path,
        media_type="application/pdf" if file_path.suffix.lower() == ".pdf" else None,
    )


@router.delete("/documents/{document_id}")
def delete_document(document_id: int, db: Session = Depends(get_db)):
    """Delete a document, its extracted words, jobs, and stored files."""
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    saved_path = Path(doc.file_path)
    pages_dir = Path(UPLOAD_DIR) / "pages"
    if pages_dir.exists():
        for page_img in pages_dir.glob(f"{saved_path.stem}_page_*.png"):
            page_img.unlink(missing_ok=True)
    saved_path.unlink(missing_ok=True)

    db.delete(doc)
    db.commit()
    return {"deleted": True, "document_id": document_id}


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
    return query.order_by(
        WordSpottingResult.page_number.asc(),
        WordSpottingResult.line_number.asc(),
        WordSpottingResult.word_index.asc(),
    ).all()


@router.get("/documents/{document_id}/pages/{page_number}", response_model=DocumentPageResponse)
def get_document_page(
    document_id: int,
    page_number: int,
    db: Session = Depends(get_db),
):
    """Retrieve rendered page image URL, dimensions, and recognized words for a page."""
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    saved_path = Path(doc.file_path)
    if not saved_path.exists():
        raise HTTPException(status_code=404, detail="Original document file not found")

    uploads_root = Path(UPLOAD_DIR)
    ext = saved_path.suffix.lower()

    if ext == ".pdf":
        try:
            page_img_path, width, height = render_pdf_page_image(
                file_path=saved_path,
                pages_dir=uploads_root / "pages",
                file_stem=saved_path.stem,
                page_number=page_number,
            )
            image_url = f"/uploads/{page_img_path.relative_to(uploads_root).as_posix()}"
        except ValueError as e:
            raise HTTPException(status_code=404, detail=str(e)) from e
    else:
        if page_number != 1:
            raise HTTPException(status_code=404, detail="Image documents only have 1 page")
        from PIL import Image

        with Image.open(saved_path) as img:
            width, height = img.size
        image_url = f"/uploads/{saved_path.relative_to(uploads_root).as_posix()}"

    words = (
        db.query(WordSpottingResult)
        .filter(
            WordSpottingResult.document_id == document_id,
            WordSpottingResult.page_number == page_number,
        )
        .order_by(WordSpottingResult.line_number.asc(), WordSpottingResult.word_index.asc())
        .all()
    )

    return DocumentPageResponse(
        document_id=doc.id,
        filename=doc.filename,
        page_number=page_number,
        total_pages=doc.total_pages,
        image_url=image_url,
        width=width,
        height=height,
        words=words,
    )


def _build_line_context_map(
    db: Session,
    keys: set[tuple[int, int, int]],
) -> dict[tuple[int, int, int], str]:
    """Fetch surrounding line text for all matched (document_id, page_number, line_number) in one query."""
    if not keys:
        return {}

    rows = (
        db.query(
            WordSpottingResult.document_id,
            WordSpottingResult.page_number,
            WordSpottingResult.line_number,
            WordSpottingResult.recognized_text,
        )
        .filter(
            tuple_(
                WordSpottingResult.document_id,
                WordSpottingResult.page_number,
                WordSpottingResult.line_number,
            ).in_(list(keys))
        )
        .order_by(
            WordSpottingResult.document_id.asc(),
            WordSpottingResult.page_number.asc(),
            WordSpottingResult.line_number.asc(),
            WordSpottingResult.word_index.asc(),
        )
        .all()
    )

    grouped: dict[tuple[int, int, int], list[str]] = {}
    for doc_id, page_num, line_num, text_val in rows:
        if text_val:
            grouped.setdefault((doc_id, page_num, line_num), []).append(text_val)

    return {k: " ".join(words) for k, words in grouped.items()}


def _find_phrase_matches(
    base_query, query: str, exact: bool
) -> list[tuple[Document, list[WordSpottingResult], str]]:
    """Find a query in the joined text of each line, ignoring spaces."""
    needle = "".join(query.split()).casefold()
    if len(needle) < 2:
        return []

    # shortcut: reads every word of the searched documents, add a line-text index past a few hundred pages
    rows = (
        base_query.with_entities(
            WordSpottingResult.id,
            WordSpottingResult.document_id,
            WordSpottingResult.page_number,
            WordSpottingResult.line_number,
            WordSpottingResult.normalized_text,
            WordSpottingResult.recognized_text,
        )
        .order_by(
            Document.created_at.desc(),
            WordSpottingResult.document_id,
            WordSpottingResult.page_number,
            WordSpottingResult.line_number,
            WordSpottingResult.word_index,
        )
        .all()
    )
    lines: dict[tuple[int, int, int], list] = {}
    for row in rows:
        lines.setdefault((row[1], row[2], row[3]), []).append(row)

    spans: list[tuple[list[int], str]] = []
    for line in lines.values():
        texts = ["".join((r[4] or normalize_khmer_text(r[5])).split()).casefold() for r in line]
        joined = "".join(texts)
        at = joined.find(needle)
        if at < 0:
            continue
        starts = [0]
        for part in texts:
            starts.append(starts[-1] + len(part))
        while at >= 0:
            end = at + len(needle)
            hit = [i for i in range(len(line)) if starts[i] < end and starts[i + 1] > at]
            whole = at in starts and end in starts
            if whole or not exact:
                spans.append(([line[i][0] for i in hit], " ".join(r[5] for r in line)))
            at = joined.find(needle, end)

    ids = [i for hit, _ in spans for i in hit]
    found = {}
    for start in range(0, len(ids), 500):
        for word, doc in base_query.filter(WordSpottingResult.id.in_(ids[start : start + 500])).all():
            found[word.id] = (word, doc)
    return [(found[hit[0]][1], [found[i][0] for i in hit], text) for hit, text in spans]


@router.get("/search", response_model=list[SearchResultItem])
def search_keywords(
    q: str = Query(..., description="Khmer keyword or phrase to search for"),
    min_confidence: float = Query(0.0, ge=0.0, le=1.0, description="Minimum confidence threshold"),
    document_id: int | None = Query(None, description="Optional document filter"),
    exact: bool = Query(False, description="Exact word match"),
    db: Session = Depends(get_db),
):
    """Search extracted Khmer words and phrases already stored in the database."""
    normalized_q = normalize_khmer_text(q)
    if not normalized_q:
        return []

    base_query = (
        db.query(WordSpottingResult, Document)
        .join(Document, WordSpottingResult.document_id == Document.id)
        .filter(WordSpottingResult.confidence_score >= min_confidence)
    )
    if document_id is not None:
        base_query = base_query.filter(WordSpottingResult.document_id == document_id)

    if exact:
        word_query = base_query.filter(
            (WordSpottingResult.normalized_text == normalized_q)
            | (WordSpottingResult.recognized_text == q.strip())
        )
    else:
        word_query = base_query.filter(
            (WordSpottingResult.normalized_text.ilike(f"%{normalized_q}%"))
            | (WordSpottingResult.recognized_text.ilike(f"%{q.strip()}%"))
        )

    results = word_query.order_by(
        Document.created_at.desc(),
        WordSpottingResult.page_number.asc(),
        WordSpottingResult.line_number.asc(),
        WordSpottingResult.word_index.asc(),
    ).all()

    unique_keys = {(doc.id, word.page_number, word.line_number) for word, doc in results}
    line_cache = _build_line_context_map(db, unique_keys)
    output: list[SearchResultItem] = []

    for word, doc in results:
        key = (doc.id, word.page_number, word.line_number)
        output.append(
            SearchResultItem(
                word_id=word.id,
                document_id=doc.id,
                filename=doc.filename,
                page_number=word.page_number,
                line_number=word.line_number,
                bbox=BBox(
                    x1=word.bbox_x1,
                    y1=word.bbox_y1,
                    x2=word.bbox_x2,
                    y2=word.bbox_y2,
                ),
                page_width=word.page_width,
                page_height=word.page_height,
                recognized_text=word.recognized_text,
                surrounding_text=line_cache.get(key, ""),
                confidence_score=word.confidence_score,
            )
        )

    # Khmer is typed without spaces, so also match text that runs across several boxes on a line
    seen = {(item.word_id,) for item in output}
    for doc, line_words, line_text in _find_phrase_matches(base_query, normalized_q, exact):
        span = tuple(w.id for w in line_words)
        if span in seen:
            continue
        seen.add(span)
        first_w = line_words[0]
        output.append(
            SearchResultItem(
                word_id=first_w.id,
                document_id=doc.id,
                filename=doc.filename,
                page_number=first_w.page_number,
                line_number=first_w.line_number,
                bbox=BBox(
                    x1=min(w.bbox_x1 for w in line_words),
                    y1=min(w.bbox_y1 for w in line_words),
                    x2=max(w.bbox_x2 for w in line_words),
                    y2=max(w.bbox_y2 for w in line_words),
                ),
                page_width=first_w.page_width,
                page_height=first_w.page_height,
                recognized_text=" ".join(w.recognized_text for w in line_words),
                surrounding_text=line_text,
                confidence_score=min(w.confidence_score for w in line_words),
            )
        )

    return output


def _persist_detection_results(
    db: Session,
    filename: str,
    file_path: Path,
    detection_data: dict,
    existing_doc: Document | None = None,
    model_id: str | None = None,
) -> int | None:
    """Persist detected & recognized words to PostgreSQL; returns document_id or None if DB offline."""
    try:
        if existing_doc is None:
            doc = Document(
                filename=filename,
                file_path=str(file_path),
                total_pages=detection_data["total_pages"],
                selected_model_id=model_id,
                status="completed",
                error_message=None,
            )
            db.add(doc)
            db.flush()
        else:
            doc = existing_doc
            doc.total_pages = detection_data["total_pages"]
            if model_id:
                doc.selected_model_id = model_id
            doc.status = "completed"
            doc.error_message = None
            db.query(WordSpottingResult).filter(
                WordSpottingResult.document_id == doc.id
            ).delete()

        word_rows: list[WordSpottingResult] = []
        for page in detection_data["pages"]:
            for word in page["words"]:
                rec_text = word.get("recognized_text") or word.get("label", "khmer_word")
                norm_text = word.get("normalized_text") or normalize_khmer_text(rec_text)
                word_rows.append(
                    WordSpottingResult(
                        document_id=doc.id,
                        page_number=page["page_number"],
                        line_number=word.get("line_number", 1),
                        word_index=word.get("word_index", 1),
                        bbox_x1=word["bbox_x1"],
                        bbox_y1=word["bbox_y1"],
                        bbox_x2=word["bbox_x2"],
                        bbox_y2=word["bbox_y2"],
                        page_width=page.get("width"),
                        page_height=page.get("height"),
                        recognized_text=rec_text[:255],
                        normalized_text=norm_text[:255],
                        confidence_score=word["confidence_score"],
                    )
                )

        if word_rows:
            db.add_all(word_rows)

        db.commit()
        return doc.id
    except Exception as e:  # noqa: BLE001
        db.rollback()
        print(f"[Database Warning] Could not persist detection results: {e}")
        return None


def _run_processing_job(job_id: int, document_id: int, model_id: str, conf: float) -> None:
    """Background worker that processes a PDF, extracts/recognizes Khmer words, and updates job status."""
    db = SessionLocal()
    try:
        job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
        doc = db.query(Document).filter(Document.id == document_id).first()
        if not job or not doc:
            return

        def update_progress(stage: str, progress: int, current_page: int, total_pages: int) -> None:
            if job_id in _cancelled_jobs:
                raise JobCancelledError("Processing cancelled by user.")
            job.processing_stage = stage
            job.progress = progress
            job.current_page = current_page
            job.total_pages = total_pages
            db.commit()

        resolved_model_path = resolve_weight_path(model_id)
        detection_data = detect_document_words(
            file_path=Path(doc.file_path),
            uploads_root=Path(UPLOAD_DIR),
            original_filename=doc.filename,
            conf=conf,
            model_path=resolved_model_path,
            on_progress=update_progress,
            should_cancel=lambda: job_id in _cancelled_jobs,
        )

        if job_id in _cancelled_jobs:
            raise JobCancelledError("Processing cancelled by user.")

        update_progress("Database Storage", 92, doc.total_pages, detection_data["total_pages"])
        _persist_detection_results(
            db=db,
            filename=doc.filename,
            file_path=Path(doc.file_path),
            detection_data=detection_data,
            existing_doc=doc,
            model_id=model_id,
        )

        job.job_status = "completed"
        job.processing_stage = "Processing Completed"
        job.progress = 100
        job.current_page = detection_data["total_pages"]
        job.total_pages = detection_data["total_pages"]
        job.completed_at = datetime.now(UTC)
        db.commit()
    except JobCancelledError:
        db.rollback()
        job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
        doc = db.query(Document).filter(Document.id == document_id).first()
        if job:
            job.job_status = "cancelled"
            job.processing_stage = "Cancelled"
            job.completed_at = datetime.now(UTC)
        if doc:
            doc.status = "cancelled"
        db.commit()
    except Exception as e:  # noqa: BLE001
        db.rollback()
        job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
        doc = db.query(Document).filter(Document.id == document_id).first()
        if job:
            job.job_status = "failed"
            job.error_message = str(e)
            job.completed_at = datetime.now(UTC)
        if doc:
            doc.status = "failed"
            doc.error_message = str(e)
        db.commit()
    finally:
        _cancelled_jobs.discard(job_id)
        db.close()


@router.post("/documents/{document_id}/process", response_model=ProcessingJobResponse)
def start_document_processing(
    document_id: int,
    payload: ProcessDocumentRequest,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    """Queue asynchronous PDF detection, Khmer text recognition, and DB indexing."""
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    if not Path(doc.file_path).exists():
        raise HTTPException(status_code=404, detail="Document file is missing from storage")

    try:
        resolve_weight_path(payload.model_id)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except FileNotFoundError as e:
        raise HTTPException(status_code=404, detail=str(e)) from e

    doc.status = "processing"
    doc.selected_model_id = payload.model_id
    doc.error_message = None

    job = ProcessingJob(
        document_id=doc.id,
        model_id=payload.model_id,
        job_status="processing",
        processing_stage="PDF Upload",
        progress=5,
        current_page=0,
        total_pages=doc.total_pages,
        started_at=datetime.now(UTC),
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    background_tasks.add_task(
        _run_processing_job,
        job.id,
        doc.id,
        payload.model_id,
        payload.conf,
    )

    return ProcessingJobResponse(
        id=job.id,
        document_id=job.document_id,
        document_name=doc.filename,
        model_id=job.model_id,
        job_status=job.job_status,
        processing_stage=job.processing_stage,
        progress=job.progress,
        current_page=job.current_page,
        total_pages=job.total_pages,
        started_at=job.started_at,
        completed_at=job.completed_at,
        error_message=job.error_message,
    )


@router.get("/jobs/{job_id}", response_model=ProcessingJobResponse)
def get_job_status(job_id: int, db: Session = Depends(get_db)):
    """Check the live status and progress of a background processing job."""
    job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Processing job not found")
    doc = db.query(Document).filter(Document.id == job.document_id).first()
    return ProcessingJobResponse(
        id=job.id,
        document_id=job.document_id,
        document_name=doc.filename if doc else "",
        model_id=job.model_id,
        job_status=job.job_status,
        processing_stage=job.processing_stage,
        progress=job.progress,
        current_page=job.current_page,
        total_pages=job.total_pages,
        started_at=job.started_at,
        completed_at=job.completed_at,
        error_message=job.error_message,
    )


@router.post("/jobs/{job_id}/cancel", response_model=ProcessingJobResponse)
def cancel_processing_job(job_id: int, db: Session = Depends(get_db)):
    """Request cancellation of an active background processing job."""
    job = db.query(ProcessingJob).filter(ProcessingJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Processing job not found")

    doc = db.query(Document).filter(Document.id == job.document_id).first()
    if job.job_status in {"queued", "processing"}:
        _cancelled_jobs.add(job_id)
        job.job_status = "cancelled"
        job.processing_stage = "Cancelled"
        job.completed_at = datetime.now(UTC)
        if doc:
            doc.status = "cancelled"
        db.commit()
        db.refresh(job)

    return ProcessingJobResponse(
        id=job.id,
        document_id=job.document_id,
        document_name=doc.filename if doc else "",
        model_id=job.model_id,
        job_status=job.job_status,
        processing_stage=job.processing_stage,
        progress=job.progress,
        current_page=job.current_page,
        total_pages=job.total_pages,
        started_at=job.started_at,
        completed_at=job.completed_at,
        error_message=job.error_message,
    )


@router.get("/documents/{document_id}/job", response_model=ProcessingJobResponse)
def get_latest_document_job(document_id: int, db: Session = Depends(get_db)):
    """Get the latest processing job for a document."""
    job = (
        db.query(ProcessingJob)
        .filter(ProcessingJob.document_id == document_id)
        .order_by(ProcessingJob.id.desc())
        .first()
    )
    if not job:
        raise HTTPException(status_code=404, detail="No processing job found for this document")
    doc = db.query(Document).filter(Document.id == document_id).first()
    return ProcessingJobResponse(
        id=job.id,
        document_id=job.document_id,
        document_name=doc.filename if doc else "",
        model_id=job.model_id,
        job_status=job.job_status,
        processing_stage=job.processing_stage,
        progress=job.progress,
        current_page=job.current_page,
        total_pages=job.total_pages,
        started_at=job.started_at,
        completed_at=job.completed_at,
        error_message=job.error_message,
    )


@router.get("/models", response_model=list[WeightModelInfo])
def get_available_models():
    """List available trained YOLO detection models."""
    return list_available_weights()


@router.post("/detect", response_model=DetectionResponse)
def detect_words_in_upload(
    file: UploadFile = File(...),
    conf: float = Query(0.25, ge=0.05, le=0.95, description="YOLO confidence threshold"),
    model: str | None = Query(None, description="Model ID or weight filename"),
    db: Session = Depends(get_db),
):
    """Upload an image or PDF and run synchronous YOLO detection + CRNN recognition."""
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
        model_id=model,
    )
    detection_data["document_id"] = doc_id
    return detection_data


@router.post("/documents/{document_id}/detect", response_model=DetectionResponse)
def detect_words_for_document(
    document_id: int,
    conf: float = Query(0.25, ge=0.05, le=0.95, description="YOLO confidence threshold"),
    model: str | None = Query(None, description="Model ID or weight filename"),
    db: Session = Depends(get_db),
):
    """Run synchronous YOLO detection + CRNN recognition on a previously uploaded document."""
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
        model_id=model,
    )
    detection_data["document_id"] = doc.id
    return detection_data
