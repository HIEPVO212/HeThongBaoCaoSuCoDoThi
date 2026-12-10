"""
Module: main.py
Đề tài DT030: Hệ thống Báo cáo Sự cố Hạ tầng và Cảnh báo Rủi ro Đô thị
Mô tả: FastAPI Entrypoint cho Dịch vụ Trí tuệ Nhân tạo (AI Service)
"""

from typing import Optional
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.vision_classifier import UrbanVisionClassifier
from app.risk_vector_store import UrbanRiskVectorStore

app = FastAPI(
    title="DT030 - Urban Infrastructure AI Service",
    description="Dịch vụ AI phân loại sự cố hạ tầng đô thị, đánh giá mức độ ưu tiên, lọc ảnh Spam/Fake và tìm kiếm cảnh báo rủi ro.",
    version="2.4.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

classifier = UrbanVisionClassifier()
vector_store = UrbanRiskVectorStore()


class AnalyzeImageRequest(BaseModel):
    image_base64: Optional[str] = Field(None, description="Chuỗi Base64 của ảnh sự cố")
    image_url: Optional[str] = Field(None, description="URL hình ảnh sự cố")
    filename: Optional[str] = Field(None, description="Tên file ảnh")
    title: Optional[str] = Field(None, description="Tiêu đề phản ánh")
    description: Optional[str] = Field(None, description="Mô tả phản ánh của người dân")
    user_selected_category: Optional[str] = Field(None, description="Danh mục người dân chọn ban đầu")
    latitude: Optional[float] = Field(10.7769, description="Vĩ độ GPS")
    longitude: Optional[float] = Field(106.7009, description="Kinh độ GPS")


class RiskSearchRequest(BaseModel):
    query: str
    latitude: float = 10.7769
    longitude: float = 106.7009
    radius_meters: float = 1500.0


@app.get("/health")
def health_check():
    return {
        "status": "ok",
        "service": "DT030-AI-ComputerVision-FastAPI",
        "engine": "UrbanCV-YOLOv8m-ResNet50-v2.4",
        "sla_target": "< 3000ms"
    }


@app.post("/api/v1/ai/analyze-image")
def analyze_image(payload: AnalyzeImageRequest):
    vision_result = classifier.analyze_incident_image(
        image_base64=payload.image_base64,
        image_url=payload.image_url,
        filename=payload.filename,
        title=payload.title,
        description=payload.description,
        user_selected_category=payload.user_selected_category,
    )

    risk_context = vector_store.search_similar_and_nearby_risks(
        query_text=f"{payload.title or ''} {payload.description or ''} {vision_result['predicted_category']}",
        latitude=payload.latitude or 10.7769,
        longitude=payload.longitude or 106.7009,
    )

    return {
        "success": True,
        "data": {
            **vision_result,
            "spatial_risk_context": risk_context
        }
    }


@app.post("/api/v1/ai/risk-search")
def search_risks(payload: RiskSearchRequest):
    result = vector_store.search_similar_and_nearby_risks(
        query_text=payload.query,
        latitude=payload.latitude,
        longitude=payload.longitude,
        radius_meters=payload.radius_meters
    )
    return {
        "success": True,
        "data": result
    }
