from sqlalchemy import (
    Column, Integer, String, DateTime,
    ForeignKey, Text, Float, Boolean
)
from sqlalchemy.sql import func
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    role = Column(String(30), default="operator", nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())


class Scan(Base):
    __tablename__ = "scans"

    id = Column(Integer, primary_key=True, index=True)
    batch_id = Column(String(50), unique=True, index=True, nullable=False)
    plant = Column(String(100), nullable=True)
    status = Column(String(30), default="Completed", nullable=False)
    size = Column(String(50), nullable=True)
    shift = Column(String(20), nullable=True)
    tube_count = Column(Integer, nullable=False)
    quantity = Column(Float, nullable=True)
    original_image_path = Column(String(500), nullable=False)
    annotated_image_path = Column(String(500), nullable=True)
    counted_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    ai_count = Column(Integer, nullable=True)
    final_count = Column(Integer, nullable=True)
    detections_json = Column(Text, nullable=True)
    processing_time_ms = Column(Integer, nullable=True)
    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


class BatchSequence(Base):
    __tablename__ = "batch_sequences"

    scan_date = Column(String(10), primary_key=True)
    last_number = Column(Integer, nullable=False, default=0)