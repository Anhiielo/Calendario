import json
import unittest
from unittest.mock import patch

from backend.asistente import AssistantRequest, Course, Proposal, ask_ollama, suggest_evaluation


PI = {"id": "propuesta de investigacion", "nombre": "Propuesta de Investigación", "abreviatura": "PI"}
PE = {"id": "planeamiento estrategico", "nombre": "Planeamiento Estratégico", "abreviatura": "PE"}
EXAMPLE = 'En la columna de propuesta de investigación agrega en la semana 3 8 y 13 el siguiente enunciado "Exposicion(5p)"'


def ask(text, courses=None):
    return suggest_evaluation(AssistantRequest(mensaje=text, cursos=courses or [PI, PE]))


class AssistantTests(unittest.TestCase):
    @patch("backend.asistente.ask_ollama", side_effect=ConnectionRefusedError)
    def test_original_example_works_with_ollama_offline(self, _model):
        response = ask(EXAMPLE)
        self.assertEqual(response.metodo, "reglas")
        self.assertEqual(response.propuesta.model_dump(), {
            "cursoId": PI["id"], "titulo": "Exposicion", "semanas": [3, 8, 13], "valor": 5.0, "unidad": "puntos",
        })

    @patch("backend.asistente.ask_ollama", side_effect=ConnectionRefusedError)
    def test_unquoted_phrase_and_decimal_percentage(self, _model):
        proposal = ask("Agrega un Control de lectura de 12,5% a PE en las semanas 2, 4 y 6").propuesta
        self.assertEqual(proposal.titulo, "Control de lectura")
        self.assertEqual(proposal.unidad, "porcentaje")
        self.assertEqual(proposal.valor, 12.5)
        self.assertEqual(proposal.semanas, [2, 4, 6])

    @patch("backend.asistente.ask_ollama")
    def test_clarifies_ambiguous_missing_and_invalid_inputs(self, model):
        self.assertIn("un solo curso", ask("Agrega Quiz de 5 puntos para PI y PE en la semana 3").aclaracion)
        self.assertIn("valor", ask("Agrega una exposición en PI en la semana 8").aclaracion)
        self.assertIn("entre 0 y 100", ask("Agrega Quiz de 101% en PI en la semana 3").aclaracion)
        self.assertIn("cero o más", ask("Agrega Quiz de -5 puntos en PI en la semana 3").aclaracion)
        self.assertIn("semanas exactas", ask("Agrega Quiz de 5 puntos en PI semanas 3 a 8").aclaracion)
        model.assert_not_called()

    @patch("backend.asistente.ask_ollama")
    def test_accepts_grounded_ollama_and_discards_changed_grade(self, model):
        model.return_value = Proposal(
            cursoId=PI["id"], titulo="Exposición", semanas=[3, 8, 13], valor=5, unidad="puntos",
        )
        result = ask(EXAMPLE)
        self.assertEqual(result.metodo, "ollama")
        self.assertEqual(result.propuesta.titulo, "Exposicion")
        model.return_value.valor = 10
        result = ask(EXAMPLE)
        self.assertEqual(result.metodo, "reglas")
        self.assertEqual(result.propuesta.valor, 5)

    @patch("backend.asistente.http.client.HTTPConnection")
    def test_real_adapter_sends_schema_to_local_ollama(self, connect):
        data = {"cursoId": PI["id"], "titulo": "Exposición", "semanas": [3, 8, 13], "valor": 5, "unidad": "puntos"}
        connection = connect.return_value
        connection.getresponse.return_value.status = 200
        connection.getresponse.return_value.read.return_value = json.dumps({
            "message": {"content": json.dumps(data)},
        }).encode()
        self.assertEqual(ask_ollama(EXAMPLE, Course(**PI)).model_dump(), data)
        connect.assert_called_once_with("127.0.0.1", 11434, timeout=35)
        method, route, body, _headers = connection.request.call_args.args
        self.assertEqual((method, route), ("POST", "/api/chat"))
        self.assertEqual(json.loads(body)["format"], Proposal.model_json_schema())
        connection.close.assert_called_once()


if __name__ == "__main__":
    unittest.main()
