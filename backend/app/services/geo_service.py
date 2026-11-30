"""
Servicio de Geolocalización Inversa On-Premise con soporte Offline y Caché en Memoria.
Resuelve coordenadas geográficas (latitud, longitud) a direcciones legibles en texto plano ('Calle, Ciudad, Estado')
previo al INSERT en PostgreSQL para cumplir con la inmutabilidad estricta de la tabla asistencias (sin UPDATE).
"""

import logging
from typing import Optional
import httpx
from app.config import settings

logger = logging.getLogger("geo_service")

# Cache en memoria para resolver en 0 ms coordenadas recurrentes del kiosko
_geo_cache = {}


def format_coords_fallback(latitude: Optional[float], longitude: Optional[float]) -> str:
    """Fallback local inmediato para entornos sin conexión o sin coordenadas válidas."""
    if latitude is None or longitude is None:
        return "Sede Principal On-Premise (Sin señal GPS)"
    return f"Instalación Local ({latitude:.4f}, {longitude:.4f}), Zona On-Premise"


def _parse_nominatim_payload(data: dict) -> str:
    addr = data.get("address", {})
    road = (
        addr.get("road")
        or addr.get("pedestrian")
        or addr.get("street")
        or addr.get("suburb")
        or "Calle Principal"
    )
    house_number = addr.get("house_number")
    street_part = f"{road} #{house_number}" if house_number else road

    city_part = (
        addr.get("city")
        or addr.get("town")
        or addr.get("municipality")
        or addr.get("village")
        or addr.get("county")
        or "Ciudad"
    )
    state_part = (
        addr.get("state")
        or addr.get("province")
        or addr.get("region")
        or addr.get("country")
        or "Estado"
    )
    return f"{street_part}, {city_part}, {state_part}"


def resolve_attendance_address(latitude: Optional[float], longitude: Optional[float]) -> str:
    """
    Resuelve la dirección en texto plano con timeout corto y caché en memoria,
    garantizando escritura única (INSERT inmutable) en PostgreSQL.
    """
    if latitude is None or longitude is None:
        return format_coords_fallback(None, None)

    cache_key = (round(latitude, 4), round(longitude, 4))
    if cache_key in _geo_cache:
        return _geo_cache[cache_key]

    url = "https://nominatim.openstreetmap.org/reverse"
    params = {
        "lat": latitude,
        "lon": longitude,
        "format": "jsonv2",
        "accept-language": "es",
    }
    headers = {"User-Agent": settings.NOMINATIM_USER_AGENT}

    try:
        with httpx.Client(timeout=1.8) as client:
            resp = client.get(url, params=params, headers=headers)
            if resp.status_code == 200:
                formatted_address = _parse_nominatim_payload(resp.json())
                _geo_cache[cache_key] = formatted_address
                return formatted_address
    except Exception as exc:
        logger.warning(f"Geolocalización online no disponible ({exc}). Aplicando fallback local.")

    fallback = format_coords_fallback(latitude, longitude)
    _geo_cache[cache_key] = fallback
    return fallback
