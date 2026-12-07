"""
Servicio de Reportes Mensuales de Asistencia:
- Cálculo exacto de cortes efectivos por empleado según fecha de alta (created_at) y baja (dismissed_at).
- Generación de PDF corporativo Whitelabel blindado contra edición con cifrado AES-256 (ReportLab + pypdf).
- Generación de Excel 100% editable con tipos nativos de fecha/hora para análisis interno (openpyxl).
"""

import calendar
import io
import logging
from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from typing import Dict, Any, List, Optional
from xml.sax.saxutils import escape as xml_escape

import httpx
from PIL import Image as PILImage
from sqlalchemy import extract, func
from sqlalchemy.orm import Session

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter, landscape
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    Image as RLImage,
)

from pypdf import PdfReader, PdfWriter
from pypdf.constants import UserAccessPermissions

from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

from app.config import settings
from app.models import Empleado, Asistencia, ConfiguracionTenant, Empresa

logger = logging.getLogger("report_service")

MONTH_NAMES_ES = {
    1: "Enero",
    2: "Febrero",
    3: "Marzo",
    4: "Abril",
    5: "Mayo",
    6: "Junio",
    7: "Julio",
    8: "Agosto",
    9: "Septiembre",
    10: "Octubre",
    11: "Noviembre",
    12: "Diciembre",
}

SOURCE_LABELS = {
    "web_mobile": "Web / Móvil",
    "minmoe_terminal": "Terminal MinMoe",
}



def _to_local(value):
    if value is None:
        return None
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(
        ZoneInfo(settings.APP_TIMEZONE)
    ).replace(tzinfo=None)


def _local_to_utc(value):
    return value.replace(
        tzinfo=ZoneInfo(settings.APP_TIMEZONE)
    ).astimezone(timezone.utc).replace(tzinfo=None)


def format_source_label(source: Optional[str]) -> str:
    if not source:
        return "Web / Móvil"
    return SOURCE_LABELS.get(source, source)


def get_available_report_periods(db: Session, empresa_id: Optional[int] = None) -> List[Dict[str, Any]]:
    """
    Retorna únicamente los meses y años que cuentan con al menos un registro real
    en la tabla asistencias, ordenados del más reciente al más antiguo.
    """
    local_ts = func.timezone(settings.APP_TIMEZONE, func.timezone("UTC", Asistencia.timestamp))
    year_col = extract("year", local_ts)
    month_col = extract("month", local_ts)

    query = db.query(
        year_col.label("year"),
        month_col.label("month"),
        func.count(Asistencia.id).label("records_count"),
    )
    if empresa_id is not None:
        query = query.filter(Asistencia.empresa_id == empresa_id)

    rows = (
        query
        .group_by(year_col, month_col)
        .order_by(year_col.desc(), month_col.desc())
        .all()
    )

    periods: List[Dict[str, Any]] = []
    for r in rows:
        yr = int(r.year)
        mo = int(r.month)
        count = int(r.records_count)
        if count <= 0:
            continue
        m_name = MONTH_NAMES_ES.get(mo, f"Mes {mo:02d}")
        periods.append(
            {
                "year": yr,
                "month": mo,
                "key": f"{yr}-{mo:02d}",
                "month_name": m_name,
                "label": f"{m_name} {yr}",
                "records_count": count,
            }
        )
    return periods


def build_monthly_report_data(
    db: Session, year: int, month: int, empresa_id: Optional[int] = None
) -> Dict[str, Any]:
    """
    Calcula el corte mensual exacto considerando fechas de alta y baja de cada colaborador:
    - Rango calendario: día 1 00:00:00 hasta último día del mes (28/29/30/31) 23:59:59.999999
    - Excluye empleados con created_at > fin_mes o dismissed_at < inicio_mes
    - inicio_efectivo = max(inicio_mes, employee.created_at)
    - fin_efectivo = min(fin_mes, employee.dismissed_at) si aplica baja, o fin_mes
    """
    last_day = calendar.monthrange(year, month)[1]
    inicio_mes = datetime(year, month, 1, 0, 0, 0)
    fin_mes = datetime(year, month, last_day, 23, 59, 59, 999999)
    fin_mes_display = datetime(year, month, last_day, 23, 59, 59)

    empresa = db.query(Empresa).filter(Empresa.id == empresa_id).first() if empresa_id is not None else None
    if empresa:
        company_name = empresa.name
        logo_url = (empresa.logo_url or "").strip()
        primary_color = (empresa.primary_color or "#2563eb").strip()
    else:
        tenant = db.query(ConfiguracionTenant).first()
        company_name = tenant.company_name if tenant else "Control de Asistencia Biométrico"
        logo_url = (tenant.logo_url or "").strip() if tenant else ""
        primary_color = (tenant.primary_color or "#2563eb").strip() if tenant else "#2563eb"

    emp_query = db.query(Empleado)
    if empresa_id is not None:
        emp_query = emp_query.filter(Empleado.empresa_id == empresa_id)
    all_employees: List[Empleado] = emp_query.order_by(Empleado.employee_code.asc()).all()

    # Pre-cargar todas las asistencias del mes calendario en una sola consulta indexada
    att_query = db.query(Asistencia).filter(
        Asistencia.timestamp >= _local_to_utc(inicio_mes), Asistencia.timestamp <= _local_to_utc(fin_mes)
    )
    if empresa_id is not None:
        att_query = att_query.filter(Asistencia.empresa_id == empresa_id)
    month_attendances: List[Asistencia] = att_query.order_by(Asistencia.timestamp.asc()).all()

    att_by_emp: Dict[int, List[Asistencia]] = {}
    for att in month_attendances:
        att_by_emp.setdefault(att.employee_id, []).append(att)

    employee_summaries: List[Dict[str, Any]] = []
    detail_rows: List[Dict[str, Any]] = []

    for emp in all_employees:
        # Excluir si la alta fue posterior al cierre del mes
        if _to_local(emp.created_at) > fin_mes:
            continue
        # Excluir si la baja ocurrió antes del inicio del mes
        if emp.dismissed_at is not None and _to_local(emp.dismissed_at) < inicio_mes:
            continue

        inicio_efectivo = max(inicio_mes, _to_local(emp.created_at))
        fin_efectivo = (
            min(fin_mes, _to_local(emp.dismissed_at)) if emp.dismissed_at is not None else fin_mes
        )

        if inicio_efectivo > fin_efectivo:
            continue

        periodo_str = (
            f"{inicio_efectivo.strftime('%d/%m/%Y')} - {fin_efectivo.strftime('%d/%m/%Y')}"
        )

        emp_records = [
            att
            for att in att_by_emp.get(emp.id, [])
            if inicio_efectivo <= _to_local(att.timestamp) <= fin_efectivo
        ]

        dias_activos = max(1, (fin_efectivo.date() - inicio_efectivo.date()).days + 1)
        dias_con_marcaje = len({_to_local(att.timestamp).date() for att in emp_records})
        dias_sin_marcaje = max(0, dias_activos - dias_con_marcaje)
        entradas_count = sum(1 for att in emp_records if att.status == "IN")
        salidas_count = sum(1 for att in emp_records if att.status == "OUT")

        estado_mes = (
            "Baja en el mes"
            if (emp.dismissed_at is not None and _to_local(emp.dismissed_at) <= fin_mes)
            else ("Activo" if emp.is_active else "Activo en corte")
        )

        employee_summaries.append(
            {
                "employee_id": emp.id,
                "employee_code": emp.employee_code,
                "employee_name": emp.full_name,
                "created_at": _to_local(emp.created_at),
                "dismissed_at": _to_local(emp.dismissed_at),
                "estado_mes": estado_mes,
                "inicio_efectivo": inicio_efectivo,
                "fin_efectivo": fin_efectivo,
                "periodo_corte": periodo_str,
                "dias_activos": dias_activos,
                "dias_con_marcaje": dias_con_marcaje,
                "dias_sin_marcaje": dias_sin_marcaje,
                "entradas": entradas_count,
                "salidas": salidas_count,
                "total_marcajes": len(emp_records),
            }
        )

        for att in emp_records:
            detail_rows.append(
                {
                    "attendance_id": att.id,
                    "employee_code": emp.employee_code,
                    "employee_name": emp.full_name,
                    "created_at": _to_local(emp.created_at),
                    "periodo_corte": periodo_str,
                    "timestamp": _to_local(att.timestamp),
                    "status": att.status,
                    "status_label": "Entrada" if att.status == "IN" else "Salida",
                    "source": att.source,
                    "source_label": format_source_label(att.source),
                    "latitude": att.latitude,
                    "longitude": att.longitude,
                    "maps_url": att.maps_url,
                    "location_address": att.location_address or "Sin dirección registrada",
                }
            )

    # Ordenar el detalle cronológicamente (y por código de empleado en caso de empate)
    detail_rows.sort(key=lambda r: (r["timestamp"], r["employee_code"]))

    month_name = MONTH_NAMES_ES.get(month, f"Mes {month:02d}")
    return {
        "year": year,
        "month": month,
        "month_name": month_name,
        "period_title": f"{month_name} {year}",
        "inicio_mes": inicio_mes,
        "fin_mes": fin_mes_display,
        "company_name": company_name,
        "logo_url": logo_url,
        "primary_color": primary_color,
        "generated_at": _to_local(datetime.utcnow()),
        "employee_summaries": employee_summaries,
        "detail_rows": detail_rows,
        "total_employees": len(employee_summaries),
        "total_records": len(detail_rows),
        "total_in": sum(1 for r in detail_rows if r["status"] == "IN"),
        "total_out": sum(1 for r in detail_rows if r["status"] == "OUT"),
    }


def _load_logo_flowable(logo_url: str) -> Optional[RLImage]:
    """Carga de forma segura el logo corporativo (local o HTTP) redimensionado para el encabezado PDF."""
    if not logo_url:
        return None
    try:
        raw_bytes = None
        if logo_url.startswith("/storage/"):
            rel = logo_url.replace("/storage/", "", 1)
            local_path = settings.STORAGE_DIR / rel
            if local_path.exists():
                raw_bytes = local_path.read_bytes()
        elif logo_url.startswith("http://") or logo_url.startswith("https://"):
            with httpx.Client(timeout=2.0, follow_redirects=True) as client:
                resp = client.get(logo_url)
                if resp.status_code == 200:
                    raw_bytes = resp.content

        if not raw_bytes:
            return None

        pil_img = PILImage.open(io.BytesIO(raw_bytes)).convert("RGBA")
        w, h = pil_img.size
        if w <= 0 or h <= 0:
            return None

        max_h = 42.0
        max_w = 120.0
        scale = min(max_w / w, max_h / h)
        out_buf = io.BytesIO()
        pil_img.save(out_buf, format="PNG")
        out_buf.seek(0)
        return RLImage(out_buf, width=w * scale, height=h * scale)
    except Exception as exc:
        logger.warning(f"No se pudo incrustar logo en PDF ({exc}); usando encabezado tipográfico.")
        return None


def _parse_hex_color(hex_str: str, fallback: str = "#1e293b") -> colors.Color:
    try:
        cleaned = (hex_str or "").strip()
        if cleaned.startswith("#") and len(cleaned) in (4, 7):
            return colors.HexColor(cleaned)
    except Exception:
        pass
    return colors.HexColor(fallback)


def generate_monthly_pdf_bytes(report_data: Dict[str, Any], owner_password: str) -> bytes:
    """
    Genera el PDF de corte mensual con ReportLab y aplica cifrado AES-256 con pypdf:
    - Lectura e impresión sin contraseña (user_password="").
    - Bloqueo total contra modificación, edición de contenido, formularios y extracción.
    """
    raw_buffer = io.BytesIO()
    page_size = landscape(letter)

    doc = SimpleDocTemplate(
        raw_buffer,
        pagesize=page_size,
        leftMargin=0.45 * inch,
        rightMargin=0.45 * inch,
        topMargin=0.50 * inch,
        bottomMargin=0.55 * inch,
        title=f"Reporte de Asistencia - {report_data['period_title']}",
        author=report_data["company_name"],
    )

    styles = getSampleStyleSheet()
    brand_color = _parse_hex_color(report_data.get("primary_color"), "#2563eb")
    slate_900 = colors.HexColor("#0f172a")
    slate_700 = colors.HexColor("#334155")
    slate_500 = colors.HexColor("#64748b")
    slate_200 = colors.HexColor("#e2e8f0")
    slate_100 = colors.HexColor("#f1f5f9")
    slate_50 = colors.HexColor("#f8fafc")
    emerald_700 = colors.HexColor("#047857")
    amber_700 = colors.HexColor("#b45309")

    company_style = ParagraphStyle(
        "CompanyTitle",
        parent=styles["Heading1"],
        fontName="Helvetica-Bold",
        fontSize=15,
        leading=18,
        textColor=slate_900,
        spaceAfter=2,
    )
    subtitle_style = ParagraphStyle(
        "ReportSubtitle",
        parent=styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=10.5,
        leading=13,
        textColor=brand_color,
        spaceAfter=2,
    )
    meta_style = ParagraphStyle(
        "MetaText",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=11,
        textColor=slate_500,
    )
    section_style = ParagraphStyle(
        "SectionHeading",
        parent=styles["Heading2"],
        fontName="Helvetica-Bold",
        fontSize=10.5,
        leading=14,
        textColor=slate_900,
        spaceBefore=10,
        spaceAfter=6,
    )
    cell_style = ParagraphStyle(
        "CellText",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=7.8,
        leading=10,
        textColor=slate_700,
    )
    cell_bold_style = ParagraphStyle(
        "CellBoldText",
        parent=cell_style,
        fontName="Helvetica-Bold",
        textColor=slate_900,
    )

    story = []

    # 1. Encabezado Corporativo Whitelabel
    logo_flowable = _load_logo_flowable(report_data.get("logo_url", ""))
    period_range_str = (
        f"{report_data['inicio_mes'].strftime('%d/%m/%Y %H:%M:%S')} al "
        f"{report_data['fin_mes'].strftime('%d/%m/%Y %H:%M:%S')}"
    )
    header_info = [
        Paragraph(xml_escape(report_data["company_name"]), company_style),
        Paragraph(
            xml_escape(f"REPORTE DE AUDITORÍA MENSUAL — {report_data['period_title'].upper()}"),
            subtitle_style,
        ),
        Paragraph(
            xml_escape(
                f"Rango calendario del corte: {period_range_str}  |  "
                f"Generado (hora de Veracruz): {report_data['generated_at'].strftime('%d/%m/%Y %H:%M:%S')}"
            ),
            meta_style,
        ),
    ]

    badge_para = Paragraph(
        "<b>DOCUMENTO DE AUDITORÍA</b><br/>"
        "<font size='7' color='#475569'>Cifrado AES-256 • Inmutable<br/>Solo Lectura e Impresión</font>",
        ParagraphStyle(
            "AuditBadge",
            parent=styles["Normal"],
            fontName="Helvetica",
            fontSize=8,
            leading=10,
            alignment=2,
            textColor=emerald_700,
        ),
    )

    if logo_flowable:
        header_table = Table(
            [[logo_flowable, header_info, badge_para]],
            colWidths=[1.35 * inch, 6.65 * inch, 2.1 * inch],
        )
    else:
        header_table = Table(
            [[header_info, badge_para]],
            colWidths=[8.0 * inch, 2.1 * inch],
        )

    header_table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
                ("LINEBELOW", (0, 0), (-1, 0), 1.5, brand_color),
            ]
        )
    )
    story.append(header_table)
    story.append(Spacer(1, 10))

    # Barra resumen KPIs
    kpi_data = [
        [
            f"Colaboradores en Corte: {report_data['total_employees']}",
            f"Total Marcajes: {report_data['total_records']}",
            f"Entradas (IN): {report_data['total_in']}",
            f"Salidas (OUT): {report_data['total_out']}",
        ]
    ]
    kpi_table = Table(kpi_data, colWidths=[2.525 * inch] * 4)
    kpi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), slate_100),
                ("BOX", (0, 0), (-1, -1), 0.5, slate_200),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, slate_200),
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8.5),
                ("TEXTCOLOR", (0, 0), (-1, -1), slate_900),
                ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(kpi_table)

    # 2. Resumen por Colaborador (Corte Efectivo dentro del Mes)
    story.append(
        Paragraph(
            "1. Resumen por Colaborador (Periodo Efectivo Según Alta / Baja)",
            section_style,
        )
    )

    summaries = report_data["employee_summaries"]
    if not summaries:
        story.append(
            Paragraph(
                "No existen colaboradores con periodo activo durante el mes seleccionado.",
                cell_style,
            )
        )
    else:
        sum_rows = [
            [
                "Código",
                "Colaborador",
                "Estado",
                "Fecha Alta",
                "Periodo Efectivo en Corte",
                "Días Corte",
                "Días c/ Marca",
                "Días s/ Marca",
                "Entradas / Salidas",
            ]
        ]
        for s in summaries:
            sum_rows.append(
                [
                    Paragraph(xml_escape(s["employee_code"]), cell_bold_style),
                    Paragraph(xml_escape(s["employee_name"]), cell_style),
                    s["estado_mes"],
                    s["created_at"].strftime("%d/%m/%Y"),
                    s["periodo_corte"],
                    str(s["dias_activos"]),
                    str(s["dias_con_marcaje"]),
                    str(s["dias_sin_marcaje"]),
                    f"{s['entradas']} IN / {s['salidas']} OUT",
                ]
            )

        sum_table = Table(
            sum_rows,
            colWidths=[
                0.95 * inch,
                2.05 * inch,
                0.95 * inch,
                0.85 * inch,
                1.65 * inch,
                0.78 * inch,
                0.88 * inch,
                0.88 * inch,
                1.11 * inch,
            ],
            repeatRows=1,
        )
        sum_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), slate_900),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 8),
                    ("FONTSIZE", (0, 1), (-1, -1), 7.8),
                    ("TEXTCOLOR", (0, 1), (-1, -1), slate_700),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, slate_50]),
                    ("GRID", (0, 0), (-1, -1), 0.4, slate_200),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ALIGN", (3, 0), (-1, -1), "CENTER"),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(sum_table)

    # 3. Detalle de Entradas y Salidas con Dirección en Texto Plano
    story.append(Spacer(1, 8))
    story.append(
        Paragraph(
            "2. Detalle Cronológico de Entradas y Salidas (Inmutable)",
            section_style,
        )
    )

    details = report_data["detail_rows"]
    if not details:
        story.append(
            Paragraph(
                "No se registraron entradas ni salidas dentro de los periodos efectivos de este mes.",
                cell_style,
            )
        )
    else:
        det_rows = [
            [
                "Código",
                "Colaborador",
                "Periodo en Corte",
                "Fecha",
                "Hora",
                "Tipo",
                "Origen",
                "Dirección (Texto Plano)",
            ]
        ]
        for idx, d in enumerate(details):
            tipo_color = "#047857" if d["status"] == "IN" else "#b45309"
            tipo_para = Paragraph(
                f"<font color='{tipo_color}'><b>{xml_escape(d['status_label'])}</b></font>",
                cell_style,
            )
            loc_html = xml_escape(d["location_address"])
            if d.get("maps_url") and d.get("latitude") is not None and d.get("longitude") is not None:
                coords_str = f"{d['latitude']:.6f}, {d['longitude']:.6f}"
                safe_url = xml_escape(d["maps_url"])
                loc_html += (
                    f"<br/><font size='6.8' color='#2563eb'>"
                    f"<link href='{safe_url}'>Google Maps ({coords_str})</link>"
                    f"</font>"
                )
            det_rows.append(
                [
                    Paragraph(xml_escape(d["employee_code"]), cell_bold_style),
                    Paragraph(xml_escape(d["employee_name"]), cell_style),
                    d["periodo_corte"],
                    d["timestamp"].strftime("%d/%m/%Y"),
                    d["timestamp"].strftime("%H:%M:%S"),
                    tipo_para,
                    d["source_label"],
                    Paragraph(loc_html, cell_style),
                ]
            )

        det_table = Table(
            det_rows,
            colWidths=[
                0.90 * inch,
                1.75 * inch,
                1.45 * inch,
                0.80 * inch,
                0.72 * inch,
                0.68 * inch,
                1.00 * inch,
                2.80 * inch,
            ],
            repeatRows=1,
        )
        det_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, 0), slate_900),
                    ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                    ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                    ("FONTSIZE", (0, 0), (-1, 0), 8),
                    ("FONTSIZE", (0, 1), (-1, -1), 7.6),
                    ("TEXTCOLOR", (0, 1), (-1, -1), slate_700),
                    ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, slate_50]),
                    ("GRID", (0, 0), (-1, -1), 0.4, slate_200),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ALIGN", (2, 0), (6, -1), "CENTER"),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                ]
            )
        )
        story.append(det_table)

    def _draw_footer(canvas_obj, doc_obj):
        canvas_obj.saveState()
        canvas_obj.setStrokeColor(slate_200)
        canvas_obj.setLineWidth(0.5)
        canvas_obj.line(
            doc_obj.leftMargin,
            0.40 * inch,
            page_size[0] - doc_obj.rightMargin,
            0.40 * inch,
        )
        canvas_obj.setFont("Helvetica", 7.5)
        canvas_obj.setFillColor(slate_500)
        canvas_obj.drawString(
            doc_obj.leftMargin,
            0.25 * inch,
            f"{report_data['company_name']} • Corte Mensual {report_data['period_title']} • Auditoría Protegida AES-256 (No Modificable)",
        )
        canvas_obj.drawRightString(
            page_size[0] - doc_obj.rightMargin,
            0.25 * inch,
            f"Página {doc_obj.page}",
        )
        canvas_obj.restoreState()

    doc.build(story, onFirstPage=_draw_footer, onLaterPages=_draw_footer)

    # 4. Protección Criptográfica AES-256 contra Edición (pypdf)
    raw_buffer.seek(0)
    reader = PdfReader(raw_buffer)
    writer = PdfWriter()
    for page in reader.pages:
        writer.add_page(page)

    writer.add_metadata(
        {
            "/Title": f"Reporte de Asistencia - {report_data['period_title']}",
            "/Author": report_data["company_name"],
            "/Subject": "Reporte Mensual de Auditoría Inmutable (AES-256)",
            "/Creator": "Sistema Biométrico On-Premise",
        }
    )

    # Permitir ÚNICAMENTE lectura e impresión; bloquear edición, modificación, formularios y extracción
    allowed_permissions = (
        UserAccessPermissions.PRINT | UserAccessPermissions.PRINT_TO_REPRESENTATION
    )
    effective_owner_pwd = owner_password or settings.PDF_OWNER_PASSWORD or "AuditOwnerSecret2026!"

    writer.encrypt(
        user_password="",
        owner_password=effective_owner_pwd,
        permissions_flag=allowed_permissions,
        algorithm="AES-256",
    )

    encrypted_buffer = io.BytesIO()
    writer.write(encrypted_buffer)
    return encrypted_buffer.getvalue()


def _auto_adjust_columns(ws, min_width: int = 12, max_width: int = 55) -> None:
    """Ajusta automáticamente el ancho de todas las columnas de una hoja openpyxl."""
    for col_cells in ws.columns:
        col_idx = col_cells[0].column
        col_letter = get_column_letter(col_idx)
        max_len = 0
        for cell in col_cells:
            val = cell.value
            if val is None:
                continue
            if isinstance(val, datetime):
                text_len = 19
            elif hasattr(val, "strftime"):
                text_len = 12
            else:
                text_len = len(str(val))
            if text_len > max_len:
                max_len = text_len
        ws.column_dimensions[col_letter].width = max(min_width, min(max_len + 4, max_width))


def generate_monthly_excel_bytes(report_data: Dict[str, Any]) -> bytes:
    """
    Genera un archivo .xlsx 100% editable (sin contraseñas ni bloqueo de hojas)
    con tipos de datos nativos de Excel (fechas y horas reales) para análisis interno.
    """
    wb = Workbook()

    header_fill = PatternFill(start_color="0F172A", end_color="0F172A", fill_type="solid")
    zebra_fill = PatternFill(start_color="F8FAFC", end_color="F8FAFC", fill_type="solid")
    in_fill = PatternFill(start_color="ECFDF5", end_color="ECFDF5", fill_type="solid")
    out_fill = PatternFill(start_color="FFFBEB", end_color="FFFBEB", fill_type="solid")

    header_font = Font(name="Calibri", size=11, bold=True, color="FFFFFF")
    body_font = Font(name="Calibri", size=10.5, color="1E293B")
    bold_font = Font(name="Calibri", size=10.5, bold=True, color="0F172A")
    in_font = Font(name="Calibri", size=10.5, bold=True, color="047857")
    out_font = Font(name="Calibri", size=10.5, bold=True, color="B45309")

    thin_side = Side(style="thin", color="E2E8F0")
    cell_border = Border(left=thin_side, right=thin_side, top=thin_side, bottom=thin_side)

    # =========================================================
    # Hoja 1 (Principal): Detalle de Asistencias Editable
    # =========================================================
    ws = wb.active
    ws.title = "Detalle de Asistencias"
    ws.protection.sheet = False

    headers = [
        "Código",
        "Empleado",
        "Fecha Alta",
        "Periodo en Corte",
        "Fecha",
        "Hora",
        "Tipo (Entrada/Salida)",
        "Origen",
        "Dirección",
        "Google Maps / Coordenadas",
    ]
    ws.append(headers)

    for col_idx in range(1, len(headers) + 1):
        c = ws.cell(row=1, column=col_idx)
        c.fill = header_fill
        c.font = header_font
        c.alignment = Alignment(horizontal="center", vertical="center")
        c.border = cell_border
    ws.row_dimensions[1].height = 24

    for idx, row in enumerate(report_data["detail_rows"], start=2):
        ts: datetime = row["timestamp"]
        created_dt: datetime = row["created_at"]

        maps_url = row.get("maps_url")
        ws.append(
            [
                row["employee_code"],
                row["employee_name"],
                created_dt.date(),                      # Fecha nativa de Excel
                row["periodo_corte"],
                ts.date(),                              # Fecha nativa de Excel
                ts.time().replace(microsecond=0),       # Hora nativa de Excel
                row["status_label"],
                row["source_label"],
                row["location_address"],
                maps_url or "Sin coordenadas GPS",
            ]
        )

        is_even = idx % 2 == 0
        for col_idx in range(1, len(headers) + 1):
            c = ws.cell(row=idx, column=col_idx)
            c.font = bold_font if col_idx == 1 else body_font
            c.border = cell_border
            if is_even:
                c.fill = zebra_fill

            if col_idx in (3, 5):
                c.number_format = "dd/mm/yyyy"
                c.alignment = Alignment(horizontal="center", vertical="center")
            elif col_idx == 6:
                c.number_format = "hh:mm:ss"
                c.alignment = Alignment(horizontal="center", vertical="center")
            elif col_idx in (1, 4, 8):
                c.alignment = Alignment(horizontal="center", vertical="center")
            elif col_idx == 7:
                c.alignment = Alignment(horizontal="center", vertical="center")
                if row["status"] == "IN":
                    c.fill = in_fill
                    c.font = in_font
                else:
                    c.fill = out_fill
                    c.font = out_font
            elif col_idx == 10 and maps_url:
                c.hyperlink = maps_url
                c.font = Font(name="Calibri", size=10.5, color="2563EB", underline="single")
                c.alignment = Alignment(horizontal="left", vertical="center")
            else:
                c.alignment = Alignment(horizontal="left", vertical="center")

        ws.row_dimensions[idx].height = 20

    last_detail_row = max(1, len(report_data["detail_rows"]) + 1)
    ws.auto_filter.ref = f"A1:J{last_detail_row}"
    ws.freeze_panes = "A2"
    _auto_adjust_columns(ws)

    # =========================================================
    # Hoja 2: Resumen por Empleado (Cortes Efectivos del Mes)
    # =========================================================
    ws_sum = wb.create_sheet(title="Resumen Corte Mensual")
    ws_sum.protection.sheet = False

    sum_headers = [
        "Empresa",
        "Mes de Corte",
        "Código",
        "Empleado",
        "Estado en Corte",
        "Fecha Alta",
        "Fecha Baja",
        "Periodo en Corte",
        "Días Activos en Corte",
        "Días con Marcaje",
        "Días sin Marcaje (en Corte)",
        "Entradas",
        "Salidas",
        "Total Marcajes",
    ]
    ws_sum.append(sum_headers)

    for col_idx in range(1, len(sum_headers) + 1):
        c = ws_sum.cell(row=1, column=col_idx)
        c.fill = header_fill
        c.font = header_font
        c.alignment = Alignment(horizontal="center", vertical="center")
        c.border = cell_border
    ws_sum.row_dimensions[1].height = 24

    for idx, s in enumerate(report_data["employee_summaries"], start=2):
        ws_sum.append(
            [
                report_data["company_name"],
                report_data["period_title"],
                s["employee_code"],
                s["employee_name"],
                s["estado_mes"],
                s["created_at"].date(),
                s["dismissed_at"].date() if s["dismissed_at"] else None,
                s["periodo_corte"],
                s["dias_activos"],
                s["dias_con_marcaje"],
                s["dias_sin_marcaje"],
                s["entradas"],
                s["salidas"],
                s["total_marcajes"],
            ]
        )

        is_even = idx % 2 == 0
        for col_idx in range(1, len(sum_headers) + 1):
            c = ws_sum.cell(row=idx, column=col_idx)
            c.font = bold_font if col_idx == 3 else body_font
            c.border = cell_border
            if is_even:
                c.fill = zebra_fill

            if col_idx in (6, 7) and c.value is not None:
                c.number_format = "dd/mm/yyyy"
                c.alignment = Alignment(horizontal="center", vertical="center")
            elif col_idx in (2, 3, 5, 8, 9, 10, 11, 12, 13, 14):
                c.alignment = Alignment(horizontal="center", vertical="center")
            else:
                c.alignment = Alignment(horizontal="left", vertical="center")

        ws_sum.row_dimensions[idx].height = 20

    last_sum_row = max(1, len(report_data["employee_summaries"]) + 1)
    ws_sum.auto_filter.ref = f"A1:N{last_sum_row}"
    ws_sum.freeze_panes = "A2"
    _auto_adjust_columns(ws_sum)

    out_stream = io.BytesIO()
    wb.save(out_stream)
    return out_stream.getvalue()
