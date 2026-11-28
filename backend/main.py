import os
import uuid
import io
from fastapi import FastAPI, Depends
from fastapi.responses import FileResponse
from fastapi.middleware.cors import CORSMiddleware
from database import engine, Base
from fastapi import UploadFile, File, Form, HTTPException
from auth import router as auth_router, get_current_user
import sqlite3
from datetime import datetime
from scan_database import (
    create_scan_table,
    get_scan_db,
    generate_batch_sequence
)
from fastapi.responses import StreamingResponse
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import (
    SimpleDocTemplate, Paragraph, Spacer,
    Table, TableStyle, Image as PDFImage
)
import base64
import asyncio
from concurrent.futures import ThreadPoolExecutor

from AI.model import get_yolov5
from AI.inference import count_tubes_local, annotate_tubes_local

app = FastAPI(
    title="Pipe Counter API",
    description="Backend API for the Pipe Counter mobile application",
    version="1.0.0"
)
app.include_router(auth_router)
Base.metadata.create_all(bind=engine)
create_scan_table()
os.makedirs("uploads", exist_ok=True)

# Offline YOLOv5 model
model_pipe = None

# CPU inference worker
inference_executor = ThreadPoolExecutor(max_workers=1)


@app.on_event("startup")
async def load_local_model():
    global model_pipe

    print("Loading offline YOLOv5 model...")
    model_pipe = get_yolov5(0.6)
    print("Offline YOLOv5 model loaded successfully!")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/")
def root():
    return {
        "message": "Pipe Counter API is running!"
    }

@app.get("/health")
def health_check():
    return {
        "status": "healthy"
    }

@app.post("/annotate-tubes")
async def annotate_tubes(
    file: UploadFile = File(...),
    current_user = Depends(get_current_user)
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Please upload a valid image.")

    image_bytes = await file.read()

    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")

    try:
        loop = asyncio.get_running_loop()

        annotated_bytes = await loop.run_in_executor(
            inference_executor,
            annotate_tubes_local,
            image_bytes,
            model_pipe
        )

        return {
            "image": base64.b64encode(annotated_bytes).decode("utf-8"),
            "content_type": "image/jpeg"
        }

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    except Exception as e:
        print(f"Local annotation error: {e}")
        raise HTTPException(status_code=500, detail="Image annotation failed.")
    

@app.post("/count-tubes")
async def count_tubes(
    file: UploadFile = File(...),
    current_user = Depends(get_current_user)
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(
            status_code=400,
            detail="Please upload a valid image."
        )

    image_bytes = await file.read()

    if not image_bytes:
        raise HTTPException(
            status_code=400,
            detail="Uploaded image is empty."
        )

    try:
        loop = asyncio.get_running_loop()

        result = await loop.run_in_executor(
            inference_executor,
            count_tubes_local,
            image_bytes,
            model_pipe
        )

        return result

    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    except Exception as e:
        print(f"Local tube counting error: {e}")
        raise HTTPException(
            status_code=500,
            detail="Tube counting failed."
        )

@app.get("/scans")
def get_scans(current_user = Depends(get_current_user)):
    connection = get_scan_db()
    cursor = connection.cursor()

    cursor.execute("""
        SELECT *
        FROM scans
        WHERE counted_by = ?
        ORDER BY created_at DESC
    """, (current_user.id,))

    scans = cursor.fetchall()
    connection.close()

    return {
        "total": len(scans),
        "scans": [dict(scan) for scan in scans]
    }

@app.get("/scans/{scan_id}/image/{image_type}")
def get_scan_image(
    scan_id: int,
    image_type: str,
    current_user = Depends(get_current_user)
):
    connection = get_scan_db()

    try:
        cursor = connection.cursor()
        cursor.execute(
            """
            SELECT original_image_path, annotated_image_path
            FROM scans
            WHERE id = ? AND counted_by = ?
            """,
            (scan_id, current_user.id)
        )
        scan = cursor.fetchone()

        if scan is None:
            raise HTTPException(status_code=404, detail="Scan not found.")

        if image_type == "original":
            image_path = scan["original_image_path"]
        elif image_type == "annotated":
            image_path = scan["annotated_image_path"]
        else:
            raise HTTPException(status_code=400, detail="Invalid image type.")

        if not image_path or not os.path.exists(image_path):
            raise HTTPException(status_code=404, detail="Image not found.")

        return FileResponse(image_path)

    finally:
        connection.close()

@app.get("/scans/batch/{batch_id}/audit-pdf")
def download_audit_pdf(batch_id: str,
    current_user = Depends(get_current_user)):
    connection = get_scan_db()

    try:
        cursor = connection.cursor()
        cursor.execute(
            "SELECT * FROM scans WHERE batch_id = ? AND counted_by = ?",
            (batch_id, current_user.id)
        )
        scan = cursor.fetchone()

        if scan is None:
            raise HTTPException(
                status_code=404,
                detail="Scan not found."
            )

        scan = dict(scan)
    finally:
        connection.close()

    buffer = io.BytesIO()

    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm
    )

    styles = getSampleStyleSheet()
    story = []

    title_style = ParagraphStyle(
        "AuditTitle",
        parent=styles["Title"],
        textColor=colors.HexColor("#164E63"),
        fontSize=20,
        spaceAfter=8
    )

    story.append(Paragraph("PIPECOUNTER", title_style))
    story.append(Paragraph(
        "TUBE COUNTING — AUDIT REPORT",
        styles["Heading2"]
    ))
    story.append(Spacer(1, 15))

    details = [
        ["Audit Field", "Recorded Value"],
        ["Batch ID", str(scan.get("batch_id") or "—")],
        ["Plant", str(scan.get("plant") or "—")],
        ["Status", str(scan.get("status") or "—")],
        ["Tube Size", str(scan.get("size") or "—")],
        ["Shift", str(scan.get("shift") or "—")],
        ["Timestamp", str(scan.get("created_at") or "—")],
        ["Counted By (User ID)", str(scan.get("counted_by") or "—")],
        ["Final Count(AI + Manual)", str(scan.get("final_count") or 0)],
    ]

    table = Table(details, colWidths=[55 * mm, 110 * mm])

    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#164E63")),
        ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("FONTNAME", (0, 1), (0, -1), "Helvetica-Bold"),
        ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
        ("BACKGROUND", (0, 1), (-1, -1), colors.HexColor("#F1F5F9")),
        ("PADDING", (0, 0), (-1, -1), 9),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))

    story.append(table)
    story.append(Spacer(1, 20))

    story.append(Paragraph(
        "ANNOTATED TUBE IMAGE",
        styles["Heading2"]
    ))
    story.append(Spacer(1, 10))

    image_path = scan.get("annotated_image_path")

    if image_path and os.path.exists(image_path):
        story.append(
            PDFImage(
                image_path,
                width=165 * mm,
                height=110 * mm,
                kind="proportional"
            )
        )
    else:
        story.append(Paragraph(
            "Annotated image is unavailable for this scan.",
            styles["Normal"]
        ))

    doc.build(story)
    buffer.seek(0)

    filename = f"PipeCounter_Audit_{batch_id}.pdf"

    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"'
        }
    )

@app.delete("/scans/{scan_id}")
def delete_scan(scan_id: int,
    current_user = Depends(get_current_user)):
    connection = get_scan_db()
    cursor = connection.cursor()

    try:
        cursor.execute(
            "SELECT original_image_path FROM scans WHERE id = ? AND counted_by = ?",
            (scan_id, current_user.id)
        )
        scan = cursor.fetchone()

        if scan is None:
            raise HTTPException(status_code=404, detail="Scan not found.")

        image_path = scan["original_image_path"]

        cursor.execute(
            "DELETE FROM scans WHERE id = ? AND counted_by = ?",
            (scan_id, current_user.id)
        )

        connection.commit()

        # Delete the saved original image
        if image_path and os.path.exists(image_path):
            os.remove(image_path)

        return {
            "message": "Scan deleted successfully",
            "scan_id": scan_id
        }

    finally:
        connection.close()


@app.post("/save-scan")
async def save_scan(
    file: UploadFile = File(...),
    tube_count: int = Form(...),
    quantity: float = Form(None),
    plant: str = Form(None),
    size: str = Form(None),
    shift: str = Form(None),
    ai_count: int = Form(None),
    final_count: int = Form(None),
    current_user = Depends(get_current_user)
):
    if not file.content_type or not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Please upload a valid image.")

    image_bytes = await file.read()

    if not image_bytes:
        raise HTTPException(status_code=400, detail="Uploaded image is empty.")

    upload_folder = "uploads"
    os.makedirs(upload_folder, exist_ok=True)

    extension = os.path.splitext(file.filename or "scan.jpg")[1] or ".jpg"
    filename = f"{uuid.uuid4()}{extension}"

    image_path = os.path.join(upload_folder, filename)
    annotated_path = os.path.join(
        upload_folder, f"annotated_{filename.rsplit('.', 1)[0]}.jpg"
    )

    with open(image_path, "wb") as image_file:
        image_file.write(image_bytes)

 
    try:
        loop = asyncio.get_running_loop()

        annotated_bytes = await loop.run_in_executor(
            inference_executor,
            annotate_tubes_local,
            image_bytes,
            model_pipe
        )

        with open(annotated_path, "wb") as annotated_file:
            annotated_file.write(annotated_bytes)


        connection = get_scan_db()
        cursor = connection.cursor()

        try:
            scan_now = datetime.now()
            scan_date = scan_now.strftime("%Y-%m-%d")

            sequence = generate_batch_sequence(connection, scan_date)

            year_code = str(scan_now.year)[-1]

            month_codes = {
                1: "1", 2: "2", 3: "3",
                4: "4", 5: "5", 6: "6",
                7: "7", 8: "8", 9: "9",
                10: "A", 11: "B", 12: "C"
            }

            month_code = month_codes[scan_now.month]
            date_code = scan_now.strftime("%d")

            plant_code = {
                "Plant 1-0788": "A",
                "Plant 2-0789": "B"
            }.get(plant)

            if not plant_code:
                raise HTTPException(status_code=400, detail="Invalid plant.")

            product_code = "2"
            shift_code = shift

            if shift_code not in ("A", "B", "C"):
                raise HTTPException(status_code=400, detail="Invalid shift.")

            batch_id = (
                f"{year_code}{month_code}{date_code}"
                f"{plant_code}{product_code}{shift_code}"
                f"{sequence:03d}"
            )
            final_value = final_count if final_count is not None else tube_count
            ai_value = ai_count if ai_count is not None else tube_count

            cursor.execute("""
                INSERT INTO scans (
                    batch_id, plant, status, size, shift,
                    tube_count,quantity, original_image_path,
                    annotated_image_path, counted_by,
                    ai_count, final_count
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                batch_id,
                plant,
                "Completed",
                size,
                shift,
                final_value,
                quantity,
                image_path,
                annotated_path,
                current_user.id,
                ai_value,
                final_value
            ))

            connection.commit()

            return {
                "message": "Scan saved successfully",
                "scan_id": cursor.lastrowid,
                "batch_id": batch_id,
                "image_path": image_path,
                "annotated_image_path": annotated_path
            }

        except sqlite3.IntegrityError:
            connection.rollback()
            raise HTTPException(
                status_code=409,
                detail="Batch ID already exists."
            )
        except Exception:
            connection.rollback()
            raise

        finally:
            connection.close()

    finally:

        if not os.path.exists(annotated_path) or not os.path.exists(image_path):
            for path in (image_path, annotated_path):
                if os.path.exists(path):
                    os.remove(path)
