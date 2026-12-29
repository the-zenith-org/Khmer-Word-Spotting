const MODEL_LABELS: Record<string, string> = {
  khmer_word_det: 'YOLOv8l',
  khmer_word_det_v2_words: 'YOLOv8l v2',
  khmer_word_det_yolo11: 'YOLO11',
  khmer_word_det_yolo26: 'YOLO26l',
  khmer_word_det_yolo26_words: 'YOLO26l words',
};

export function formatModelLabel(modelId?: string | null): string {
  if (!modelId) return '—';
  return MODEL_LABELS[modelId] ?? modelId;
}

export function formatWordCount(count: number): string {
  return count.toLocaleString();
}
