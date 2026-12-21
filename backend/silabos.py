import io
import re
import unicodedata
from dataclasses import dataclass
from decimal import Decimal

import pdfplumber
from pdfminer.pdfdocument import PDFEncryptionError, PDFPasswordIncorrect
from pdfminer.pdfexceptions import PDFException
from pdfminer.psparser import PSException

MAX_BYTES = 8 * 1024 * 1024
MAX_FILES = 16
MAX_PAGES = 24
COURSE_ALIASES = {
    "estructuras de datos ii": "EDA",
    "propuesta de investigacion": "PI",
    "gestion de operaciones": "GO",
    "gestion de proyectos": "GP",
    "planeamiento estrategico": "PE",
}
COURSE_ORDER = {code: index for index, code in enumerate(COURSE_ALIASES.values())}


class SilaboError(ValueError):
    pass


@dataclass(frozen=True)
class Evaluacion:
    semana: int
    tipo: str
    etiqueta: str
    peso: float
    pagina: int


@dataclass(frozen=True)
class Curso:
    id: str
    nombre: str
    abreviatura: str
    periodo: str | None
    archivo: str
    evaluaciones: list[Evaluacion]
    observaciones: list[str]


def clean(value: str | None) -> str:
    return " ".join((value or "").split())


def normalized(value: str) -> str:
    return "".join(
        char for char in unicodedata.normalize("NFKD", clean(value).casefold())
        if not unicodedata.combining(char)
    )


def short_label(value: str) -> str:
    kind = normalized(value).rstrip(" *")
    if kind.startswith("examen"):
        return "Examen"
    exercise = re.fullmatch(r"ejercicio individual\s*(\d+)", kind)
    if exercise:
        return f"Ejercicio {exercise.group(1)}"
    if kind in {"trabajo de investigacion", "trabajo de produccion", "proyecto"}:
        return "Proyecto"
    if kind == "exposicion":
        return "Exposición"
    return value


def abbreviation(name: str) -> str:
    key = normalized(name)
    if key in COURSE_ALIASES:
        return COURSE_ALIASES[key]
    words = re.findall(r"[a-z0-9]+", key)
    useful = [word for word in words if word not in {"de", "del", "la", "y", "en", "los", "las"}]
    return "".join(word.upper() if re.fullmatch(r"i{2,4}", word) else word[0].upper() for word in useful)[:8] or name[:4]


def course_name(text: str) -> str | None:
    match = re.search(r"(?im)^[ \t]*asignatura[ \t]*:?[ \t]+([^\n]+)", text)
    return clean(match.group(1)) if match else None


def table_header(row: list[str | None]) -> tuple[int, int, int] | None:
    headers = [normalized(value or "").rstrip(":") for value in row]
    aliases = [
        {"semana"},
        {"tipo de evaluacion", "tipo", "evaluacion"},
        {"peso", "peso (%)", "ponderacion", "porcentaje"},
    ]
    matches = [next((i for i, value in enumerate(headers) if value in options), None) for options in aliases]
    if any(index is None for index in matches):
        return None
    return tuple(matches)


def evaluation_rows(table: list[list[str | None]]):
    indices = None
    for row in table:
        header = table_header(row)
        if header:
            indices = header
        elif indices and len(row) > max(indices):
            yield tuple(clean(row[index]) for index in indices)


def is_pi_extra(course_id: str, kind: str, weight: str) -> bool:
    if course_id != "propuesta de investigacion":
        return False
    text = normalized(f"{kind} {weight}")
    return bool(re.search(r"\bexposicion\b", text) and re.search(r"\b5\s*(?:p|puntos?)\b", text))


def extract_syllabus(content: bytes, filename: str) -> Curso:
    if len(content) > MAX_BYTES:
        raise SilaboError("El PDF supera los 8 MB.")
    if not content.startswith(b"%PDF-"):
        raise SilaboError("El archivo no es un PDF válido.")

    evaluations = []
    observations = []
    try:
        with pdfplumber.open(io.BytesIO(content)) as doc:
            if not doc.pages or len(doc.pages) > MAX_PAGES:
                raise SilaboError(f"Se admiten sílabos de 1 a {MAX_PAGES} páginas.")
            initial_text = doc.pages[0].extract_text() or ""
            name = course_name(initial_text)
            if not name:
                raise SilaboError("No se encontró el campo Asignatura en la primera página.")
            key = normalized(name)
            period_match = re.search(r"\b(20\d{2}\s*[-–]\s*\d{1,2})\b", initial_text)
            period = re.sub(r"\s+", "", period_match[1]).replace("–", "-") if period_match else None

            for page_number, page in enumerate(doc.pages, start=1):
                page_text = normalized(page.extract_text() or "")
                if "semana" not in page_text or not any(
                    term in page_text for term in ("peso", "ponderacion", "porcentaje")
                ):
                    continue
                for table in page.extract_tables():
                    for week, kind, weight in evaluation_rows(table):
                        if is_pi_extra(key, kind, weight):
                            continue
                        if not kind or not re.fullmatch(r"\d{1,2}", week):
                            continue
                        number = int(week)
                        percent = re.fullmatch(r"(\d{1,3}(?:[.,]\d+)?)\s*%", weight)
                        if not (1 <= number <= 32 and percent):
                            observations.append(f"Página {page_number}: revisar {kind} (semana {week}, peso {weight or 'vacío'}).")
                            continue
                        value = Decimal(percent[1].replace(",", "."))
                        if not (0 < value <= 100):
                            observations.append(f"Página {page_number}: peso fuera de rango para {kind}.")
                            continue
                        evaluations.append(Evaluacion(number, kind, short_label(kind), float(value), page_number))
    except (PDFEncryptionError, PDFPasswordIncorrect) as error:
        raise SilaboError("El PDF está protegido. Usa una copia que se pueda leer.") from error
    except (PDFException, PSException, IndexError, OverflowError, TypeError, RecursionError) as error:
        raise SilaboError("No se pudo leer la estructura del PDF.") from error

    if not evaluations:
        raise SilaboError("No se encontró una tabla legible con Semana, Tipo de evaluación y Peso.")
    total = sum(Decimal(str(entry.peso)) for entry in evaluations)
    if total != 100:
        observations.append(f"Los pesos extraídos suman {total:g} %. Revisa la tabla del sílabo.")
    return Curso(key, name, abbreviation(name), period, filename, sorted(evaluations, key=lambda entry: entry.semana), observations)
