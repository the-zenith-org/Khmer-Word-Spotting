from datetime import datetime

from pydantic import BaseModel


# Bounding box schema
class BBox(BaseModel):
    x1: float
    y1: float
    x2: float
    y2: float

# Word spotting schemas
class WordSpottingResultBase(BaseModel):
    page_number: int
    bbox_x1: float
    bbox_y1: float
    bbox_x2: float
    bbox_y2: float
    recognized_text: str
    normalized_text: str | None = None
    confidence_score: float

class WordSpottingResultCreate(WordSpottingResultBase):
    document_id: int

class WordSpottingResultResponse(WordSpottingResultBase):
    id: int
    document_id: int
    created_at: datetime

    class Config:
        from_attributes = True

# Document schemas
class DocumentBase(BaseModel):
    filename: str

class DocumentCreate(DocumentBase):
    file_path: str
    total_pages: int | None = 1

class DocumentResponse(DocumentBase):
    id: int
    file_path: str
    total_pages: int
    status: str
    created_at: datetime

    class Config:
        from_attributes = True

# Search schemas
class SearchQuery(BaseModel):
    query: str
    min_confidence: float | None = 0.5
    document_id: int | None = None
    page_number: int | None = None

class SearchResultItem(BaseModel):
    document_id: int
    filename: str
    page_number: int
    bbox: BBox
    recognized_text: str
    confidence_score: float


class DetectedWordBox(BaseModel):
    id: int
    bbox_x1: float
    bbox_y1: float
    bbox_x2: float
    bbox_y2: float
    confidence_score: float
    label: str = "word"


class DetectedPageResult(BaseModel):
    page_number: int
    image_url: str
    width: int
    height: int
    words: list[DetectedWordBox]


class DetectionResponse(BaseModel):
    document_id: int | None = None
    document_name: str
    file_type: str
    total_pages: int
    total_detections: int
    duration_seconds: float
    model_name: str
    pages: list[DetectedPageResult]


class WeightModelInfo(BaseModel):
    name: str
    size_mb: float
    is_default: bool

