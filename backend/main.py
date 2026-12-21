from dataclasses import asdict
from pathlib import Path
from typing import Annotated
from urllib.parse import urlsplit

from fastapi import FastAPI, File, HTTPException, Request, UploadFile
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool
from starlette.middleware.trustedhost import TrustedHostMiddleware

from backend.asistente import AssistantRequest, Suggestion, suggest_evaluation
from backend.silabos import COURSE_ORDER, MAX_BYTES, MAX_FILES, SilaboError, extract_syllabus

ROOT = Path(__file__).resolve().parents[1]


def create_app():
    app = FastAPI(title="Calendario de evaluaciones")
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost", "testserver"])

    @app.middleware("http")
    async def same_origin(request: Request, call_next):
        origin = request.headers.get("origin")
        if request.method == "POST" and origin and urlsplit(origin).netloc != request.headers.get("host"):
            return JSONResponse({"detail": "Origen de la solicitud inválido."}, status_code=403)
        return await call_next(request)

    @app.post("/api/asistente", response_model=Suggestion)
    def assistant(request: AssistantRequest):
        return suggest_evaluation(request)

    @app.post("/api/silabos")
    async def import_syllabi(archivos: Annotated[list[UploadFile], File()]):
        if len(archivos) > MAX_FILES:
            raise HTTPException(422, f"Carga hasta {MAX_FILES} sílabos por vez.")
        courses = {}
        errors = []
        for upload in archivos:
            name = (upload.filename or "silabo.pdf").replace("\\", "/").rsplit("/", 1)[-1][:180]
            try:
                content = await upload.read(MAX_BYTES + 1)
                course = await run_in_threadpool(extract_syllabus, content, name)
            except SilaboError as error:
                errors.append({"archivo": name, "mensaje": str(error)})
            else:
                if course.id in courses:
                    errors.append({
                        "archivo": name,
                        "mensaje": f"Curso duplicado. La tabla conserva {courses[course.id].archivo}.",
                    })
                else:
                    courses[course.id] = course
        ordered = sorted(
            courses.values(),
            key=lambda course: (COURSE_ORDER.get(course.abreviatura, 100), course.nombre.casefold()),
        )
        return {"cursos": [asdict(course) for course in ordered], "errores": errors}

    dist = ROOT / "web" / "dist"
    if (dist / "index.html").exists():
        app.mount("/", StaticFiles(directory=dist, html=True), name="web")
    return app
