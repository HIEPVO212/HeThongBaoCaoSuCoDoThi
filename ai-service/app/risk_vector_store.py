"""
Module: risk_vector_store.py
Đề tài DT030: Hệ thống Báo cáo Sự cố Hạ tầng và Cảnh báo Rủi ro Đô thị
Mô tả: Vector Search & Spatial Risk Clustering Engine (tương thích FAISS / ChromaDB)
       Phục vụ tìm kiếm thông minh (RAG/Semantic Search) và phát hiện điểm nóng rủi ro hạ tầng.
"""

import math
from typing import List, Dict, Any


class UrbanRiskVectorStore:
    def __init__(self) -> None:
        self.documents: List[Dict[str, Any]] = [
            {
                "id": "INC-20261027-0001",
                "title": "Sụt lún hố tử thần đường Nguyễn Hữu Cảnh gần cầu vượt",
                "category": "SINKHOLE",
                "priority": "CRITICAL",
                "district": "Quận Bình Thạnh",
                "lat": 10.79085,
                "lng": 106.71842,
                "summary": "Nền đất yếu ven sông kết hợp rò rỉ cống thoát nước ngầm đường kính lớn gây sụt lún mặt đường."
            },
            {
                "id": "INC-20261027-0002",
                "title": "Mất nắp cống thoát nước tại ngã tư Lê Lợi - Pasteur",
                "category": "MANHOLE_DAMAGE",
                "priority": "HIGH",
                "district": "Quận 1",
                "lat": 10.77451,
                "lng": 106.70042,
                "summary": "Hố ga thoát nước mất nắp chắn trên trục đường trung tâm có mật độ người đi bộ cao."
            },
            {
                "id": "INC-20261028-0003",
                "title": "Ngập nước sâu đường Ung Văn Khiêm sau cơn mưa lớn",
                "category": "FLOODING",
                "priority": "HIGH",
                "district": "Quận Bình Thạnh",
                "lat": 10.80215,
                "lng": 106.72195,
                "summary": "Triều cường kết hợp mưa lớn vượt tần suất thiết kế cống thoát nước khu vực Đài Liệt Sĩ - Ung Văn Khiêm."
            }
        ]

    @staticmethod
    def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
        r = 6371000.0
        phi1 = math.radians(lat1)
        phi2 = math.radians(lat2)
        dphi = math.radians(lat2 - lat1)
        dlambda = math.radians(lon2 - lon1)
        a = math.sin(dphi / 2.0) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2.0) ** 2
        return 2.0 * r * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))

    def search_similar_and_nearby_risks(
        self,
        query_text: str,
        latitude: float,
        longitude: float,
        radius_meters: float = 1500.0
    ) -> Dict[str, Any]:
        query_tokens = set(query_text.lower().split())
        matches: List[Dict[str, Any]] = []

        for doc in self.documents:
            dist_m = self.haversine_meters(latitude, longitude, doc["lat"], doc["lng"])
            doc_tokens = set(f"{doc['title']} {doc['summary']} {doc['category']}".lower().split())
            overlap = len(query_tokens.intersection(doc_tokens))
            semantic_score = min(0.98, 0.45 + overlap * 0.12)
            spatial_score = max(0.0, 1.0 - (dist_m / max(radius_meters, 1.0)))
            combined_score = round(semantic_score * 0.6 + spatial_score * 0.4, 3)

            if dist_m <= radius_meters or overlap > 0:
                matches.append({
                    **doc,
                    "distance_meters": round(dist_m, 1),
                    "similarity_score": combined_score
                })

        matches.sort(key=lambda x: x["similarity_score"], reverse=True)

        cluster_alert = len([m for m in matches if m["distance_meters"] <= 600]) >= 1
        return {
            "cluster_detected": cluster_alert,
            "nearby_matches": matches[:5],
            "warning_summary": (
                "Cảnh báo: Khu vực bán kính 600m đã ghi nhận sự cố hạ tầng tương tự trước đó. Nguy cơ tái diễn điểm nóng cao!"
                if cluster_alert
                else "Chưa phát hiện cụm rủi ro chồng lấn trong bán kính gần."
            )
        }
