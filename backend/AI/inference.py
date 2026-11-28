
import cv2
import numpy as np
import time

INFERENCE_SIZE = 1024
MIN_IMAGE_HEIGHT = 1500
MAX_IMAGE_WIDTH = 1500
JPEG_QUALITY = 85


def load_image(image_bytes):
    image = cv2.imdecode(
        np.frombuffer(image_bytes, np.uint8),
        cv2.IMREAD_COLOR
    )

    if image is None:
        raise ValueError("Invalid image data")

    return image


def prepare_image(image):
    height, width = image.shape[:2]

    if height < MIN_IMAGE_HEIGHT:
        scale = MIN_IMAGE_HEIGHT / height
        image = cv2.resize(
            image,
            (int(width * scale), MIN_IMAGE_HEIGHT),
            interpolation=cv2.INTER_AREA
        )

    elif width > MAX_IMAGE_WIDTH:
        scale = MAX_IMAGE_WIDTH / width
        image = cv2.resize(
            image,
            (MAX_IMAGE_WIDTH, int(height * scale)),
            interpolation=cv2.INTER_AREA
        )

    return image



def get_detections(image_bytes, model):
    image = prepare_image(load_image(image_bytes))

    results = model(image, size=INFERENCE_SIZE)
    detections = results.pandas().xyxy[0].to_dict("records")

    if detections:
        max_y = max(d["ymax"] for d in detections)
        row_height = max_y / 10 or 1

        detections.sort(
            key=lambda d: (
                int(((d["ymin"] + d["ymax"]) / 2) / row_height),
                d["xmin"]
            )
        )

    return image, detections

def count_tubes_local(image_bytes, model):
    start = time.time()

    _, detections = get_detections(image_bytes, model)

    formatted = [
        {
            "id": i + 1,
            "x": int((d["xmin"] + d["xmax"]) / 2),
            "y": int((d["ymin"] + d["ymax"]) / 2),
            "confidence": round(float(d.get("confidence", 0)), 3)
        }
        for i, d in enumerate(detections)
    ]

    return {
        "count": len(formatted),
        "detections": formatted,
        "processing_time_ms": int((time.time() - start) * 1000)
    }


def annotate_tubes_local(image_bytes, model):
    image, detections = get_detections(image_bytes, model)

    for i, detection in enumerate(detections):
        center = (
            int((detection["xmin"] + detection["xmax"]) / 2),
            int((detection["ymin"] + detection["ymax"]) / 2)
        )

        box_size = min(
            detection["xmax"] - detection["xmin"],
            detection["ymax"] - detection["ymin"]
        )

        font_scale = max(box_size / 100, 0.3)
        radius = max(int(font_scale * 30), 5)

        cv2.circle(
            image, center, radius, (0, 0, 255),
            thickness=3, lineType=cv2.LINE_AA
        )

        cv2.putText(
            image, str(i + 1),
            (center[0] - 10, center[1] + 5),
            cv2.FONT_HERSHEY_SIMPLEX,
            font_scale, (255, 255, 255),
            2, lineType=cv2.LINE_AA
        )

    top_height = max(int(image.shape[0] * 0.1), 50)
    top_bar = np.zeros((top_height, image.shape[1], 3), dtype=np.uint8)

    cv2.putText(
        top_bar,
        f"Pipe Count: {len(detections)}",
        (image.shape[1] // 2 - 100, top_height // 2 + 10),
        cv2.FONT_HERSHEY_SIMPLEX,
        max(top_height // 60, 1),
        (255, 255, 255),
        2
    )

    combined = np.vstack((top_bar, image))

    success, encoded = cv2.imencode(
        ".jpg",
        combined,
        [int(cv2.IMWRITE_JPEG_QUALITY), JPEG_QUALITY]
    )

    if not success:
        raise ValueError("Could not encode annotated image")

    return encoded.tobytes()
