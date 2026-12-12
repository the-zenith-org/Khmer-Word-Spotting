import re
import unicodedata
from pathlib import Path

_KHMER_CHAR_RE = re.compile(r"[\u1780-\u17FF]")
_DIGIT_OR_SYMBOL_RE = re.compile(r"[0-9០-៩.,:;!?()\[\]{}/\\\-_+=@#$%^&*\"']")

_lexicon_cache: tuple[str, set[str], dict[int, list[str]]] | None = None


def normalize_khmer(text: str) -> str:
    """Strip zero-width characters and apply NFC normalization."""
    cleaned = re.sub(r"[\u200b\u200c\u200d\ufeff]", "", text.strip())
    return unicodedata.normalize("NFC", cleaned)


def _levenshtein_bounded(a: str, b: str, max_dist: int) -> int:
    """Compute Levenshtein edit distance with early exit if > max_dist."""
    if a == b:
        return 0
    la, lb = len(a), len(b)
    if abs(la - lb) > max_dist:
        return max_dist + 1

    prev = list(range(lb + 1))
    for i, ca in enumerate(a, start=1):
        curr = [i] + [0] * lb
        row_min = i
        for j, cb in enumerate(b, start=1):
            cost = 0 if ca == cb else 1
            val = min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost)
            curr[j] = val
            if val < row_min:
                row_min = val
        if row_min > max_dist:
            return max_dist + 1
        prev = curr
    return prev[lb]


def load_lexicon(lexicon_path: str | Path) -> tuple[set[str], dict[int, list[str]]]:
    """Load and cache a Khmer lexicon file into an exact set and length-indexed buckets."""
    global _lexicon_cache

    resolved = Path(lexicon_path)
    path_key = str(resolved)
    if _lexicon_cache is not None and _lexicon_cache[0] == path_key:
        return _lexicon_cache[1], _lexicon_cache[2]

    exact_set: set[str] = set()
    buckets: dict[int, list[str]] = {}

    if resolved.exists():
        for raw_line in resolved.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#"):
                continue
            word = normalize_khmer(line)
            if word and word not in exact_set:
                exact_set.add(word)
                buckets.setdefault(len(word), []).append(word)

    _lexicon_cache = (path_key, exact_set, buckets)
    return exact_set, buckets


def correct_khmer_word(word: str, lexicon_path: str | Path | None = None) -> str:
    """Apply conservative Khmer lexicon correction for near-miss OCR predictions."""
    normalized = normalize_khmer(word)
    if not normalized or len(normalized) <= 2 or not lexicon_path:
        return normalized

    if _DIGIT_OR_SYMBOL_RE.search(normalized) or not _KHMER_CHAR_RE.search(normalized):
        return normalized

    exact_set, buckets = load_lexicon(lexicon_path)
    if not exact_set or normalized in exact_set:
        return normalized

    w_len = len(normalized)
    max_edits = 1 if w_len <= 6 else 2

    best_word: str | None = None
    best_dist = max_edits + 1
    tie = False

    for target_len in range(max(1, w_len - 1), w_len + 2):
        for candidate in buckets.get(target_len, ()):
            dist = _levenshtein_bounded(normalized, candidate, max_edits)
            if dist < best_dist:
                best_dist = dist
                best_word = candidate
                tie = False
            elif dist == best_dist and dist <= max_edits:
                tie = True

    if best_word is not None and not tie and best_dist <= max_edits:
        return best_word
    return normalized
