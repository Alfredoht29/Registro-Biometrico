"""
Servicio de Geolocalización Inversa Asíncrono No Bloqueante On-Premise con soporte Offline.
Resuelve coordenadas geográficas (latitud, longitud) a direcciones legibles en texto plano ('Calle, Ciudad, Estado')
utilizando BackgroundTasks con httpx.AsyncClient contra Nominatim/OSM.
"""

import logging
from typing import Optional
import httpx
from sqlalchemy.orm import Session
from app.config import settings
from app.database import SessionLocal
from app.models import Asistencia

logger = logging.getLogger("geo_service")

# Cache en memoria para evitar consultas redundantes a las mismas coordenadas
_geo_cache = {}

def format_coords_fallback(latitude: Optional[float], longitude: Optional[float]) -> str:
    """Fallback local para entornos sin conexión o sin coordenadas válidas."""
    if latitude is None or longitude is None:
        return "Sede Principal On-Premise (Sin señal GPS)"
    return f"Instalación Local ({latitude:.4f}, {longitude:.4f}), Zona On-Premise"

async def resolve_address_from_osm(latitude: float, longitude: float) -> str:
    """
    Consulta asíncrona a Nominatim / OpenStreetMap con timeout corto y User-Agent identificado.
    """
    cache_key = (round(latitude, 4), round(longitude, 4))
    if cache_key in _geo_cache:
        return _geo_cache[cache_key]

    url = "https://nominatim.openstreetmap.org/reverse"
    params = {
        "lat": latitude,
        "lon": longitude,
        "format": "jsonv2",
        "accept-language": "es"
    }
    headers = {
        "User-Agent": settings.NOMINATIM_USER_AGENT
    }

    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(url, params=params, headers=headers)
            if resp.status_code == 200:
                data = resp.json()
                addr = data.get("address", {})
                
                road = addr.get("road") or addr.get("pedestrian") or addr.get("street") or addr.get("suburb") or "Calle Principal"
                house_number = addr.get("house_number")
                street_part = f"{road} #{house_number}" if house_number else road
                
                city_part = addr.get("city") or addr.get("town") or addr.get("municipality") or addr.get("village") or addr.get("county") or "Ciudad"
                state_part = addr.get("state") or addr.get("province") or addr.get("region") or addr.get("country") or "Estado"
                
                formatted_address = f"{street_part}, {city_part}, {state_part}"
                _geo_cache[cache_key] = formatted_address
                return formatted_address
    except Exception as exc:
        logger.warning(f"Error resolviendo coordenadas online: {exc}. Usando fallback offline.")

    fallback = format_coords_fallback(latitude, longitude)
    _geo_cache[cache_key] = fallback
    return fallback

async def background_resolve_attendance_address(attendance_id: int, latitude: Optional[float], longitude: Optional[float]):
    """
    Tarea en segundo plano que resuelve la dirección de manera asíncrona sin bloquear
    la respuesta inmediata del check-in, y actualiza el registro en la base de datos.
    """
    if latitude is None or longitude is None:
        resolved_address = format_coords_fallback(None, None)
    else:
        resolved_address = await resolve_address_from_osm(latitude, longitude)

    # Actualizar registro en SQLite
    db: Session = SessionLocal()
    try:
        attendance = db.query(Asistencia).filter(Asistencia.id == attendance_id).first()
        if attendance:
            attendance.location_address = resolved_address
            db.commit()
            logger.info(f"[Geo Background] Dirección resuelta para asistencia #{attendance_id}: {resolved_address}")
    except Exception as exc:
        db.rollback()
        logger.error(f"[Geo Background] Error guardando dirección resuelta para asistencia #{attendance_id}: {exc}")
    finally:
        db.close()
