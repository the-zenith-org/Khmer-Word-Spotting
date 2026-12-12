from datetime import datetime

from app.db.db import Base
from sqlalchemy import Column, DateTime, Float, ForeignKey, Index, Integer, String, Text
from sqlalchemy.orm import relationship


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String(255), nullable=False)
    file_path = Column(String(512), nullable=False)
    total_pages = Column(Integer, default=1)
    selected_model_id = Column(String(120), nullable=True)
    status = Column(String(50), default="pending", index=True)  # pending, processing, completed, failed
    error_message = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    words = relationship("WordSpottingResult", back_populates="document", cascade="all, delete-orphan")
    jobs = relationship("ProcessingJob", back_populates="document", cascade="all, delete-orphan")


class WordSpottingResult(Base):
    __tablename__ = "word_spotting_results"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    page_number = Column(Integer, nullable=False, default=1)
    line_number = Column(Integer, nullable=False, default=1, index=True)
    word_index = Column(Integer, nullable=False, default=1)

    # Bounding box coordinates in pixels relative to (page_width, page_height)
    bbox_x1 = Column(Float, nullable=False)
    bbox_y1 = Column(Float, nullable=False)
    bbox_x2 = Column(Float, nullable=False)
    bbox_y2 = Column(Float, nullable=False)
    page_width = Column(Integer, nullable=True)
    page_height = Column(Integer, nullable=True)

    recognized_text = Column(String(255), nullable=False, index=True)
    normalized_text = Column(String(255), nullable=True, index=True)
    confidence_score = Column(Float, nullable=False, default=1.0)
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    document = relationship("Document", back_populates="words")

    __table_args__ = (
        Index("idx_doc_page", "document_id", "page_number"),
        Index("idx_doc_page_line", "document_id", "page_number", "line_number"),
        Index("idx_recognized_text", "recognized_text"),
        Index("idx_normalized_text", "normalized_text"),
    )


class ProcessingJob(Base):
    __tablename__ = "processing_jobs"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False, index=True)
    model_id = Column(String(120), nullable=False)
    job_status = Column(String(50), nullable=False, default="queued", index=True)
    processing_stage = Column(String(100), nullable=False, default="PDF Upload")
    progress = Column(Integer, nullable=False, default=0)
    current_page = Column(Integer, nullable=False, default=0)
    total_pages = Column(Integer, nullable=False, default=1)
    started_at = Column(DateTime, default=datetime.utcnow)
    completed_at = Column(DateTime, nullable=True)
    error_message = Column(Text, nullable=True)

    document = relationship("Document", back_populates="jobs")


