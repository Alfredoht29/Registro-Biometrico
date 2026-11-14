# Sistema On-Premise de Control de Asistencia Biométrico (Kiosko + Panel Admin)

Aplicación web integral para demostración técnica y despliegue productivo de control de asistencia biométrico facial, diseñada para operar **100% On-Premise** sin conexión obligatoria ni servicios cloud.

---

## 🏛️ Arquitectura del Sistema

El sistema consta de 2 contenedores orquestados mediante `docker-compose`:

1. **`backend` (FastAPI + Uvicorn 4 Workers):**
   * SQLite persistente en `./data/app.db` configurada obligatoriamente en **modo WAL** (`PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;`) para soportar alta concurrencia de escrituras simultáneas.
   * Procesamiento biométrico facial con OpenCV (`YuNet`/`SFace` + Haar Cascade) y similitud coseno 1:N.
   * Compresión de fotos a JPEG optimizados (~100-150 KB) persistidos en `./storage/faces/`.
   * Geolocalización inversa **no bloqueante**: responde al usuario en < 200 ms y resuelve la dirección en texto plano (`calle, ciudad, estado`) en segundo plano vía `BackgroundTasks` y `httpx.AsyncClient` (con fallback local offline).
   * Autenticación segura con **JWT**, hash de contraseñas con **bcrypt** y endpoint de recuperación con clave maestra (`ADMIN_MASTER_RECOVERY_PASSWORD`).
   * Placeholder listo para sincronización con terminales físicas **Hikvision MinMoe** vía ISAPI.

2. **`frontend` (React + Vite + React Router + Tailwind CSS + Nginx):**
   * **Ruta `/` (Kiosko Público):** Sin barra de navegación, con el **logo de la empresa en tamaño protagonista (`h-24` a `h-32`)**, selector de Entrada/Salida, cámara en vivo con soporte móvil (`playsInline`, `autoPlay`, `muted`), captura de coordenadas GPS y confirmación con nombre y hora. Incluye enlace discreto a administración en el pie.
   * **Ruta `/admin` (Panel Administrativo):**
     * Pantalla de login tradicional.
     * Modal "¿Olvidaste tu contraseña?" para recuperación con la clave maestra configurada en el `.env`.
     * Dashboard con Navbar/Sidebar:
       * **Registros de Asistencia:** Tabla en tiempo real con filtros por estado, búsqueda por colaborador y dirección en texto plano.
       * **Gestión de Colaboradores y Bajas:** Enrolamiento biométrico con cámara y gestión de bajas con motivo y fecha.
       * **Configuración Whitelabel:** Modificación en vivo del nombre de la empresa y logo visible en el kiosko.

---

## 🚀 Despliegue Rápido con Docker Compose

### 1. Variables de Entorno
Copia el archivo de ejemplo a `.env` y personaliza las contraseñas si lo deseas:
```bash
cp .env.example .env
```

Valores por defecto incluidos:
* `DEFAULT_ADMIN_USER=admin`
* `DEFAULT_ADMIN_PASS=Admin2026!`
* `ADMIN_MASTER_RECOVERY_PASSWORD=MasterRecoverySecret2026!`
* `JWT_SECRET_KEY=kiosko-onpremise-super-secret-jwt-key-change-in-production-2026`

### 2. Iniciar Contenedores
```bash
docker compose up -d --build
```

### 3. Acceder a las Interfaces
* **Kiosko de Marcaje Público:** `http://localhost` (o `http://<IP-DEL-SERVIDOR>`)
* **Panel Administrativo:** `http://localhost/admin`
* **Documentación Interactiva Swagger / OpenAPI:** `http://localhost:8000/docs`

---

## 🔑 Credenciales Iniciales y Recuperación

* **Usuario Administrador:** `admin`
* **Contraseña:** `Admin2026!`
* **Clave Maestra de Recuperación:** `MasterRecoverySecret2026!` (se valida contra la variable `ADMIN_MASTER_RECOVERY_PASSWORD` del `.env` del servidor en `/api/auth/recover`).
