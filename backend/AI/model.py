import torch
import os
import numpy as np
from pathlib import Path
import sys

# ANSI color codes
class Colors:
    RESET = "\033[0m"
    BOLD = "\033[1m"
    GREEN = "\033[92m"
    CYAN = "\033[96m"
    YELLOW = "\033[93m"

def get_yolov5(confident_val):
    """Initialize YOLOv5 model with optimized thread settings"""
    # Force CPU mode
    os.environ['CUDA_VISIBLE_DEVICES'] = ''
    
    # Use multiple threads for better throughput (auto-scale based on CPU)
    num_threads = min(os.cpu_count() or 2, 4)  # Cap at 4 threads
    torch.set_num_threads(num_threads)
    torch.set_num_interop_threads(num_threads)
    
    print(f"{Colors.CYAN}[MODEL]{Colors.RESET} 🔄 Loading YOLOv5 with {Colors.BOLD}{num_threads} threads{Colors.RESET}")
    print(f"{Colors.CYAN}[MODEL]{Colors.RESET} 📊 Confidence threshold: {confident_val}")
    
    # Load model with optimization flags
    AI_DIR = Path(__file__).resolve().parent

    # Temporarily remove the backend's models.py module
    backend_models = sys.modules.pop("models", None)

    try:
        model = torch.hub.load(
            str(AI_DIR / 'yolov5'),
            'custom',
            path=str(AI_DIR / 'countmodel.pt'),
            source='local',
            force_reload=False
        )
    finally:
        # Restore the backend's original models.py module
        if backend_models is not None:
            sys.modules["models"] = backend_models

    # Configure model settings
    model.conf = confident_val  # Confidence threshold
    model.max_det = 4000  # Maximum detections
    model.cpu()  # Ensure CPU mode
    
    # Enable inference optimizations
    model.eval()  # Set to evaluation mode
    
    # Enable inference mode for better performance
    torch.inference_mode()
    
    print(f"{Colors.GREEN}[MODEL]{Colors.RESET} ✅ Model loaded successfully!")
    print(f"{Colors.CYAN}[MODEL]{Colors.RESET} 📈 Max detections: {model.max_det}")
    return model

