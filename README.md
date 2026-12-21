# Calendario de evaluaciones

El calendario agrupa por semana las evaluaciones que figuran en los sílabos. Cada celda muestra el tipo de actividad y su peso. Al abrirla puedes consultar el nombre original, el PDF de origen y la página.

## Abrir en Windows

1. Ejecuta `iniciar.cmd`. La primera vez instala las dependencias en un entorno virtual de esta carpeta.
2. Abre **http://127.0.0.1:8001**. El calendario inicial contiene las **20 evaluaciones** extraídas de los cinco sílabos de ejemplo.
3. Pulsa **Cargar sílabos** para añadir uno o varios PDF. Cada curso nuevo suma una columna. Si vuelves a cargar el sílabo de un curso que ya está en el cuadro, se actualiza esa columna.
4. Para empezar un calendario vacío, pulsa **Reiniciar calendario**. Puedes usar **Deshacer reinicio** durante la misma visita, antes de volver a cargar un sílabo.
5. Pulsa **Descargar imagen** para guardar el cuadro actual en PNG. La imagen incluye todas las semanas y cursos, incluso si en pantalla necesitas desplazarte.
6. Usa **Agregar evaluación** para registrar una actividad en una o varias semanas de un curso. Elige puntos o porcentaje y guarda. Las actividades manuales aparecen con borde discontinuo y puedes editarlas o eliminarlas al abrir su detalle.

El navegador guarda el cuadro actual y conserva el estado vacío si lo reinicias. Si se carga un archivo que no se puede leer, la aplicación muestra una observación y conserva los cursos ya importados. Los PDF se leen en memoria.

Las evaluaciones adicionales se guardan en el navegador junto con el cuadro. Se conservan al volver a cargar el sílabo de ese curso y se incluyen en el PNG con su unidad original. El cálculo de los pesos del sílabo se hace sobre las evaluaciones de su PDF.

## Criterios de extracción

- La aplicación busca la tabla que tiene las columnas de semana, tipo de evaluación y peso. Los porcentajes de la columna **Calificación** corresponden al reparto interno de la actividad.
- En EDA se conservan los **Ejercicios individuales** que indica el sílabo. En el cuadro, **Proyecto** es también la etiqueta corta para trabajos de investigación y de producción. El detalle conserva el texto oficial.
- Las exposiciones de **5 puntos** de PI quedan fuera. Las exposiciones de otros cursos, como GO, se incluyen cuando aparecen en la tabla con su peso.
- Esta versión lee PDF con texto seleccionable y tablas con líneas, como los cinco ejemplos. Si la tabla no se puede identificar, muestra un mensaje para ese archivo.

## Archivos del proyecto

- `backend/silabos.py` localiza las tablas y extrae los campos.
- `backend/main.py` recibe los PDF y entrega los datos del calendario.
- `ejemplo.json` contiene el cuadro inicial generado a partir de los cinco sílabos.
- `web/src/main.jsx` construye la grilla y el detalle de cada evaluación.
- `web/src/calendar-image.js` genera el PNG en el navegador a partir de los mismos datos que la grilla.
- `web/src/additional-evaluations.js` valida las actividades manuales y las combina con las evaluaciones extraídas.

Desde PowerShell, después de iniciar la app por primera vez, puedes ejecutar `./.venv/Scripts/python.exe -m unittest discover -s tests` y `npm.cmd --prefix web test`. Para editar la interfaz, usa `npm.cmd --prefix web ci` y `npm.cmd --prefix web run build`.
