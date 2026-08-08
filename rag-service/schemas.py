"""
schemas.py — Pydantic models for the RAG service API
"""
from pydantic import BaseModel, Field
from typing import Optional


class RAGQueryRequest(BaseModel):
    patient_id: str  = Field(..., description="MongoDB patient _id")
    query:      str  = Field(..., min_length=5, description="Counselor's clinical question")
    auth_token: str  = Field(..., description="JWT token from Node backend login")


class RAGQueryResponse(BaseModel):
    patient_id:       str
    query:            str
    answer:           str
    retrieved_chunks: list[str]
    model_used:       str


class HealthResponse(BaseModel):
    status:        str
    version:       str
    index_loaded:  bool
    groq_key_set:  bool