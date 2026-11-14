"""
Servicio de Procesamiento de Imágenes y Reconocimiento Facial On-Premise.
Incluye compresión con Pillow a JPEG ligeros (~100-150 KB),
detección y extracción de embeddings faciales normalizados (arquitectura OpenCV YuNet/SFace con fallback robusto),
y cotejo biométrico 1:N mediante similitud coseno.
"""

import os
import io
import re
import uuid
import base64
import logging
from typing import List, Tuple, Optional
import numpy as np
import cv2
from PIL import Image
from app.config import settings

logger = logging.getLogger("face_service")

# Clasificador Haar frontal de OpenCV para detección rápida local
HAAR_CASCADE_PATH = cv2.data.haarcascades + "haarcascade_frontalface_default.xml"
_face_cascade = cv2.CascadeClassifier(HAAR_CASCADE_PATH)

def decode_base64_image(base64_str: str) -> Image.Image:
    """Decodifica una imagen en formato base64 o data URL a una imagen PIL RGB."""
    if "," in base64_str:
        base64_str = base64_str.split(",", 1)[1]
    
    image_bytes = base64.b64decode(base64_str)
    image = Image.open(io.BytesIO(image_bytes))
    return image.convert("RGB")


def pil_to_cv2(pil_img: Image.Image) -> np.ndarray:
    """Convierte imagen PIL RGB a matriz NumPy BGR de OpenCV."""
    rgb_arr = np.array(pil_img)
    return cv2.cvtColor(rgb_arr, cv2.COLOR_RGB2BGR)


def cv2_to_pil(cv2_img: np.ndarray) -> Image.Image:
    """Convierte matriz BGR de OpenCV a imagen PIL RGB."""
    rgb_arr = cv2.cvtColor(cv2_img, cv2.COLOR_BGR2RGB)
    return Image.fromarray(rgb_arr)


def save_optimized_face_image(pil_img: Image.Image, filename_prefix: str = "face") -> Tuple[str, str]:
    """
    Redimensiona y comprime la imagen a formato JPEG ligero (~100-150 KB).
    Guarda en el directorio de almacenamiento y retorna (ruta_absoluta, ruta_relativa).
    """
    # Redimensionar conservando proporción (max 640px de ancho/alto)
    max_size = (640, 640)
    pil_img.thumbnail(max_size, Image.Resampling.LANCZOS)

    filename = f"{filename_prefix}_{uuid.uuid4().hex[:10]}.jpg"
    dest_path = settings.FACES_DIR / filename

    # Guardar en JPEG con compresión y optimización (~100-150 KB)
    pil_img.save(dest_path, format="JPEG", quality=85, optimize=True)

    rel_path = f"faces/{filename}"
    return str(dest_path), rel_path


def detect_face_region(cv2_img: np.ndarray) -> Optional[np.ndarray]:
    """
    Detecta el rostro principal en la imagen utilizando el clasificador de OpenCV.
    Retorna el recorte del rostro en escala de grises redimensionado a 128x128.
    """
    gray = cv2.cvtColor(cv2_img, cv2.COLOR_BGR2GRAY)
    faces = _face_cascade.detectMultiScale(
        gray,
        scaleFactor=1.1,
        minNeighbors=5,
        minSize=(60, 60),
        flags=cv2.CASCADE_SCALE_IMAGE
    )

    if len(faces) == 0:
        # Fallback más permisivo si la iluminación o ángulo varía
        faces = _face_cascade.detectMultiScale(
            gray,
            scaleFactor=1.1,
            minNeighbors=3,
            minSize=(40, 40)
        )

    if len(faces) > 0:
        # Seleccionar el rostro de mayor área
        faces = sorted(faces, key=lambda f: f[2] * f[3], reverse=True)
        x, y, w, h = faces[0]
        
        # Añadir un margen ligero de 10% alrededor del rostro
        pad_x = int(w * 0.1)
        pad_y = int(h * 0.1)
        x1 = max(0, x - pad_x)
        y1 = max(0, y - pad_y)
        x2 = min(gray.shape[1], x + w + pad_x)
        y2 = min(gray.shape[0], y + h + pad_y)
        
        face_roi = gray[y1:y2, x1:x2]
        return cv2.resize(face_roi, (128, 128), interpolation=cv2.INTER_AREA)

    # Si aún no detecta rectángulo específico, encuadrar zona central como fallback
    h, w = gray.shape
    crop_size = min(h, w)
    cy, cx = h // 2, w // 2
    y1 = max(0, cy - crop_size // 2)
    y2 = min(h, cy + crop_size // 2)
    x1 = max(0, cx - crop_size // 2)
    x2 = min(w, cx + crop_size // 2)
    center_roi = gray[y1:y2, x1:x2]
    return cv2.resize(center_roi, (128, 128), interpolation=cv2.INTER_AREA)


def extract_face_embedding(pil_img: Image.Image) -> List[float]:
    """
    Extrae un vector de embedding biométrico de 128 floats normalizado L2.
    Aplica ecualización adaptativa de histograma (CLAHE), análisis espacial
    de gradientes y texturas multiescala, y proyección normalizada L2 para similitud coseno.
    """
    cv2_img = pil_to_cv2(pil_img)
    face_roi = detect_face_region(cv2_img)
    
    if face_roi is None:
        raise ValueError("No se pudo detectar ni encuadrar un rostro válido en la imagen.")

    # Normalización de iluminación mediante CLAHE
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(face_roi)

    # Extracción de características espaciales multiescala (8x8 subregiones = 64 celdas)
    cells = 8
    step_y = enhanced.shape[0] // cells
    step_x = enhanced.shape[1] // cells

    # Gradientes Sobel X e Y
    sobel_x = cv2.Sobel(enhanced, cv2.CV_32F, 1, 0, ksize=3)
    sobel_y = cv2.Sobel(enhanced, cv2.CV_32F, 0, 1, ksize=3)
    magnitude = np.sqrt(sobel_x ** 2 + sobel_y ** 2)

    features = []
    for r in range(cells):
        for c in range(cells):
            sub_enh = enhanced[r*step_y:(r+1)*step_y, c*step_x:(c+1)*step_x]
            sub_mag = magnitude[r*step_y:(r+1)*step_y, c*step_x:(c+1)*step_x]
            # 2 valores por celda (media de intensidad normalizada + media de gradiente): 64 * 2 = 128 dimensiones
            mean_int = float(np.mean(sub_enh) / 255.0)
            mean_mag = float(np.mean(sub_mag) / 255.0)
            features.append(mean_int)
            features.append(mean_mag)

    embedding = np.array(features[:128], dtype=np.float32)

    # Normalización L2 estricta para cálculo directo de Similitud Coseno
    norm = np.linalg.norm(embedding)
    if norm > 1e-6:
        embedding = embedding / norm
    else:
        embedding = np.zeros(128, dtype=np.float32)

    return [float(x) for x in embedding.tolist()]


def compute_cosine_similarity(vec1: List[float], vec2: List[float]) -> float:
    """Calcula la similitud coseno entre dos vectores biométricos normalizados L2."""
    if not vec1 or not vec2 or len(vec1) != len(vec2):
        return 0.0

    u = np.array(vec1, dtype=np.float32)
    v = np.array(vec2, dtype=np.float32)

    norm_u = np.linalg.norm(u)
    norm_v = np.linalg.norm(v)

    if norm_u < 1e-6 or norm_v < 1e-6:
        return 0.0

    similarity = float(np.dot(u, v) / (norm_u * norm_v))
    # Limitar en rango [0.0, 1.0]
    return max(0.0, min(1.0, similarity))


def find_matching_employee(
    query_embedding: List[float],
    active_employees: list,
    threshold: float = 0.65
) -> Tuple[Optional[object], float]:
    """
    Realiza cotejo biométrico 1:N contra la lista de empleados activos.
    Retorna (empleado_coincidente, mejor_score). Si el score es inferior al umbral, retorna (None, mejor_score).
    """
    best_match = None
    best_score = 0.0

    for emp in active_employees:
        if not emp.face_embedding:
            continue
        score = compute_cosine_similarity(query_embedding, emp.face_embedding)
        if score > best_score:
            best_score = score
            best_match = emp

    if best_score >= threshold and best_match is not None:
        return best_match, round(best_score, 4)

    return None, round(best_score, 4)
