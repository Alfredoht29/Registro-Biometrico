"""
Servicio de Integración con Hikvision MinMoe (ISAPI Placeholder).
Permite sincronizar usuarios y fotos faciales directamente a terminales biométricas físicas.
"""

import logging

logger = logging.getLogger("minmoe_service")

class MinMoeClient:
    def __init__(self, host: str = "192.168.1.100", username: str = "admin", password: str = ""):
        self.host = host
        self.auth = (username, password)
    
    def sync_employee(self, employee_code: str, name: str, photo_path: str) -> bool:
        """
        PLACEHOLDER: Sincroniza usuario y foto a la terminal MinMoe vía ISAPI.
        Endpoints a implementar en el futuro:
        - POST /ISAPI/AccessControl/UserInfo/Record?format=json
        - PUT /ISAPI/Intelligent/FDLib/FaceDataRecord?format=json
        """
        logger.info(f"[MinMoe Placeholder] Sincronizando empleado {employee_code} ({name}) a la terminal {self.host}.")
        print(f"[MinMoe Placeholder] Sincronizando empleado {employee_code} ({name}) a la terminal.")
        return True

    def delete_employee(self, employee_code: str) -> bool:
        """
        PLACEHOLDER: Elimina o deshabilita usuario en la terminal MinMoe vía ISAPI.
        Endpoints a implementar en el futuro:
        - PUT /ISAPI/AccessControl/UserInfo/SetUp?format=json (o DELETE)
        - DELETE /ISAPI/Intelligent/FDLib/FDSearch/Delete
        """
        logger.info(f"[MinMoe Placeholder] Deshabilitando empleado {employee_code} en la terminal {self.host}.")
        print(f"[MinMoe Placeholder] Deshabilitando empleado {employee_code} en la terminal.")
        return True

minmoe_client = MinMoeClient()
