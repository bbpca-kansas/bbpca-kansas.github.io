import contextlib
import importlib.util
import io
import json
from pathlib import Path
import socket
import ssl
import types
import unittest
from unittest.mock import patch
from urllib.error import HTTPError, URLError


spec = importlib.util.spec_from_file_location(
    "check_links", Path(__file__).resolve().parents[1] / "scripts" / "check-links.py"
)
check_links = importlib.util.module_from_spec(spec)
spec.loader.exec_module(check_links)


def http_error(status):
    return HTTPError("https://example.test/", status, "test", {}, None)


class LinkCheckTests(unittest.TestCase):
    def test_bad_links_and_blocked_requests_are_classified_differently(self):
        with patch.object(check_links, "request", side_effect=[http_error(404), http_error(404)]):
            self.assertEqual(check_links.check_url("https://example.test/"), ("broken", "HTTP 404"))
        with patch.object(check_links, "request", side_effect=[http_error(403), http_error(403)]):
            self.assertEqual(check_links.check_url("https://example.test/"), ("warning", "HTTP 403"))
        with patch.object(check_links, "request", side_effect=URLError(ssl.SSLCertVerificationError("invalid"))):
            self.assertEqual(check_links.check_url("https://example.test/")[0], "warning")
        error = URLError(socket.gaierror(socket.EAI_NONAME, "not found"))
        with patch.object(check_links, "request", side_effect=[error, error]), \
                patch.object(check_links.time, "sleep"):
            self.assertEqual(check_links.check_url("https://example.test/")[0], "broken")

    def test_crawls_pages_and_dynamic_article_sources_and_checks_anchors(self):
        site = check_links.SITE
        html = {
            site: '<a href="resources.html#good">Resource</a><a href="#missing">Missing</a>',
            site + "search.html": '<a href="/">Home</a>',
            site + "resources.html": '<h1 id="good">Resource</h1>',
        }

        def fake_request(url, method="GET", read_body=False):
            return 200, url, "text/html", html[url].encode("utf-8")

        data = {
            "articles": [{"post": "4", "html": '<a href="https://example.test/article">Link</a>'}],
            "sources": [{"post": "4", "sources": [{"url": "https://example.test/source"}]}],
        }
        with patch.object(check_links, "request", side_effect=fake_request), \
                patch.object(check_links.subprocess, "run", return_value=types.SimpleNamespace(stdout=json.dumps(data))):
            pages, links, missing = check_links.collect_links()
        self.assertIn("article-4", pages[site])
        self.assertIn("sources-article-4", pages[site + "resources.html"])
        self.assertIn("https://example.test/article", links)
        self.assertIn("https://example.test/source", links)
        self.assertIn(site + "share/4.html", links)
        self.assertEqual([url for url, _ in missing], [site + "#missing"])

    def test_only_confirmed_failures_make_the_run_fail(self):
        source = check_links.SITE
        links = {"https://example.test/": {source}}
        with patch.object(check_links, "collect_links", return_value=({source: set()}, links, [])), \
                patch.object(check_links, "check_url", return_value=("warning", "HTTP 403")), \
                patch.dict(check_links.os.environ, {}, clear=True), \
                contextlib.redirect_stdout(io.StringIO()) as output:
            self.assertEqual(check_links.main(), 0)
        self.assertIn("HTTP 403", output.getvalue())
        with patch.object(check_links, "collect_links", return_value=({source: set()}, links, [])), \
                patch.object(check_links, "check_url", return_value=("broken", "HTTP 404")), \
                patch.dict(check_links.os.environ, {}, clear=True), \
                contextlib.redirect_stdout(io.StringIO()) as output:
            self.assertEqual(check_links.main(), 1)
        self.assertIn("Found on: " + source, output.getvalue())


if __name__ == "__main__":
    unittest.main()
