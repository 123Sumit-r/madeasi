import socket
import threading
import time
import unittest
import requests
import uvicorn
from app.main import app


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


class AiTriageServiceHttpTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.port = _find_free_port()
        cls.base_url = f"http://127.0.0.1:{cls.port}"
        config = uvicorn.Config(app, host="127.0.0.1", port=cls.port, log_level="warning")
        cls.server = uvicorn.Server(config)
        cls.thread = threading.Thread(target=cls.server.run, daemon=True)
        cls.thread.start()

        deadline = time.time() + 10.0
        while time.time() < deadline:
            try:
                res = requests.get(f"{cls.base_url}/health", timeout=0.5)
                if res.status_code == 200:
                    return
            except requests.RequestException:
                time.sleep(0.1)
        raise RuntimeError("FastAPI test server failed to start within 10 seconds")

    @classmethod
    def tearDownClass(cls):
        cls.server.should_exit = True
        cls.thread.join(timeout=5.0)

    def test_health_and_root_endpoints(self):
        root = requests.get(f"{self.base_url}/", timeout=2)
        self.assertEqual(root.status_code, 200)
        self.assertEqual(root.json()["status"], "ready")

        health = requests.get(f"{self.base_url}/api/v1/triage/health", timeout=2)
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json()["status"], "ok")

    def test_critical_chest_pain_classification_and_disclaimer(self):
        res = requests.post(
            f"{self.base_url}/api/v1/triage/assess",
            json={
                "symptoms": "Severe chest pain with shortness of breath",
                "age_group": "SENIOR",
                "severity_self_rating": 5,
                "existing_queue_count": 6,
                "avg_consultation_mins": 12,
            },
            timeout=2,
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["predicted_urgency"], "CRITICAL")
        self.assertEqual(body["recommended_department"], "Cardiology")
        self.assertEqual(body["estimated_wait_mins"], 0)
        self.assertIs(body["is_medical_diagnosis"], False)
        self.assertIn("NOT a medical diagnosis", body["disclaimer"])
        self.assertIsNotNone(body["red_flag_warning"])
        self.assertNotIn("prescribe", body["guidance_summary"].lower())

    def test_moderate_urgency_wait_prediction(self):
        res = requests.post(
            f"{self.base_url}/api/v1/triage/assess",
            json={
                "symptoms": "Mild fever and ear pain for two days",
                "duration_days": 2,
                "severity_self_rating": 3,
                "existing_queue_count": 4,
                "avg_consultation_mins": 10,
            },
            timeout=2,
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["predicted_urgency"], "MODERATE")
        self.assertEqual(body["recommended_department"], "ENT")
        self.assertEqual(body["estimated_wait_mins"], 45)
        self.assertIs(body["is_medical_diagnosis"], False)

    def test_invalid_symptoms_and_pii_fields_are_rejected(self):
        blank_res = requests.post(
            f"{self.base_url}/api/v1/triage/assess",
            json={"symptoms": "   "},
            timeout=2,
        )
        self.assertEqual(blank_res.status_code, 422)
        self.assertEqual(blank_res.json()["status"], 422)

        numeric_only = requests.post(
            f"{self.base_url}/api/v1/triage/assess",
            json={"symptoms": "12345"},
            timeout=2,
        )
        self.assertEqual(numeric_only.status_code, 422)

        pii_res = requests.post(
            f"{self.base_url}/api/v1/triage/assess",
            json={
                "symptoms": "Mild headache and cough",
                "patient_name": "Should Not Be Sent",
            },
            timeout=2,
        )
        self.assertEqual(pii_res.status_code, 422)

    def test_timeout_client_behavior_on_slow_port(self):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as slow_sock:
            slow_sock.bind(("127.0.0.1", 0))
            slow_sock.listen(1)
            slow_port = slow_sock.getsockname()[1]

            def _accept_and_hold():
                conn, _ = slow_sock.accept()
                time.sleep(0.3)
                conn.close()

            holder = threading.Thread(target=_accept_and_hold, daemon=True)
            holder.start()
            with self.assertRaises(requests.exceptions.ReadTimeout):
                requests.post(
                    f"http://127.0.0.1:{slow_port}/api/v1/triage/assess",
                    json={"symptoms": "Mild cough"},
                    timeout=0.05,
                )
            holder.join(timeout=1.0)


if __name__ == "__main__":
    unittest.main()
