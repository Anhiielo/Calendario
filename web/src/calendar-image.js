import { calendarRows, evaluationStyle, evaluationValue, weekLoadColor } from './calendar.js';

const colors = {
  ink: '#12281f',
  muted: '#4f6358',
  grid: '#b9ccbb',
  header: '#f4c25b',
  rows: ['#e7f4e6', '#edf7eb'],
  evaluation: {
    assessment: '#d0e8d7',
    project: '#f8eac8',
    oral: '#e5e4f4',
  },
};
const padding = 24;
const weekWidth = 82;
const courseWidth = 190;

function wrapLines(context, text, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && context.measureText(next).width > maxWidth) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function pngBlob(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('No se pudo generar la imagen del calendario.'));
    }, 'image/png');
  });
}

export async function downloadCalendarImage(courses, subtitle) {
  const rows = calendarRows(courses);
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('El navegador no pudo preparar la imagen.');

  context.font = '13px "Segoe UI", sans-serif';
  const courseNames = courses.map(course => wrapLines(context, course.nombre, courseWidth - 18));
  const headerHeight = 36 + 16 * Math.max(1, ...courseNames.map(lines => lines.length));
  const rowHeights = rows.map(row => Math.max(34, 10 + 24 * Math.max(...row.cells.map(cell => cell.length))));
  const tableTop = 82;
  const tableWidth = weekWidth + courseWidth * courses.length;
  const width = tableWidth + 2 * padding;
  const height = tableTop + headerHeight + rowHeights.reduce((sum, rowHeight) => sum + rowHeight, 0) + padding;

  // Keep the bitmap within a practical pixel budget even with many courses.
  const scale = Math.min(2, 8192 / width, 8192 / height, Math.sqrt(12_000_000 / (width * height)));
  canvas.width = Math.ceil(width * scale);
  canvas.height = Math.ceil(height * scale);
  context.scale(scale, scale);
  context.textBaseline = 'middle';
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);

  function text(value, x, y, maxWidth, size = 14, weight = 400, color = colors.ink, align = 'center') {
    context.fillStyle = color;
    context.font = `${weight} ${size}px "Segoe UI", sans-serif`;
    context.textAlign = align;
    context.fillText(value, x, y, maxWidth);
  }

  function cell(x, y, w, h, fill) {
    context.fillStyle = fill;
    context.fillRect(x, y, w, h);
    context.strokeStyle = colors.grid;
    context.strokeRect(x + .5, y + .5, w, h);
  }

  text('Calendario de evaluaciones', padding, 34, tableWidth, 28, 700, colors.ink, 'left');
  text(subtitle, padding, 61, tableWidth, 13, 400, colors.muted, 'left');
  cell(padding, tableTop, weekWidth, headerHeight, colors.header);
  text('Semana', padding + weekWidth / 2, tableTop + headerHeight / 2, weekWidth - 8, 14, 700);
  courses.forEach((course, index) => {
    const x = padding + weekWidth + index * courseWidth;
    cell(x, tableTop, courseWidth, headerHeight, colors.header);
    text(course.abreviatura, x + courseWidth / 2, tableTop + 18, courseWidth - 16, 15, 700);
    courseNames[index].forEach((line, lineIndex) => {
      text(line, x + courseWidth / 2, tableTop + 36 + 16 * lineIndex, courseWidth - 18, 13);
    });
  });
  let y = tableTop + headerHeight;
  rows.forEach(({ week, cells, total }, index) => {
    const rowHeight = rowHeights[index];
    cell(padding, y, weekWidth, rowHeight, weekLoadColor(total));
    text(String(week), padding + weekWidth / 2, y + rowHeight / 2, weekWidth - 8, 14, 600);
    cells.forEach((items, column) => {
      const x = padding + weekWidth + courseWidth * column;
      cell(x, y, courseWidth, rowHeight, colors.rows[index % 2]);
      const top = y + (rowHeight - 24 * items.length) / 2;
      items.forEach((item, itemIndex) => {
        const label = `${item.etiqueta} ${evaluationValue(item)}`;
        const center = top + itemIndex * 24 + 12;
        context.font = '13px "Segoe UI", sans-serif';
        const badgeWidth = Math.min(courseWidth - 12, context.measureText(label).width + 16);
        context.fillStyle = colors.evaluation[evaluationStyle(item.etiqueta)];
        context.fillRect(x + (courseWidth - badgeWidth) / 2, center - 10, badgeWidth, 20);
        text(label, x + courseWidth / 2, center, badgeWidth - 12, 13);
      });
    });
    y += rowHeight;
  });

  const blob = await pngBlob(canvas);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'calendario-evaluaciones.png';
  document.body.append(link);
  try {
    link.click();
  } finally {
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  }
}
