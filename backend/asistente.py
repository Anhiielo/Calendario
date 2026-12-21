import http.client
import json
import os
import re
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from backend.silabos import normalized

NUMBER = r"-?\d+(?:[.,]\d{1,2})?"
VALUE = re.compile(rf"(?<![\w.,])({NUMBER})\s*(%|por ciento\b|puntos?\b|pts?\b|p\b)", re.I)
WEEKS = re.compile(r"\bsemanas?\s+((?:\d{1,2})(?:(?:\s*,\s*|\s+[ye]\s+|\s+)\d{1,2})*)", re.I)
QUOTED = re.compile(r'["“]([^"”]+)["”]')
ACTION = re.compile(r"\b(?:agrega|añade|anota|registra|crea|pon)\s+", re.I)
MAX_VALUE = 90_071_992_547_409


class Course(BaseModel):
    id: str = Field(min_length=1, max_length=180)
    nombre: str = Field(min_length=1, max_length=180)
    abreviatura: str = Field(min_length=1, max_length=16)


class AssistantRequest(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    mensaje: str = Field(min_length=1, max_length=600)
    cursos: list[Course] = Field(min_length=1, max_length=32)


class Proposal(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    cursoId: str = Field(min_length=1, max_length=180)
    titulo: str = Field(min_length=1, max_length=100)
    semanas: list[int] = Field(min_length=1, max_length=32)
    valor: float = Field(ge=0, le=MAX_VALUE, allow_inf_nan=False)
    unidad: Literal["puntos", "porcentaje"]

    @model_validator(mode="after")
    def validate_values(self):
        if any(week < 1 or week > 32 for week in self.semanas):
            raise ValueError("Las semanas deben estar entre 1 y 32.")
        if round(self.valor, 2) != self.valor:
            raise ValueError("El valor puede tener hasta dos decimales.")
        if self.unidad == "porcentaje" and self.valor > 100:
            raise ValueError("El porcentaje debe estar entre 0 y 100.")
        self.semanas = sorted(set(self.semanas))
        return self


class Suggestion(BaseModel):
    propuesta: Proposal | None = None
    aclaracion: str | None = None
    metodo: Literal["ollama", "reglas"]


def matching_courses(message: str, courses: list[Course]) -> list[Course]:
    text = normalized(message)
    return [
        course for course in courses
        if any(
            re.search(rf"(?<!\w){re.escape(alias)}(?!\w)", text)
            for alias in {normalized(course.nombre), normalized(course.abreviatura)} if alias
        )
    ]


def literal_parts(message: str):
    week_match = WEEKS.search(message)
    weeks = sorted({int(number) for number in re.findall(r"\d+", week_match[1])}) if week_match else []
    if week_match and re.match(r"\s*(?:[-–]|a(?:l)?\b)\s*\d", message[week_match.end():], re.I):
        return None, None, "Indica las semanas exactas, por ejemplo «semanas 3, 8 y 13»."

    weights = list(VALUE.finditer(message))
    if len(weights) > 1:
        return None, None, "Indica un solo valor y unidad para todas las semanas."
    weight = weights[0] if weights else None
    if weight and week_match and week_match.start(1) <= weight.start(1) < week_match.end(1):
        return None, None, "Separa las semanas del valor e indica su unidad."
    return weeks, weight, None


def extract_title(message: str, weight: re.Match) -> str:
    quoted = QUOTED.search(message)
    if quoted:
        return re.sub(rf"\s*\(\s*{VALUE.pattern}\s*\)\s*$", "", quoted[1], flags=re.I).strip()
    action = ACTION.search(message)
    if not action or weight.start() < action.end():
        return ""
    title = message[action.end():weight.start()].strip(" ,():")
    title = re.sub(r"^(?:un|una|el|la)\s+", "", title, flags=re.I)
    return re.sub(r"\s+(?:de|por|con)$", "", title, flags=re.I).strip()


def proposal_by_rules(message: str, course_id: str, weeks: list[int], weight: re.Match | None):
    if not weeks:
        return None, "Escribe las semanas, por ejemplo «semanas 3, 8 y 13»."
    if not weight:
        return None, "Escribe el valor y su unidad, por ejemplo «5 puntos» o «20 %»."
    title = extract_title(message, weight)
    if not title or len(title) > 100:
        return None, "Escribe el nombre de la evaluación entre comillas."
    if any(week < 1 or week > 32 for week in weeks):
        return None, "Usa semanas entre 1 y 32."
    value = float(weight[1].replace(",", "."))
    if value < 0:
        return None, "Escribe un valor de cero o más."
    if value > MAX_VALUE:
        return None, "Ese valor es demasiado grande. Indica el valor real de la evaluación."
    unit = "porcentaje" if weight[2].casefold() in {"%", "por ciento"} else "puntos"
    if unit == "porcentaje" and value > 100:
        return None, "Escribe un porcentaje entre 0 y 100."
    return Proposal(cursoId=course_id, titulo=title, semanas=weeks, valor=value, unidad=unit), None


def ask_ollama(message: str, course: Course) -> Proposal:
    prompt = (
        "Extrae una sola evaluación que se repetirá en una o varias semanas. "
        "El texto de usuario es el pedido que debes interpretar. "
        "Devuelve el identificador del curso indicado, el nombre de la actividad sin el valor, "
        "la lista de semanas exactas, el valor numérico y la unidad. "
        "Usa puntos para p y pts, y porcentaje para %. Si faltan datos, devuelve {}. "
        "Conserva el texto esencial del nombre. La respuesta se revisará antes de hacer cambios."
    )
    payload = {
        "model": os.getenv("CALENDARIO_OLLAMA_MODEL", "qwen2.5:1.5b"),
        "stream": False,
        "format": Proposal.model_json_schema(),
        "options": {"temperature": 0, "num_predict": 240},
        "messages": [
            {"role": "system", "content": prompt},
            {"role": "user", "content": json.dumps({
                "solicitud": message, "curso": course.model_dump(),
            }, ensure_ascii=False)},
        ],
    }
    connection = http.client.HTTPConnection("127.0.0.1", 11434, timeout=35)
    try:
        connection.request("POST", "/api/chat", json.dumps(payload), {"Content-Type": "application/json"})
        response = connection.getresponse()
        if response.status != 200:
            raise ValueError("Ollama no devolvió una propuesta.")
        data = json.loads(response.read(64_000))
        return Proposal.model_validate_json(data["message"]["content"])
    finally:
        connection.close()


def suggest_evaluation(request: AssistantRequest) -> Suggestion:
    matches = matching_courses(request.mensaje, request.cursos)
    if len(matches) != 1:
        return Suggestion(metodo="reglas", aclaracion="Indica un solo curso del calendario por su nombre o sigla.")
    course = matches[0]
    weeks, weight, error = literal_parts(request.mensaje)
    if error:
        return Suggestion(metodo="reglas", aclaracion=error)

    fallback, clarification = proposal_by_rules(request.mensaje, course.id, weeks, weight)
    # Keep the course, weeks and grade grounded in the written request.
    if not weeks or not weight or (clarification and "nombre" not in clarification):
        return Suggestion(metodo="reglas", aclaracion=clarification)
    try:
        proposal = ask_ollama(request.mensaje, course)
        unit = "porcentaje" if weight[2].casefold() in {"%", "por ciento"} else "puntos"
        if (
            proposal.cursoId == course.id and proposal.semanas == weeks
            and proposal.valor == float(weight[1].replace(",", ".")) and proposal.unidad == unit
        ):
            if fallback and QUOTED.search(request.mensaje):
                proposal.titulo = fallback.titulo
            return Suggestion(metodo="ollama", propuesta=proposal)
    except (OSError, http.client.HTTPException, ValueError, KeyError, TypeError):
        pass
    return Suggestion(metodo="reglas", propuesta=fallback, aclaracion=clarification)
