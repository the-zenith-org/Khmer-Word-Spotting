import axios from 'axios';
import type {
  DetectionResult,
  DocumentItem,
  DocumentPageData,
  ProcessingJob,
  SearchResultItem,
  WeightModelInfo,
} from '../types/type';

export const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 120000,
});

function extractErrorMessage(err: unknown, fallback: string): string {
  if (axios.isAxiosError(err)) {
    if (err.response) {
      const detail = (err.response.data as { detail?: string } | undefined)?.detail;
      return detail || `Server returned status ${err.response.status}.`;
    }
    return 'Unable to connect to the backend server. Please verify the API is running.';
  }
  if (err instanceof Error) {
    return err.message;
  }
  return fallback;
}

export async function fetchAvailableModels(): Promise<{
  models: WeightModelInfo[];
  backendOnline: boolean;
}> {
  try {
    const response = await apiClient.get<WeightModelInfo[]>('/api/models', {
      timeout: 5000,
    });
    return {
      models: Array.isArray(response.data) ? response.data : [],
      backendOnline: true,
    };
  } catch {
    return { models: [], backendOnline: false };
  }
}

export async function uploadPdfDocument(file: File): Promise<DocumentItem> {
  const formData = new FormData();
  formData.append('file', file);
  try {
    const response = await apiClient.post<DocumentItem>('/api/documents/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Failed to upload PDF document.'));
  }
}

export async function startDocumentProcessing(
  documentId: number,
  modelId: string,
  conf: number = 0.25
): Promise<ProcessingJob> {
  try {
    const response = await apiClient.post<ProcessingJob>(
      `/api/documents/${documentId}/process`,
      { model_id: modelId, conf }
    );
    return response.data;
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Failed to start document processing.'));
  }
}

export async function fetchJobStatus(jobId: number): Promise<ProcessingJob> {
  try {
    const response = await apiClient.get<ProcessingJob>(`/api/jobs/${jobId}`, {
      timeout: 8000,
    });
    return response.data;
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Failed to fetch processing job status.'));
  }
}

export async function cancelProcessingJob(jobId: number): Promise<ProcessingJob> {
  try {
    const response = await apiClient.post<ProcessingJob>(`/api/jobs/${jobId}/cancel`);
    return response.data;
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Failed to cancel processing job.'));
  }
}

export async function fetchDocuments(): Promise<DocumentItem[]> {
  try {
    const response = await apiClient.get<DocumentItem[]>('/api/documents', {
      timeout: 8000,
    });
    return Array.isArray(response.data) ? response.data : [];
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Failed to load documents.'));
  }
}

export async function fetchDocumentById(documentId: number): Promise<DocumentItem> {
  try {
    const response = await apiClient.get<DocumentItem>(`/api/documents/${documentId}`, {
      timeout: 8000,
    });
    return response.data;
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Failed to load document details.'));
  }
}

export async function deleteDocumentById(documentId: number): Promise<void> {
  try {
    await apiClient.delete(`/api/documents/${documentId}`);
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Failed to delete document.'));
  }
}

export async function searchKhmerWords(params: {
  q: string;
  documentId?: number | null;
  exact?: boolean;
  minConfidence?: number;
}): Promise<SearchResultItem[]> {
  try {
    const response = await apiClient.get<SearchResultItem[]>('/api/search', {
      params: {
        q: params.q,
        ...(params.documentId ? { document_id: params.documentId } : {}),
        ...(params.exact ? { exact: true } : {}),
        ...(params.minConfidence !== undefined
          ? { min_confidence: params.minConfidence }
          : {}),
      },
      timeout: 15000,
    });
    return Array.isArray(response.data) ? response.data : [];
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Failed to search Khmer words.'));
  }
}

const pageCache = new Map<string, DocumentPageData>();
const MAX_CACHED_PAGES = 25;

export async function fetchDocumentPage(
  documentId: number,
  pageNumber: number,
  forceRefresh: boolean = false
): Promise<DocumentPageData> {
  const cacheKey = `${documentId}:${pageNumber}`;
  const cached = pageCache.get(cacheKey);
  if (cached && !forceRefresh) {
    return cached;
  }
  if (forceRefresh) {
    pageCache.delete(cacheKey);
  }

  try {
    const response = await apiClient.get<DocumentPageData>(
      `/api/documents/${documentId}/pages/${pageNumber}`,
      { timeout: 15000 }
    );
    const data = response.data;
    const normalized: DocumentPageData = {
      ...data,
      image_url: data.image_url.startsWith('http')
        ? data.image_url
        : `${API_BASE_URL}${data.image_url}`,
    };

    if (pageCache.size >= MAX_CACHED_PAGES) {
      const oldestKey = pageCache.keys().next().value;
      if (oldestKey) pageCache.delete(oldestKey);
    }
    pageCache.set(cacheKey, normalized);
    return normalized;
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Failed to load document page.'));
  }
}

export function prefetchDocumentPage(documentId: number, pageNumber: number): void {
  const cacheKey = `${documentId}:${pageNumber}`;
  if (pageCache.has(cacheKey)) return;
  void fetchDocumentPage(documentId, pageNumber).catch(() => {
    // Ignore prefetch errors
  });
}

export async function runSpotDetection(
  file: File,
  modelId: string,
  confThreshold: number = 0.25
): Promise<DetectionResult> {
  const formData = new FormData();
  formData.append('file', file);
  try {
    const response = await apiClient.post<Omit<DetectionResult, 'selected_model_id' | 'created_at'>>(
      '/api/detect',
      formData,
      {
        params: { conf: confThreshold, model: modelId },
        headers: { 'Content-Type': 'multipart/form-data' },
      }
    );
    const data = response.data;
    return {
      ...data,
      selected_model_id: modelId,
      created_at: new Date().toISOString(),
      pages: data.pages.map((page) => ({
        ...page,
        image_url: page.image_url.startsWith('http')
          ? page.image_url
          : `${API_BASE_URL}${page.image_url}`,
      })),
    };
  } catch (err: unknown) {
    throw new Error(extractErrorMessage(err, 'Detection failed.'));
  }
}
