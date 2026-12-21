@echo off
setlocal
cd /d "%~dp0"
set "CALENDARIO_PYTHON=.venv\Scripts\python.exe"
if not exist ".venv" goto crear_entorno
if not exist "%CALENDARIO_PYTHON%" goto respaldar_entorno
"%CALENDARIO_PYTHON%" -m pip --version >nul 2>&1
if errorlevel 1 goto respaldar_entorno
goto preparar

:respaldar_entorno
echo El entorno virtual esta incompleto. Se guardara un respaldo y se creara otro.
ren ".venv" ".venv-respaldo-%RANDOM%-%RANDOM%"
if errorlevel 1 goto fallo

:crear_entorno
where py >nul 2>&1
if errorlevel 1 (
    python -m venv .venv
) else (
    py -m venv .venv
)
if errorlevel 1 goto fallo
"%CALENDARIO_PYTHON%" -m pip --version >nul 2>&1
if errorlevel 1 goto fallo

:preparar
"%CALENDARIO_PYTHON%" -m pip install --disable-pip-version-check -q -r requirements.txt
if errorlevel 1 goto fallo

if not exist "web\dist\index.html" (
    pushd web
    call npm.cmd ci --no-audit --no-fund
    if errorlevel 1 (
        popd
        goto fallo
    )
    call npm.cmd run build
    if errorlevel 1 (
        popd
        goto fallo
    )
    popd
)

echo.
echo Abre http://127.0.0.1:8001 en tu navegador.
echo Presiona Ctrl+C en esta ventana para detener el calendario.
echo.
"%CALENDARIO_PYTHON%" -m uvicorn backend.main:create_app --factory --host 127.0.0.1 --port 8001
if errorlevel 1 goto fallo
exit /b 0

:fallo
echo.
echo El calendario no pudo iniciar. Revisa el mensaje anterior.
pause
exit /b 1
