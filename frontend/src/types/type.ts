export interface BBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface WordSpottingResult {
  id: number;
  document_id: number;
  page_number: number;
  line_number: number;
  word_index: number;
  bbox_x1: number;
  bbox_y1: number;
  bbox_x2: number;
  bbox_y2: number;
  page_width?: number | null;
  page_height?: number | null;
  recognized_text: string;
  normalized_text?: string | null;
  confidence_score: number;
  created_at?: string;
}

export interface DocumentItem {
  id: number;
  filename: string;
  file_path: string;
  total_pages: number;
  selected_model_id?: string | null;
  status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
  error_message?: string | null;
  word_count: number;
  latest_job_id?: number | null;
  created_at: string;
}

export interface SearchResultItem {
  word_id?: number | null;
  document_id: number;
  filename: string;
  page_number: number;
  line_number: number;
  bbox: BBox;
  page_width?: number | null;
  page_height?: number | null;
  recognized_text: string;
  surrounding_text: string;
  confidence_score: number;
}

export interface WeightModelInfo {
  id: string;
  name: string;
  description: string;
  size_mb: number;
  is_default: boolean;
}

export interface ProcessingJob {
  id: number;
  document_id: number;
  document_name: string;
  model_id: string;
  job_status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  processing_stage: string;
  progress: number;
  current_page: number;
  total_pages: number;
  started_at: string;
  completed_at?: string | null;
  error_message?: string | null;
}

export interface DocumentPageData {
  document_id: number;
  filename: string;
  page_number: number;
  total_pages: number;
  image_url: string;
  width: number;
  height: number;
  words: WordSpottingResult[];
}

export interface DetectedSpotBox {
  id: number;
  line_number: number;
  word_index: number;
  bbox_x1: number;
  bbox_y1: number;
  bbox_x2: number;
  bbox_y2: number;
  confidence_score: number;
  label: string;
  recognized_text: string;
  normalized_text: string;
}

export interface DetectedPageResult {
  page_number: number;
  image_url: string;
  width: number;
  height: number;
  words: DetectedSpotBox[];
}

export interface DetectionResult {
  document_id: number | null;
  document_name: string;
  file_type: string;
  total_pages: number;
  total_detections: number;
  duration_seconds: number;
  model_name: string;
  selected_model_id: string;
  original_preview_url?: string;
  pages: DetectedPageResult[];
  created_at: string;
}
