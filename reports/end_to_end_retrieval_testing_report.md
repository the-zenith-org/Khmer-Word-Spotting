# End-to-End Retrieval Testing and Performance Report

**Project:** Khmer Word Spotting (KWS AI)  
**Test date:** December 13, 2026  

## Executive Summary

The local end-to-end retrieval workflow completed successfully for all four selectable YOLO models on the same eight-page scanned PDF. For each model, the test exercised background processing, YOLO word detection, CRNN Khmer recognition, database indexing, exact search, and page/line detail loading.

All four jobs completed, each model returned exact-search results for a query derived from its recognized text, and every result's page image loaded with HTTP 200. The warm processing time ranged from **13.0 s** for YOLOv8l v2 to **18.6 s** for YOLO26l under their respective catalog inference configurations.

This verifies integration and retrieval consistency, but not recognition accuracy: the test PDF has no embedded text or labeled ground truth.

## Test Environment and Configuration

- **Operating system:** Windows
- **Runtime:** Local Python backend; Docker was not used
- **Database:** Isolated temporary SQLite database for the test; the existing local database was not changed
- **Hardware:** CPU inference; CUDA was unavailable
- **Input document:** `testingpdf.pdf`, eight scanned pages
- **Detectors:** YOLOv8l v1, YOLOv8l v2, YOLO11, and YOLO26l
- **Recognition model:** CRNN checkpoint at `recognition/khmer_rec_crnn/weights/best.pt`
- **Model inference configurations:** YOLOv8l v1/v2 use 640-pixel input and max 300 detections; YOLO11 uses 1024 pixels and max 300; YOLO26l uses 1024 pixels and max 1,000
- **CRNN batch size:** 32

Each selectable detector now receives the image-size and detection-limit settings listed in the model catalog. This matters because the earlier runtime used Ultralytics' 640-pixel default and a 300-detection cap even for YOLO26. The report-aligned settings are applied in [`service.py`](../backend/app/services/service.py).

## Test Procedure

1. Uploaded the scanned PDF through the document upload endpoint.
2. Started two processing runs for each model: an initial run and a repeat with that detector already loaded.
3. Verified that all four background jobs completed and recorded each model's indexed-word count and Khmer-text output.
4. For each model, chose a normalized word produced by the recognizer and ran ten exact searches scoped to the test document.
5. Opened a search result's page and line detail, then requested its page image.
6. Deleted the temporary test document and its generated files.

The PDF was uploaded once to an isolated temporary SQLite database. The same document was reprocessed sequentially by each model; each model's search and page-detail checks were completed before the next run replaced its indexed results. The backend tests also passed: **12 passed**, with four existing Pydantic deprecation warnings. A focused regression test checks that each model sends its catalog inference settings to YOLO; see [`test_main.py`](../backend/tests/test_main.py).

## Results

| Model | Input / max detections | First processing run | Warm repeat | Indexed words |
|---|---:|---:|---:|---:|
| YOLOv8l v1 (`khmer_word_det`) | 640 / 300 | 22.764 s | 13.248 s | 1,989 |
| YOLOv8l v2 (`khmer_word_det_v2_words`) | 640 / 300 | 12.991 s | 13.042 s | 1,993 |
| YOLO11 (`khmer_word_det_yolo11`) | 1024 / 300 | 17.104 s | 16.638 s | 1,971 |
| YOLO26l (`khmer_word_det_yolo26`) | 1024 / 1,000 | 19.053 s | 18.627 s | 2,584 |

| Model | Outputs containing Khmer characters | Exact-search hits | Search median / p95 | Detail page / line | Image |
|---|---:|---:|---:|---|---:|
| YOLOv8l v1 | 1,946 | 11 | 5.508 / 10.744 ms | 2 / 8 | HTTP 200 |
| YOLOv8l v2 | 1,941 | 7 | 6.332 / 7.329 ms | 2 / 23 | HTTP 200 |
| YOLO11 | 1,913 | 4 | 5.095 / 6.057 ms | 6 / 2 | HTTP 200 |
| YOLO26l | 2,482 | 16 | 7.682 / 10.799 ms | 2 / 8 | HTTP 200 |

PDF upload took **0.232 s** and the document contained eight pages. Each search-latency measurement is based on ten requests for that model's own recognized query. The detail endpoint returned an image successfully for all four models.

The processing numbers are wall-clock times for one initial run and one warm repeat per model in the same process. The first YOLOv8l v1 run also paid the initial runtime/CRNN initialization cost; subsequent models reused the loaded CRNN. The warm-repeat column is the more useful single-run comparison, but it is not a multi-run statistical benchmark.

## Performance Profile and Tuning

For the warm repeat, YOLO prediction and recognition-stage timings were:

| Model | YOLO stage | Recognition stage |
|---|---:|---:|
| YOLOv8l v1 | 3.058 s | 9.341 s |
| YOLOv8l v2 | 3.114 s | 8.992 s |
| YOLO11 | 5.426 s | 10.370 s |
| YOLO26l | 5.184 s | 12.034 s |

The recognition stage includes crop preparation and batching, not only neural-network execution. The measured search requests were much faster than document processing.

The warm-repeat processing time was lowest for YOLOv8l v2 in this single document test. This is a speed observation only: the models use different inference sizes and detection limits, and this scanned PDF has no labels to compare their accuracy.

Exploratory speed trials were performed during the earlier 640-pixel smoke run. They are not the final YOLO26 configuration and should not be compared directly with the report-aligned 1024-pixel results:

| Trial | Observed result | Decision |
|---|---|---|
| PyTorch CPU threads: 8 to 1 | About 17.23 s vs. 17.17 s per eight-page run; no meaningful gain | Not adopted |
| YOLO page batch: 4 to 8 | About 17.23 s vs. 17.80 s; OCR output unchanged | Not adopted |
| CRNN batch: 32 to 16 | About 5% faster, but 38 of 1,995 recognized strings changed | Not adopted without ground-truth validation |
| CRNN batch: 32 to 64 | Slower, with 46 recognized strings changed | Not adopted |

The production CRNN batch size remains **32**. Although the smaller batch was faster in the exploratory run, the available PDF has no labels to determine whether the changed text was more or less accurate. No speed/accuracy tradeoff was kept without a way to validate it.

## Limitations

- The scanned PDF contains no embedded text, and no matching word-level ground-truth labels were available. Therefore, this test does **not** establish OCR accuracy, CER/WER, detector precision/recall, or mAP.
- The outputs containing Khmer characters are not necessarily correct recognitions. Their counts and exact-search hit counts must not be interpreted as model accuracy or as a basis for ranking detector quality.
- Results come from one eight-page document and CPU-only inference; performance may differ on other documents or GPU hardware.
- Search timings were measured through the local FastAPI test client, not from a remote browser/network session.
- The screenshots document the UI flow; the model-selection screenshot shows the four available models with YOLO26l selected. The remaining screenshots show the application UI and are not separate screenshots of every model's output.

## Web Application Screenshots

The following figures use the original screenshots in the repository's `image/` folder. Keep that folder in place when converting this Markdown file to PDF so the relative image links resolve.

### Figure 1. KWS AI home page

![KWS AI home page](../image/Screenshot%202026-12-13%20202610.png)

### Figure 2. PDF upload and detector model selection

![PDF upload and model selection](../image/Screenshot%202026-12-13%20202708.png)

### Figure 3. Processing completed for all eight pages

![Processing progress](../image/Screenshot%202026-12-13%20202810.png)

### Figure 4. Indexed document in My Documents

![Indexed document summary](../image/Screenshot%202026-12-13%20202826.png)

### Figure 5. Khmer search results with page and line references

![Search results](../image/Screenshot%202026-12-13%20202905.png)

### Figure 6. Page detail with the matching line highlighted

![Page detail and highlighted match](../image/Screenshot%202026-12-13%20202919.png)

## Conclusion

The local upload-to-retrieval path completed successfully for all four selectable YOLO models. Each model produced indexed output, returned exact-search results, and loaded its page-detail image. YOLOv8l v2 had the shortest warm processing time on this one document; this is not an accuracy ranking. A labeled Khmer validation set is needed to compare recognition quality, and a broader corpus is needed before choosing a general-purpose fastest model.
