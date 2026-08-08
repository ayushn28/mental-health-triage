"""
agents/clinical_knowledge_agent.py

Agent 2 — Clinical Knowledge Agent

Takes:
  - The counselor's query
  - The patient context string (from Agent 1)

Does:
  1. Embeds the query using sentence-transformers
  2. Searches FAISS index for top-k relevant clinical knowledge chunks
  3. Builds a prompt combining patient context + retrieved chunks + query
  4. Calls Groq LLaMA3 to generate a grounded, patient-specific response

Returns:
  - The LLM's answer
  - The retrieved chunks (for transparency)
"""

import os
import pickle
import logging
import numpy as np
from groq import Groq

logger = logging.getLogger(__name__)

GROQ_API_KEY  = os.getenv("GROQ_API_KEY", "")
GROQ_MODEL    = os.getenv("GROQ_MODEL", "llama3-8b-8192")
INDEX_BIN     = os.path.join(os.path.dirname(__file__), "..", "knowledge_base", "faiss_index.bin")
CHUNKS_PATH   = os.path.join(os.path.dirname(__file__), "..", "knowledge_base", "chunks.pkl")
TOP_K         = 4   # number of chunks to retrieve


# ── Lazy-loaded singletons ─────────────────────────────────────────────────
_embed_model = None
_faiss_index = None
_chunks: list[str] = []


def _load_artifacts():
    global _embed_model, _faiss_index, _chunks

    if _embed_model is None:
        from sentence_transformers import SentenceTransformer
        logger.info("Loading embedding model...")
        _embed_model = SentenceTransformer("all-MiniLM-L6-v2")

    if _faiss_index is None:
        import faiss
        if not os.path.exists(INDEX_BIN):
            raise FileNotFoundError(
                f"FAISS index not found at {INDEX_BIN}. "
                "Run: python indexer/knowledge_base_indexer.py"
            )
        _faiss_index = faiss.read_index(INDEX_BIN)
        logger.info("FAISS index loaded (%d vectors).", _faiss_index.ntotal)

    if not _chunks:
        with open(CHUNKS_PATH, "rb") as f:
            _chunks = pickle.load(f)
        logger.info("Loaded %d knowledge chunks.", len(_chunks))


def retrieve_relevant_chunks(query: str, top_k: int = TOP_K) -> list[str]:
    """Embeds the query and retrieves top-k most relevant knowledge chunks."""
    _load_artifacts()

    query_vec = _embed_model.encode([query], convert_to_numpy=True).astype(np.float32)
    # Normalise for cosine similarity
    norm      = np.linalg.norm(query_vec, axis=1, keepdims=True)
    query_vec = query_vec / (norm + 1e-10)

    scores, indices = _faiss_index.search(query_vec, top_k)
    retrieved = [_chunks[i] for i in indices[0] if i < len(_chunks)]
    return retrieved


def build_prompt(query: str, patient_context: str, chunks: list[str]) -> str:
    """Builds the final LLM prompt combining all context."""
    knowledge_block = "\n\n---\n\n".join(chunks)

    prompt = f"""You are a clinical decision-support assistant helping an NGO counselor.
You have access to the patient's clinical history and relevant clinical literature.

PATIENT CONTEXT:
{patient_context}

RELEVANT CLINICAL KNOWLEDGE (from DSM-5 and CBT/DBT literature):
{knowledge_block}

COUNSELOR'S QUESTION:
{query}

INSTRUCTIONS:
- Answer the counselor's question directly and practically.
- Ground your answer in the patient's specific context above.
- Reference specific interventions from the clinical knowledge where relevant.
- Be concise but clinically specific — this counselor is a professional.
- If the patient shows crisis-level risk, always mention this clearly.
- Do not make up clinical facts not present in the knowledge base.
- End with one concrete next-step recommendation for the counselor.

RESPONSE:"""
    return prompt


def query_groq(prompt: str) -> str:
    """Calls Groq LLaMA3 with the constructed prompt."""
    if not GROQ_API_KEY:
        raise ValueError("GROQ_API_KEY not set in environment.")

    client   = Groq(api_key=GROQ_API_KEY)
    response = client.chat.completions.create(
        model=GROQ_MODEL,
        messages=[{"role": "user", "content": prompt}],
        temperature=0.3,    # low temperature for factual clinical responses
        max_tokens=800,
    )
    return response.choices[0].message.content.strip()


async def answer_clinical_query(
    query: str,
    patient_context: str,
) -> dict:
    """
    Main entry point for the Clinical Knowledge Agent.

    Args:
        query:           Counselor's natural language question
        patient_context: Formatted patient context from Agent 1

    Returns:
        {
            "answer":           str,
            "retrieved_chunks": list[str],
            "model_used":       str,
        }
    """
    try:
        chunks  = retrieve_relevant_chunks(query)
        prompt  = build_prompt(query, patient_context, chunks)
        answer  = query_groq(prompt)

        return {
            "answer":           answer,
            "retrieved_chunks": chunks,
            "model_used":       GROQ_MODEL,
        }
    except FileNotFoundError as e:
        return {
            "answer":           f"Knowledge base not indexed yet. Run the indexer first. ({e})",
            "retrieved_chunks": [],
            "model_used":       GROQ_MODEL,
        }
    except Exception as e:
        logger.error("Clinical knowledge agent error: %s", e)
        return {
            "answer":           f"An error occurred while generating the response: {str(e)}",
            "retrieved_chunks": [],
            "model_used":       GROQ_MODEL,
        }