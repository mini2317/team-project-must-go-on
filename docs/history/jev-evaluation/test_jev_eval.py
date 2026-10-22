import copy
import importlib.util
import io
import json
import os
from pathlib import Path
import unittest
from unittest.mock import patch
import urllib.error

spec = importlib.util.spec_from_file_location("jev_eval", Path(__file__).with_name("evaluate-jev.py"))
jev = importlib.util.module_from_spec(spec)
spec.loader.exec_module(jev)


def answer():
    return {"type": "choice", "choice": "partial", "probabilities": {
        "addresses": .2, "partial": .6, "unrelated": .1, "uncertain": .1}, "confidence": .4}


class JevTest(unittest.TestCase):
    def test_invalid_responses(self):
        self.assertEqual(jev.validate_answer(answer(), official=True)["choice"], "partial")
        for change in [lambda a: a.update(choice="other"), lambda a: a.update(choice="addresses"),
                       lambda a: a["probabilities"].update(partial=float("nan")),
                       lambda a: a["probabilities"].update(partial=True),
                       lambda a: a["probabilities"].update(partial=.5),
                       lambda a: a.update(confidence=None), lambda a: a.update(type="noul")]:
            a = answer()
            change(a)
            with self.assertRaises(ValueError):
                jev.validate_answer(a, official=True)

    def test_official_request_and_response(self):
        request = {"model": "jev-1.13.0", "state": "합성 답변", "questions": {}}
        response = {"model": "jev-1.13.0", "answers": {"review": answer()}, "usage": {"input_tokens": 42}}
        with patch.object(jev.urllib.request.OpenerDirector, "open", return_value=io.BytesIO(json.dumps(response).encode())) as send:
            result = jev.typesafe(request, "test-only-secret")
            self.assertEqual(result["model"], "jev-1.13.0")
            req = send.call_args.args[0]
            self.assertEqual(req.full_url, "https://api.typesafe.ai/v1/systemone")
            self.assertEqual(req.get_header("Authorization"), "Bearer test-only-secret")
            self.assertEqual(json.loads(req.data), request)
            self.assertNotIn("test-only-secret", json.dumps(result))

    def test_no_key_no_request_and_http_errors_do_not_echo_body(self):
        with patch.object(jev.urllib.request.OpenerDirector, "open") as send:
            with self.assertRaises(ValueError):
                jev.typesafe({}, "")
            send.assert_not_called()
        error = urllib.error.HTTPError("https://api.typesafe.ai/v1/systemone", 429, "secret response", {}, None)
        with patch.object(jev.urllib.request.OpenerDirector, "open", side_effect=error) as send:
            with self.assertRaisesRegex(RuntimeError, "HTTP 429") as caught:
                jev.typesafe({}, "test-only-secret")
            self.assertNotIn("secret", str(caught.exception))
            self.assertEqual(send.call_count, 1)

    def test_input_validation(self):
        base = {"schema": 1, "rows": [{"id": "test", "expected": "partial", "request": {
            "model": "jev-1.13.0", "state": "test", "questions": {"review": {"type": "choice", "instructions": "test",
            "criteria": {key: key for key in jev.OPTIONS}}}}}]}
        self.assertEqual(jev.validate_input(base), base)
        for change in [lambda d: d["rows"].append(copy.deepcopy(d["rows"][0])),
                       lambda d: d["rows"][0].update(expected="other"),
                       lambda d: d["rows"][0]["request"].update(state="x" * 16001),
                       lambda d: d["rows"][0]["request"]["questions"]["review"]["criteria"].update(other="x")]:
            data = copy.deepcopy(base)
            change(data)
            with self.assertRaises(ValueError):
                jev.validate_input(data)

    def test_redirect_does_not_forward_credentials(self):
        self.assertIsNone(jev.NoRedirect().redirect_request(None, None, 302, "", {}, "https://example.org"))

    def test_mac_missing_ca_uses_verified_system_store(self):
        with patch.object(jev.ssl, "create_default_context") as factory, patch.object(jev.sys, "platform", "darwin"), \
                patch.dict(os.environ, {}, clear=True), patch.object(jev.Path, "is_file", return_value=True):
            context = factory.return_value
            context.get_ca_certs.return_value = []
            self.assertIs(jev.tls_context(), context)
            context.load_verify_locations.assert_called_once_with(cafile="/etc/ssl/cert.pem")
            for name in ("SSL_CERT_FILE", "SSL_CERT_DIR"):
                context.reset_mock()
                with patch.dict(os.environ, {name: "user-configured"}):
                    jev.tls_context()
                context.load_verify_locations.assert_not_called()
            context.get_ca_certs.return_value = ["existing-root"]
            jev.tls_context()
            context.load_verify_locations.assert_not_called()

    def test_connection_errors_are_distinct_and_do_not_echo_secrets(self):
        for reason, message in [(jev.ssl.SSLCertVerificationError(1, "private-data"), "인증서 검증 실패"),
                                (TimeoutError("private-data"), "시간 초과"),
                                (jev.socket.gaierror(-2, "private-data"), "DNS 조회 실패"),
                                (ConnectionRefusedError("private-data"), "네트워크/TLS 연결 실패")]:
            with patch.object(jev.urllib.request.OpenerDirector, "open", side_effect=urllib.error.URLError(reason)):
                with self.assertRaisesRegex(RuntimeError, message) as caught:
                    jev.typesafe({}, "test-only-secret")
                self.assertNotIn("private-data", str(caught.exception))
                self.assertNotIn("test-only-secret", str(caught.exception))


if __name__ == "__main__":
    unittest.main()
