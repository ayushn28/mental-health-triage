"""
indexer/knowledge_base_indexer.py

Reads the clinical knowledge base text file, splits it into chunks,
embeds each chunk using sentence-transformers, and saves a FAISS index to disk.

Run once before starting the RAG service:
    python indexer/knowledge_base_indexer.py
"""

import os
import pickle
import numpy as np
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

KNOWLEDGE_BASE_PATH = os.path.join(
    os.path.dirname(__file__), "..", "knowledge_base", "clinical_knowledge.txt"
)
INDEX_PATH     = os.path.join(os.path.dirname(__file__), "..", "knowledge_base", "faiss_index.pkl")
CHUNKS_PATH    = os.path.join(os.path.dirname(__file__), "..", "knowledge_base", "chunks.pkl")
CHUNK_SIZE     = 400   # characters per chunk
CHUNK_OVERLAP  = 80    # overlap between consecutive chunks


def load_and_chunk(path: str, chunk_size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Loads the knowledge base and splits into overlapping text chunks."""
    with open(path, "r", encoding="utf-8") as f:
        text = f.read()

    chunks = []
    start  = 0
    while start < len(text):
        end   = min(start + chunk_size, len(text))
        chunk = text[start:end].strip()
        if len(chunk) > 50:   # skip tiny fragments
            chunks.append(chunk)
        start += chunk_size - overlap

    logger.info("Created %d chunks from knowledge base.", len(chunks))
    return chunks


def build_index(chunks: list[str]):
    """Embeds chunks and builds a FAISS index."""
    try:
        from sentence_transformers import SentenceTransformer
        import faiss
    except ImportError:
        raise ImportError("Run: pip install sentence-transformers faiss-cpu")

    logger.info("Loading embedding model...")
    model      = SentenceTransformer("all-MiniLM-L6-v2")
    embeddings = model.encode(chunks, show_progress_bar=True, convert_to_numpy=True)
    embeddings = embeddings.astype(np.float32)

    # L2 normalise for cosine similarity
    norms = np.linalg.norm(embeddings, axis=1, keepdims=True)
    embeddings = embeddings / (norms + 1e-10)

    dim   = embeddings.shape[1]
    index = faiss.IndexFlatIP(dim)   # Inner Product = cosine after normalisation
    index.add(embeddings)

    logger.info("FAISS index built with %d vectors (dim=%d).", index.ntotal, dim)
    return index, model


def save_artifacts(index, chunks: list[str], model):
    """Saves FAISS index + chunks + model name to disk."""
    import faiss
    # Save index via pickle wrapper (faiss index isn't directly picklable on all platforms)
    faiss.write_index(index, INDEX_PATH.replace(".pkl", ".bin"))

    with open(CHUNKS_PATH, "wb") as f:
        pickle.dump(chunks, f)

    logger.info("Saved FAISS index → %s", INDEX_PATH.replace(".pkl", ".bin"))
    logger.info("Saved chunks     → %s", CHUNKS_PATH)


def run():
    chunks        = load_and_chunk(KNOWLEDGE_BASE_PATH)
    index, model  = build_index(chunks)
    save_artifacts(index, chunks, model)
    logger.info("Indexing complete. RAG service is ready to start.")


if __name__ == "__main__":
    run()