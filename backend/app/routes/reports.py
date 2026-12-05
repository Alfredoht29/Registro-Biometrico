from fastapi import APIRouter, Depends, Query, Request
from fastapi.responses import Response
from sqlalchemy.orm import Session

from app.auth import get_current_admin, get_tenant_empresa_id
from app.config import settings
from app.database import get_db
from app.models import AdminUser
from app.services.report_service import (
    get_available_report_periods,
    build_monthly_report_data,
    generate_monthly_pdf_bytes,
    generate_monthly_excel_bytes,
)

router = APIRouter(prefix="/api/reports", tags=["Reportes y Exportaciones Mensuales"])


@router.get("/available-periods")
def list_available_periods(
    request: Request,
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """
    Devuelve la lista de meses y años que efectivamente cuentan con registros de asistencia
    en la empresa actual para poblar dinámicamente el selector de exportación en /admin.
    """
    empresa_id = get_tenant_empresa_id(request)
    return get_available_report_periods(db=db, empresa_id=empresa_id)


@router.get("/export/pdf")
def export_monthly_pdf(
    request: Request,
    year: int = Query(..., ge=2000, le=2100, description="Año del corte mensual (YYYY)"),
    month: int = Query(..., ge=1, le=12, description="Mes del corte mensual (1-12)"),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """
    Genera y descarga el reporte mensual de asistencia en PDF no modificable
    con cifrado AES-256 (lectura e impresión sin clave; edición bloqueada).
    """
    empresa_id = get_tenant_empresa_id(request)
    report_data = build_monthly_report_data(db=db, year=year, month=month, empresa_id=empresa_id)
    pdf_bytes = generate_monthly_pdf_bytes(
        report_data=report_data,
        owner_password=settings.PDF_OWNER_PASSWORD,
    )
    filename = f"reporte_asistencia_{year}_{month:02d}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )


@router.get("/export/excel")
def export_monthly_excel(
    request: Request,
    year: int = Query(..., ge=2000, le=2100, description="Año del corte mensual (YYYY)"),
    month: int = Query(..., ge=1, le=12, description="Mes del corte mensual (1-12)"),
    db: Session = Depends(get_db),
    current_admin: AdminUser = Depends(get_current_admin),
):
    """
    Genera y descarga el reporte mensual de asistencia en formato Excel (.xlsx)
    100% editable con tipos nativos de fecha/hora para análisis de datos interno.
    """
    empresa_id = get_tenant_empresa_id(request)
    report_data = build_monthly_report_data(db=db, year=year, month=month, empresa_id=empresa_id)
    xlsx_bytes = generate_monthly_excel_bytes(report_data=report_data)
    filename = f"reporte_asistencia_{year}_{month:02d}.xlsx"
    return Response(
        content=xlsx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "no-store",
        },
    )
