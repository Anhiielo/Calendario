import json
import unittest
from pathlib import Path

from backend.silabos import SilaboError, evaluation_rows, extract_syllabus, is_pi_extra, short_label

ROOT = Path(__file__).resolve().parents[1]


class CalendarTests(unittest.TestCase):
    def test_table_reads_weight_instead_of_internal_grading(self):
        course_schedule = [["Semana", "Tema", "Contenido", "Evaluación"], ["8", "Módulo 1", "Lectura", "1"]]
        evaluation_table = [
            ["N.º", "Semana", "Tipo de\nevaluación", "Peso", "Calificación"],
            ["1", "5", "Trabajo de\ninvestigación", "20 %", "30 % grupal\n70 % individual"],
        ]
        self.assertEqual(list(evaluation_rows(course_schedule)), [])
        self.assertEqual(list(evaluation_rows(evaluation_table)), [("5", "Trabajo de investigación", "20 %")])

    def test_labels_and_pi_exclusion(self):
        self.assertEqual(short_label("Ejercicio individual 2"), "Ejercicio 2")
        self.assertEqual(short_label("Trabajo de Producción"), "Proyecto")
        self.assertTrue(is_pi_extra("propuesta de investigacion", "Exposición (5p)", ""))
        self.assertFalse(is_pi_extra("gestion de operaciones", "Exposición", "35%"))
        self.assertFalse(is_pi_extra("propuesta de investigacion", "Trabajo de investigación", "50%"))

    def test_example_calendar(self):
        example = json.loads((ROOT / "tests" / "fixtures" / "ejemplo.json").read_text(encoding="utf-8"))
        expected = {
            "EDA": [(4, 15), (8, 20), (13, 30), (15, 35)],
            "PI": [(5, 20), (10, 30), (15, 50)],
            "GO": [(5, 25), (9, 25), (13, 15), (15, 35)],
            "GP": [(6, 15), (8, 30), (12, 20), (15, 35)],
            "PE": [(3, 15), (6, 15), (9, 20), (12, 15), (15, 35)],
        }
        actual = {
            course["abreviatura"]: [(item["semana"], item["peso"]) for item in course["evaluaciones"]]
            for course in example["cursos"]
        }
        self.assertEqual(expected, actual)

    def test_rejects_invalid_file(self):
        with self.assertRaisesRegex(SilaboError, "PDF válido"):
            extract_syllabus(b"not a PDF", "invalido.pdf")


if __name__ == "__main__":
    unittest.main()
