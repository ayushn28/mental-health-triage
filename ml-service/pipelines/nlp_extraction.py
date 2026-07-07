"""
pipelines/nlp_extraction.py

NLP pipeline that converts a raw counselor session note into structured
clinical features used downstream by the severity classifier and CRF tracker.

Implementation notes:
  - Emotion scoring: lexicon-based weighted keyword approach (no ANN/CNN).
    Swap in a fine-tuned DistilBERT by replacing `score_emotions()` with a
    HuggingFace pipeline call — the rest of the code is unchanged.
  - spaCy NER is used when available (en_core_web_sm); falls back to regex
    entity extraction when the model is not installed.
  - Install spaCy model locally with:
      python -m spacy download en_core_web_sm
"""

import re
import math
import logging
from typing import Optional

logger = logging.getLogger(__name__)

# ── Try to load spaCy (optional) ──────────────────────────────────────────────
try:
    import spacy
    _nlp = spacy.load("en_core_web_sm")
    SPACY_AVAILABLE = True
    logger.info("spaCy en_core_web_sm loaded.")
except (ImportError, OSError):
    _nlp = None
    SPACY_AVAILABLE = False
    logger.warning("spaCy model not found — falling back to regex NER.")


# ─── Clinical Lexicons ────────────────────────────────────────────────────────

EMOTION_LEXICON: dict[str, dict[str, float]] = {
    "sadness": {
        "sad": 0.8, "depressed": 0.95, "hopeless": 0.9, "worthless": 0.85,
        "empty": 0.75, "grief": 0.8, "lonely": 0.7, "miserable": 0.85,
        "unhappy": 0.65, "tearful": 0.7, "crying": 0.75, "heartbroken": 0.8,
        "devastated": 0.9, "sorrowful": 0.8, "melancholy": 0.7,
    },
    "fear": {
        "afraid": 0.8, "scared": 0.8, "anxious": 0.85, "panic": 0.9,
        "terrified": 0.95, "nervous": 0.6, "worried": 0.7, "dread": 0.85,
        "phobia": 0.8, "uneasy": 0.6, "apprehensive": 0.7, "tense": 0.6,
        "overwhelmed": 0.75, "paranoid": 0.85,
    },
    "anger": {
        "angry": 0.85, "furious": 0.9, "rage": 0.95, "frustrated": 0.7,
        "irritable": 0.65, "hostile": 0.8, "resentful": 0.75, "bitter": 0.7,
        "agitated": 0.7, "outraged": 0.9, "violent": 0.9,
    },
    "joy": {
        "happy": 0.8, "joyful": 0.85, "excited": 0.75, "grateful": 0.7,
        "hopeful": 0.65, "positive": 0.6, "confident": 0.65, "calm": 0.5,
        "content": 0.6, "peaceful": 0.55, "optimistic": 0.7,
    },
    "disgust": {
        "disgusted": 0.85, "repulsed": 0.8, "revolted": 0.8,
        "sick": 0.5, "nauseated": 0.6, "hate": 0.75, "loathe": 0.8,
    },
    "surprise": {
        "shocked": 0.75, "stunned": 0.8, "astonished": 0.75,
        "disbelief": 0.7, "unexpected": 0.5,
    },
}

RISK_KEYWORDS: list[tuple[str, float]] = [
    # (keyword/phrase, weight)
    (r"\b(suicid(e|al)|end my life|end their life|end his life|end her life|kill myself|don't want to live)\b", 1.0),
    (r"\b(self.harm|cutting|hurting myself|hurt myself)\b",                                                      0.9),
    (r"\b(no reason to live|life is not worth|nothing to live for)\b",                                          0.9),
    (r"\b(want to die|wish i was dead|better off dead|better off without me)\b",                                0.95),
    (r"\b(plan to|planning to|going to|will)\s+\w+\s+(myself|my life)\b",                                      0.85),
    (r"\b(overdose|pills|poison|hanging|jump)\b",                                                               0.8),
    (r"\bgave away\b.{0,40}\b(belongings|things|stuff)\b",                                                      0.75),
    (r"\bsaying goodbye\b",                                                                                     0.8),
    (r"\b(wish to die|want to end it|end it all|can't go on)\b",                                               0.9),
]

HOPELESSNESS_PHRASES: list[str] = [
    "nothing will change", "no point", "no hope", "it will never get better",
    "always be like this", "nothing works", "pointless", "no future",
    "too late", "never improve", "no way out", "stuck forever", "useless",
    "can't get better", "nothing helps", "giving up", "no point in living",
    "never get better", "nothing will ever", "no reason to continue",
    "can't go on", "it's hopeless", "all is lost",
]

COGNITIVE_DISTORTIONS: dict[str, list[str]] = {
    "catastrophizing":        ["worst", "terrible", "awful", "disaster", "horrible", "catastrophe", "ruined"],
    "black_and_white":        ["always", "never", "everyone", "no one", "everything", "nothing", "completely"],
    "personalization":        ["my fault", "blame myself", "i caused", "because of me", "i ruined",
                               "all my fault", "all their fault", "all his fault", "all her fault"],
    "mind_reading":           ["they think", "he thinks", "she thinks", "they hate", "everyone judges"],
    "emotional_reasoning":    ["i feel like", "i feel that", "must be true because i feel"],
    "magnification":          ["huge mistake", "terrible person", "complete failure", "total disaster"],
    "disqualifying_positive": ["doesn't count", "doesn't matter", "got lucky", "anyone could do that"],
}

ENTITY_PATTERNS: list[tuple[str, str]] = [
    (r"\b(fluoxetine|sertraline|escitalopram|paroxetine|citalopram|venlafaxine|"
     r"bupropion|mirtazapine|duloxetine|clonazepam|lorazepam|alprazolam|"
     r"olanzapine|quetiapine|risperidone|lithium)\b", "MEDICATION"),
    (r"\b(CBT|cognitive.behavioral|DBT|dialectical.behavioral|EMDR|mindfulness|"
     r"exposure therapy|ACT|acceptance.commitment)\b", "THERAPY_TYPE"),
    (r"\b(mother|father|brother|sister|spouse|husband|wife|partner|parent|"
     r"sibling|friend|colleague|boss|teacher|grandparent|son|daughter)\b", "FAMILY_RELATION"),
    (r"\b(abuse|trauma|assault|accident|death|loss|divorce|breakup|"
     r"job loss|financial|harassment|grief)\b", "TRIGGER_EVENT"),
]


# ─── Core Functions ───────────────────────────────────────────────────────────

def _tokenize(text: str) -> list[str]:
    # Normalize unicode punctuation (em-dashes, curly quotes etc.) to ASCII
    text = text.replace("\u2014", " ").replace("\u2013", " ").replace("\u2019", "'")
    return re.findall(r"\b[a-zA-Z]+\b", text.lower())


def score_emotions(text: str) -> dict[str, float]:
    """
    Lexicon-based emotion scoring.
    Returns normalised scores [0, 1] for each emotion category.
    """
    tokens = _tokenize(text)
    text_lower = text.lower()
    scores: dict[str, float] = {emotion: 0.0 for emotion in EMOTION_LEXICON}

    for emotion, lexicon in EMOTION_LEXICON.items():
        raw = 0.0
        for word, weight in lexicon.items():
            count = tokens.count(word)
            if count:
                raw += weight * math.log1p(count)   # dampen repeated hits
        # Normalise: cap at 1.0 using sigmoid-like transform
        scores[emotion] = round(1 / (1 + math.exp(-raw + 1.5)) if raw > 0 else 0.0, 4)

    # Check bigrams / phrases for joy signals to avoid false negatives
    if re.search(r"\b(feel(ing)? (better|good|great|okay|ok))\b", text_lower):
        scores["joy"] = min(1.0, scores["joy"] + 0.25)

    return scores


def detect_risk_keywords(text: str) -> tuple[int, float]:
    """
    Returns (count_of_risk_phrases_matched, weighted_risk_score).
    """
    text_lower = text.lower()
    count   = 0
    total_w = 0.0
    for pattern, weight in RISK_KEYWORDS:
        if re.search(pattern, text_lower):
            count   += 1
            total_w += weight
    # Normalised to [0,1]
    max_possible = sum(w for _, w in RISK_KEYWORDS)
    score = round(total_w / max_possible, 4)
    return count, score


def score_hopelessness(text: str) -> float:
    """
    Returns a hopelessness intensity score [0, 1].
    """
    text_lower = text.lower()
    hits = sum(1 for phrase in HOPELESSNESS_PHRASES if phrase in text_lower)
    return round(min(1.0, hits / 4), 4)   # 4+ phrases → 1.0


def detect_cognitive_distortions(text: str) -> list[str]:
    """
    Returns a list of cognitive distortion types detected in the note.
    """
    text_lower = text.lower()
    detected: list[str] = []
    for distortion, keywords in COGNITIVE_DISTORTIONS.items():
        if any(kw in text_lower for kw in keywords):
            detected.append(distortion)
    return detected


def extract_entities(text: str) -> list[str]:
    """
    Extract clinical entities.
    Uses spaCy NER when available, otherwise falls back to regex patterns.
    Returns list of "LABEL:entity" strings.
    """
    entities: list[str] = []

    if SPACY_AVAILABLE and _nlp is not None:
        doc = _nlp(text)
        for ent in doc.ents:
            if ent.label_ in {"PERSON", "ORG", "GPE", "DATE", "EVENT"}:
                entities.append(f"{ent.label_}:{ent.text}")

    # Always run regex patterns (they catch clinical-specific terms spaCy misses)
    for pattern, label in ENTITY_PATTERNS:
        for match in re.finditer(pattern, text, re.IGNORECASE):
            entry = f"{label}:{match.group().strip()}"
            if entry not in entities:
                entities.append(entry)

    return entities


def extract_features(session_note: str) -> dict:
    """
    Master extraction function.
    Returns a flat dict of all structured NLP features from a session note.
    """
    emotion_scores                = score_emotions(session_note)
    risk_count, _                 = detect_risk_keywords(session_note)
    hopelessness_score            = score_hopelessness(session_note)
    cognitive_distortion_tags     = detect_cognitive_distortions(session_note)
    extracted_entities            = extract_entities(session_note)
    dominant_emotion              = max(emotion_scores, key=emotion_scores.get)

    return {
        "emotion_scores":            emotion_scores,
        "risk_keyword_count":        risk_count,
        "hopelessness_score":        hopelessness_score,
        "cognitive_distortion_tags": cognitive_distortion_tags,
        "extracted_entities":        extracted_entities,
        "dominant_emotion":          dominant_emotion,
    }
