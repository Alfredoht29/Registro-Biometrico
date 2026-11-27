"""
Servicio de Procesamiento de Imágenes, Reconocimiento Facial (OpenCV YuNet + SFace)
y Prueba de Vida Activa (Anti-Spoofing) On-Premise.
"""

import io
import re
import uuid
import base64
import logging
import threading
import urllib.request
from pathlib import Path
from typing import List, Tuple, Optional
import numpy as np
import cv2
from PIL import Image
from app.config import settings

logger = logging.getLogger("face_service")

# ==========================================
# Constantes Estrictas de Validación y Umbrales
# ==========================================
COSINE_THRESHOLD = 0.50       # Similitud mínima usando cv2.FaceRecognizerSF_FR_COSINE
MARGIN_THRESHOLD = 0.08       # Diferencia mínima obligatoria entre 1er y 2do candidato en 1:N
DUPLICATE_THRESHOLD = 0.48    # Umbral para bloquear enrolamiento duplicado del mismo rostro
LIVENESS_MATCH_THRESHOLD = 0.42  # Consistencia de identidad entre frame frontal y frame giro
MIN_DETECTION_SCORE = 0.85    # Confianza mínima del detector YuNet
MIN_FACE_SIZE_PX = 80         # Ancho y alto mínimo del rostro detectado en píxeles
MIN_SHARPNESS = 40.0          # Varianza mínima del Laplaciano para rechazar fotos borrosas
MIN_FRAME_DIFF = 3.0          # Diferencia media mínima entre frames para detectar imagen estática
MIN_YAW_CHANGE = 0.35         # Cambio mínimo en ratio nariz-ojos para validar giro 3D

# ==========================================
# Rutas y Carga de Modelos ONNX (YuNet + SFace)
# ==========================================
MODELS_DIR = Path(__file__).resolve().parent.parent.parent / "models"
YUNET_MODEL_PATH = MODELS_DIR / "face_detection_yunet_2023mar.onnx"
SFACE_MODEL_PATH = MODELS_DIR / "face_recognition_sface_2021dec.onnx"

YUNET_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_detection_yunet/face_detection_yunet_2023mar.onnx"
SFACE_URL = "https://github.com/opencv/opencv_zoo/raw/main/models/face_recognition_sface/face_recognition_sface_2021dec.onnx"

_model_lock = threading.Lock()
_detector = None
_recognizer = None


class FaceValidationError(ValueError):
    """Error de validación de calidad o detección de rostro (HTTP 400)."""
    pass


class AmbiguousMatchError(ValueError):
    """Error cuando dos registros tienen similitud demasiado cercana (HTTP 400/409)."""
    pass


class LivenessError(ValueError):
    """Error cuando falla la prueba de vida activa / anti-spoofing (HTTP 400)."""
    pass


def _ensure_models_loaded():
    """Garantiza que los modelos ONNX de YuNet y SFace estén en disco y cargados en memoria."""
    global _detector, _recognizer
    if _detector is not None and _recognizer is not None:
        return _detector, _recognizer

    MODELS_DIR.mkdir(parents=True, exist_ok=True)

    if not YUNET_MODEL_PATH.exists() or YUNET_MODEL_PATH.stat().st_size < 100_000:
        logger.info("Descargando modelo YuNet ONNX...")
        urllib.request.urlretrieve(YUNET_URL, str(YUNET_MODEL_PATH))

    if not SFACE_MODEL_PATH.exists() or SFACE_MODEL_PATH.stat().st_size < 10_000_000:
        logger.info("Descargando modelo SFace ONNX...")
        urllib.request.urlretrieve(SFACE_URL, str(SFACE_MODEL_PATH))

    _detector = cv2.FaceDetectorYN.create(
        model=str(YUNET_MODEL_PATH),
        config="",
        input_size=(320, 320),
        score_threshold=0.60,  # Capturamos candidatos >= 0.60 para reportar error descriptivo si < 0.85
        nms_threshold=0.3,
        top_k=5000
    )
    _recognizer = cv2.FaceRecognizerSF.create(
        model=str(SFACE_MODEL_PATH),
        config=""
    )
    return _detector, _recognizer


def decode_base64_image(base64_str: str) -> Image.Image:
    """Decodifica una imagen en formato base64 o data URL a una imagen PIL RGB."""
    if not base64_str or not isinstance(base64_str, str):
        raise FaceValidationError("No se proporcionó una imagen válida.")

    if "," in base64_str:
        base64_str = base64_str.split(",", 1)[1]

    base64_str = re.sub(r"\s+", "", base64_str)
    try:
        image_bytes = base64.b64decode(base64_str)
        image = Image.open(io.BytesIO(image_bytes))
        return image.convert("RGB")
    except Exception as exc:
        raise FaceValidationError(f"Formato de imagen inválido o corrupto: {str(exc)}")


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
    img_copy = pil_img.copy()
    max_size = (640, 640)
    img_copy.thumbnail(max_size, Image.Resampling.LANCZOS)

    filename = f"{filename_prefix}_{uuid.uuid4().hex[:10]}.jpg"
    dest_path = settings.FACES_DIR / filename

    img_copy.save(dest_path, format="JPEG", quality=85, optimize=True)

    rel_path = f"faces/{filename}"
    return str(dest_path), rel_path


def extract_face_and_embedding(cv2_img: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """
    Detecta un único rostro con YuNet, valida estrictamente confianza, tamaño y nitidez,
    alinea el rostro y extrae el vector biométrico de 128 dimensiones con SFace
    clonando la memoria con .copy().astype(np.float32).
    Retorna (embedding_1x128, face_row_15).
    """
    if cv2_img is None or cv2_img.size == 0:
        raise FaceValidationError("La imagen proporcionada está vacía.")

    h, w = cv2_img.shape[:2]

    with _model_lock:
        detector, recognizer = _ensure_models_loaded()
        detector.setInputSize((w, h))
        _, faces = detector.detect(cv2_img)

        if faces is None or len(faces) == 0:
            raise FaceValidationError(
                "No pudimos detectar tu rostro. Colócate frente a la cámara dentro del óvalo con buena iluminación."
            )

        if len(faces) > 1:
            raise FaceValidationError(
                f"Se detectaron {len(faces)} personas en cámara. Por seguridad, solo debe aparecer una persona a la vez."
            )

        face = faces[0].copy()
        det_score = float(face[14])
        if det_score < MIN_DETECTION_SCORE:
            raise FaceValidationError(
                "Tu rostro no se distingue con suficiente claridad. Evita contraluces, descubre tu rostro e intenta de nuevo."
            )

        x, y, box_w, box_h = int(face[0]), int(face[1]), int(face[2]), int(face[3])
        if box_w < MIN_FACE_SIZE_PX or box_h < MIN_FACE_SIZE_PX:
            raise FaceValidationError(
                "Estás demasiado lejos de la cámara. Acércate un poco más hasta encuadrar bien tu rostro."
            )

        # Validar nitidez (varianza del Laplaciano sobre el recorte en escala de grises)
        x1 = max(0, x)
        y1 = max(0, y)
        x2 = min(w, x + box_w)
        y2 = min(h, y + box_h)
        if x2 <= x1 or y2 <= y1:
            raise FaceValidationError("Centra tu rostro completamente dentro del recuadro de la cámara.")

        face_crop_gray = cv2.cvtColor(cv2_img[y1:y2, x1:x2], cv2.COLOR_BGR2GRAY)
        sharpness = float(cv2.Laplacian(face_crop_gray, cv2.CV_64F).var())
        if sharpness < MIN_SHARPNESS:
            raise FaceValidationError(
                "La imagen salió borrosa o desenfocada. Mantén tu cabeza estable un instante y limpia la lente si es necesario."
            )

        # Extracción SFace clonando buffer en memoria para evitar sobrescritura de OpenCV
        aligned = recognizer.alignCrop(cv2_img, face)
        embedding = recognizer.feature(aligned).copy().astype(np.float32).reshape(1, 128)

    return embedding, face


def extract_face_embedding(pil_img: Image.Image) -> List[float]:
    """
    Extrae el embedding biométrico SFace de 128 floats a partir de una imagen PIL.
    """
    cv2_img = pil_to_cv2(pil_img)
    embedding, _ = extract_face_and_embedding(cv2_img)
    return [float(x) for x in embedding.flatten().tolist()]


def compute_cosine_similarity(vec1, vec2) -> float:
    """
    Calcula la similitud coseno entre dos embeddings usando cv2.FaceRecognizerSF_FR_COSINE
    con deserialización estricta a np.float32 de forma (1, 128).
    """
    if vec1 is None or vec2 is None:
        return 0.0

    arr1 = np.asarray(vec1, dtype=np.float32)
    arr2 = np.asarray(vec2, dtype=np.float32)
    if arr1.size != 128 or arr2.size != 128:
        return 0.0

    emb1 = arr1.reshape(1, 128)
    emb2 = arr2.reshape(1, 128)

    with _model_lock:
        _, recognizer = _ensure_models_loaded()
        score = float(recognizer.match(emb1, emb2, cv2.FaceRecognizerSF_FR_COSINE))

    return score


def find_duplicate_employee(
    new_embedding,
    active_employees: list,
    duplicate_threshold: float = DUPLICATE_THRESHOLD
) -> Tuple[Optional[object], float]:
    """
    Verifica si el rostro ya está registrado en otro empleado activo (score >= 0.48).
    Retorna (empleado_existente, score) si hay duplicado, o (None, mejor_score).
    """
    new_emb = np.asarray(new_embedding, dtype=np.float32).reshape(1, 128)
    best_emp = None
    best_score = -1.0

    for emp in active_employees:
        if not emp.face_embedding:
            continue
        arr = np.asarray(emp.face_embedding, dtype=np.float32)
        if arr.size != 128:
            continue
        db_emb = arr.reshape(1, 128)
        score = compute_cosine_similarity(new_emb, db_emb)
        if score > best_score:
            best_score = score
            best_emp = emp

    if best_emp is not None and best_score >= duplicate_threshold:
        return best_emp, round(best_score, 4)

    return None, round(max(0.0, best_score), 4)


def find_matching_employee(
    query_embedding,
    active_employees: list,
    threshold: float = COSINE_THRESHOLD,
    margin_threshold: float = MARGIN_THRESHOLD
) -> Tuple[Optional[object], float]:
    """
    Realiza búsqueda biométrica 1:N estricta contra empleados activos:
    - Ordena candidatos de mayor a menor similitud coseno.
    - Rechaza si mejor_score < COSINE_THRESHOLD (0.50).
    - Rechaza por ambigüedad si (mejor_score - segundo_score) < MARGIN_THRESHOLD (0.08).
    """
    query_emb = np.asarray(query_embedding, dtype=np.float32).reshape(1, 128)
    candidates: List[Tuple[object, float]] = []

    for emp in active_employees:
        if not emp.face_embedding:
            continue
        arr = np.asarray(emp.face_embedding, dtype=np.float32)
        if arr.size != 128:
            continue
        db_emb = arr.reshape(1, 128)
        score = compute_cosine_similarity(query_emb, db_emb)
        candidates.append((emp, score))

    if not candidates:
        return None, 0.0

    # Ordenar de mayor a menor score
    candidates.sort(key=lambda item: item[1], reverse=True)
    best_emp, best_score = candidates[0]

    if best_score < threshold:
        return None, round(best_score, 4)

    if len(candidates) > 1:
        second_score = candidates[1][1]
        if (best_score - second_score) < margin_threshold:
            raise AmbiguousMatchError(
                "Coincidencia ambigua entre dos registros. Mejora la iluminación e intenta de nuevo."
            )

    return best_emp, round(best_score, 4)


def compute_yaw_ratio(face_row: np.ndarray) -> float:
    """
    Calcula la asimetría horizontal nariz-ojos usando los keypoints de YuNet:
    ojo_der_x = face[4], ojo_izq_x = face[6], nariz_x = face[8]
    """
    ojo_der_x = float(face_row[4])
    ojo_izq_x = float(face_row[6])
    nariz_x = float(face_row[8])
    return abs(nariz_x - ojo_der_x) / (abs(ojo_izq_x - nariz_x) + 1e-6)


def verify_liveness_and_extract_frontal(
    frame_frontal_b64: str,
    frame_giro_b64: str,
    expected_direction: str
) -> List[float]:
    """
    Ejecuta la validación Anti-Spoofing (Prueba de Vida Activa en 2 Pasos):
    1. Detección de frame congelado: np.mean(cv2.absdiff(img_frontal, img_giro)) < 3.0 -> rechaza.
    2. Consistencia de identidad: recognizer.match(emb1, emb2, FR_COSINE) >= 0.42.
    3. Verificación de giro 3D con keypoints de YuNet:
       cambio = ratio_giro - ratio_frontal
       - expected_direction == 'derecha' y cambio < 0.35 -> rechaza.
       - expected_direction == 'izquierda' y cambio > -0.35 -> rechaza.
    4. Retorna emb1 (frontal) como lista de 128 floats para la búsqueda 1:N.
    """
    pil_frontal = decode_base64_image(frame_frontal_b64)
    pil_giro = decode_base64_image(frame_giro_b64)

    img_frontal = pil_to_cv2(pil_frontal)
    img_giro = pil_to_cv2(pil_giro)

    # 1. Detección de frame congelado / imagen estática
    if img_frontal.shape != img_giro.shape:
        img_giro_cmp = cv2.resize(img_giro, (img_frontal.shape[1], img_frontal.shape[0]))
    else:
        img_giro_cmp = img_giro

    mean_diff = float(np.mean(cv2.absdiff(img_frontal, img_giro_cmp)))
    if mean_diff < MIN_FRAME_DIFF:
        raise LivenessError(
            "Se detectó una imagen fija sin movimiento real. Asegúrate de estar en vivo frente a la cámara."
        )

    # 2. Extraer embeddings y keypoints de ambos frames
    try:
        emb1, face1 = extract_face_and_embedding(img_frontal)
    except FaceValidationError as exc:
        raise FaceValidationError(f"En la captura inicial de frente: {str(exc)}")

    try:
        emb2, face2 = extract_face_and_embedding(img_giro)
    except FaceValidationError as exc:
        raise FaceValidationError(f"Al realizar el giro de cabeza: {str(exc)}")

    # Verificar consistencia de identidad entre ambos frames
    with _model_lock:
        _, recognizer = _ensure_models_loaded()
        identity_similarity = float(recognizer.match(emb1, emb2, cv2.FaceRecognizerSF_FR_COSINE))

    if identity_similarity < LIVENESS_MATCH_THRESHOLD:
        raise LivenessError(
            "No pudimos confirmar la continuidad de tu rostro durante el giro. Permanece frente a la cámara en ambos pasos."
        )

    # 3. Verificación de giro 3D (Keypoints de YuNet)
    ratio_frontal = compute_yaw_ratio(face1)
    ratio_giro = compute_yaw_ratio(face2)
    cambio = ratio_giro - ratio_frontal

    direction = (expected_direction or "").strip().lower()
    if direction not in ("izquierda", "derecha"):
        raise LivenessError("La instrucción de prueba de vida no fue válida. Inicia el escaneo nuevamente.")

    if direction == "derecha" and cambio < MIN_YAW_CHANGE:
        if cambio < -0.20:
            raise LivenessError(
                "Giraste la cabeza hacia la izquierda, pero se solicitó girar hacia la derecha. Intenta nuevamente."
            )
        raise LivenessError(
            "No alcanzamos a detectar el giro hacia la derecha. Gira levemente la cabeza hacia la derecha cuando aparezca la flecha."
        )

    if direction == "izquierda" and cambio > -MIN_YAW_CHANGE:
        if cambio > 0.20:
            raise LivenessError(
                "Giraste la cabeza hacia la derecha, pero se solicitó girar hacia la izquierda. Intenta nuevamente."
            )
        raise LivenessError(
            "No alcanzamos a detectar el giro hacia la izquierda. Gira levemente la cabeza hacia la izquierda cuando aparezca la flecha."
        )

    # 4. Superada la prueba de vida, retornar emb1 (frontal)
    return [float(x) for x in emb1.flatten().tolist()]
