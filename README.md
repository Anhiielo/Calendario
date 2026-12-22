# Calendario de evaluaciones

El calendario agrupa por semana las evaluaciones que figuran en los sílabos. Cada celda muestra el tipo de actividad y su peso. Al abrirla puedes consultar el nombre original, el PDF de origen y la página.

Cuantas más evaluaciones haya en una semana, más intenso será el color de su número. El tono más fuerte corresponde a cinco o más. El color cuenta todos los cursos y aparece también en el PNG.

## Abrir en Windows

1. Ejecuta `iniciar.cmd`. La primera vez instala las dependencias en un entorno virtual de esta carpeta.
2. Abre **http://127.0.0.1:8001**. Si es tu primera visita, el calendario empieza vacío.
3. Pulsa **Cargar sílabos** para añadir uno o varios PDF. Cada curso nuevo suma una columna. Si vuelves a cargar el sílabo de un curso que ya está en el cuadro, se actualiza esa columna.
4. Para empezar un calendario vacío, pulsa **Reiniciar calendario**. Puedes usar **Deshacer reinicio** durante la misma visita, antes de volver a cargar un sílabo.
5. Pulsa **Descargar imagen** para guardar el cuadro actual en PNG. La imagen incluye todas las semanas y cursos, incluso si en pantalla necesitas desplazarte.
6. Usa **Agregar evaluación** para registrar una actividad en una o varias semanas de un curso. Elige puntos o porcentaje y guarda. Las actividades manuales aparecen con borde discontinuo y puedes editarlas o eliminarlas al abrir su detalle.
7. Dentro de **Agregar evaluación** puedes escribir, por ejemplo, «Agrega Exposición de 5 puntos a PI en las semanas 3, 8 y 13». Pulsa **Completar formulario**, ajusta los campos que quieras y guarda con el mismo botón del formulario.
8. Para reprogramar una evaluación, arrástrala a otra semana de su curso. También puedes abrir su detalle, pulsar **Mover de semana** y confirmar una de las semanas disponibles. El destino debe estar libre y respetar el orden del curso. Las demás evaluaciones conservan su semana.

El navegador guarda el cuadro actual y conserva el estado vacío si lo reinicias. Si se carga un archivo que no se puede leer, la aplicación muestra una observación y conserva los cursos ya importados. Los PDF se leen en memoria.

Las evaluaciones adicionales se guardan en el navegador junto con el cuadro. Se conservan al volver a cargar el sílabo de ese curso y se incluyen en el PNG con su unidad original. El cálculo de los pesos del sílabo se hace sobre las evaluaciones de su PDF.

Los cambios de semana se guardan en el navegador y aparecen en la imagen exportada. Si la evaluación viene de un sílabo, su detalle también muestra la semana original cuando la cambias.

## Asistente local

El asistente usa Ollama si está activo en el puerto local 11434. Instala [Ollama](https://ollama.com/download) y ejecuta `ollama pull qwen2.5:1.5b` para activar ese modo. Puedes elegir otro modelo ya instalado con la variable `CALENDARIO_OLLAMA_MODEL`.

Si Ollama no responde, el asistente interpreta indicaciones sencillas con reglas locales y muestra qué método usó. En el mensaje indica un curso cargado, las semanas con números, el valor y la unidad. Puedes poner el nombre de la tarea entre comillas. El calendario cambia cuando guardas el formulario.

## Criterios de extracción

- La aplicación busca la tabla que tiene las columnas de semana, tipo de evaluación y peso. Los porcentajes de la columna **Calificación** corresponden al reparto interno de la actividad.
- En EDA se conservan los **Ejercicios individuales** que indica el sílabo. En el cuadro, **Proyecto** es también la etiqueta corta para trabajos de investigación y de producción. El detalle conserva el texto oficial.
- Las exposiciones de **5 puntos** de PI quedan fuera. Las exposiciones de otros cursos, como GO, se incluyen cuando aparecen en la tabla con su peso.
- Esta versión lee PDF con texto seleccionable y tablas con líneas, como los cinco ejemplos. Si la tabla no se puede identificar, muestra un mensaje para ese archivo.

## Archivos del proyecto

- `backend/silabos.py` localiza las tablas y extrae los campos.
- `backend/main.py` recibe los PDF y entrega los datos del calendario.
- `tests/fixtures/ejemplo.json` contiene datos de ejemplo para las pruebas.
- `web/src/main.jsx` construye la grilla y el detalle de cada evaluación.
- `web/src/calendar-image.js` genera el PNG en el navegador a partir de los mismos datos que la grilla.
- `web/src/additional-evaluations.js` valida las actividades manuales y las combina con las evaluaciones extraídas.

Desde PowerShell, después de iniciar la app por primera vez, puedes ejecutar `./.venv/Scripts/python.exe -m unittest discover -s tests` y `npm.cmd --prefix web test`. Para editar la interfaz, usa `npm.cmd --prefix web ci` y `npm.cmd --prefix web run build`.
