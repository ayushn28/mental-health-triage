"""
main.py — FastAPI RAG Agent Service

Runs on port 8001.

Endpoints:
  GET  /health        → service status
  POST /rag/query     → multi-agent RAG query (patient context + clinical knowledge)

Flow for POST /rag/query:
  1. Agent 1 (patient_context_agent) fetches patient history from Node backend
  2. Agent 2 (clinical_knowledge_agent) retrieves relevant clinical chunks via FAISS
  3. Groq LLaMA3 generates a grounded, patient-specific answer
  4. Response returned to counselor
"""

import os
import logging
from contextlib import asynccontextmanager

from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from schemas import RAGQueryRequest, RAGQueryResponse, HealthResponse
from agents.patient_context_agent   import get_patient_context_string
from agents.clinical_knowledge_agent import answer_clinical_query

logging.basicConfig(level=logging.INFO, format="%(levelname)s | %(name)s | %(message)s")
logger = logging.getLogger(__name__)

INDEX_BIN = os.path.join("knowledge_base", "faiss_index.bin")


@asynccontextmanager
async def lifespan(app: FastAPI):
    if not os.path.exists(INDEX_BIN):
        logger.warning(
            "FAISS index not found. Run: python indexer/knowledge_base_indexer.py"
        )
    else:
        logger.info("FAISS index found. RAG service ready.")
    yield
    logger.info("RAG service shutting down.")


app = FastAPI(
    title="Mental Health Triage — RAG Agent Service",
    description=(
        "Multi-agent RAG service. Agent 1 fetches patient clinical context "
        "from the Node backend. Agent 2 retrieves relevant DSM-5/CBT knowledge "
        "and generates a grounded answer via Groq LLaMA3."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse, tags=["System"])
def health():
    return HealthResponse(
        status="ok",
        version="1.0.0",
        index_loaded=os.path.exists(INDEX_BIN),
        groq_key_set=bool(os.getenv("GROQ_API_KEY")),
    )


@app.post("/rag/query", response_model=RAGQueryResponse, tags=["RAG"])
async def rag_query(req: RAGQueryRequest):
    """
    Multi-agent RAG endpoint.

    Agent 1 fetches this patient's session history from the Node backend.
    Agent 2 searches clinical knowledge base and generates a grounded answer.

    Example query:
      "What CBT technique works best for an adolescent with panic
       attacks who hasn't responded to breathing exercises?"
    """
    try:
        # Agent 1 — get patient context
        patient_context = await get_patient_context_string(
            req.patient_id, req.auth_token
        )

        # Agent 2 — retrieve knowledge + generate answer
        result = await answer_clinical_query(
            query=req.query,
            patient_context=patient_context,
        )

        return RAGQueryResponse(
            patient_id=req.patient_id,
            query=req.query,
            answer=result["answer"],
            retrieved_chunks=result["retrieved_chunks"],
            model_used=result["model_used"],
        )

    except Exception as e:
        logger.error("RAG query failed: %s", e)
        raise HTTPException(status_code=500, detail=str(e))