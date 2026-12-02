import concurrent.futures
from html.parser import HTMLParser
import json
import os
from pathlib import Path
import socket
import ssl
import subprocess
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import unquote, urldefrag, urljoin, urlsplit
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent.parent
SITE = "https://bbpca-kansas.github.io/"
TIMEOUT = 15
HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; BBPCA link monitor)"}


class PageLinks(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.links = []
        self.ids = set()

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if attrs.get("id"):
            self.ids.add(attrs["id"])
        if tag == "a":
            if attrs.get("name"):
                self.ids.add(attrs["name"])
            if attrs.get("href"):
                self.links.append(attrs["href"])


def ssl_context():
    context = ssl.create_default_context()
    if sys.platform == "win32":
        for store in ("ROOT", "CA"):
            for certificate, encoding, _ in ssl.enum_certificates(store):
                if encoding == "x509_asn":
                    context.load_verify_locations(cadata=ssl.DER_cert_to_PEM_cert(certificate))
    return context


CONTEXT = ssl_context()


def request(url, method="GET", read_body=False):
    with urlopen(Request(url, method=method, headers=HEADERS), timeout=TIMEOUT, context=CONTEXT) as response:
        body = response.read() if read_body else b""
        return response.status, response.geturl(), response.headers.get_content_type(), body


def collect_links():
    pages = {}
    links = {}
    pending = [SITE, urljoin(SITE, "search.html")]
    visited = set()

    def add_link(href, base, source):
        url = urljoin(base, href.strip())
        parsed = urlsplit(url)
        if parsed.scheme not in ("http", "https"):
            return
        links.setdefault(url, set()).add(source)
        page = urldefrag(url)[0]
        if parsed.netloc == urlsplit(SITE).netloc and not parsed.query and (
            parsed.path.endswith(".html") or parsed.path.endswith("/")
        ):
            if not parsed.path.startswith("/share/") and page not in visited:
                pending.append(page)

    node_script = """
      const fs = require('node:fs'), vm = require('node:vm');
      const context = { window: {} };
      for (const file of ['campaign-articles-data.js', 'article-sources-data.js']) {
        vm.runInNewContext(fs.readFileSync(file, 'utf8'), context, { timeout: 5000 });
      }
      if (!Array.isArray(context.window.campaignArticles) || !Array.isArray(context.window.articleSources)) {
        throw new Error('Article or source data is missing');
      }
      console.log(JSON.stringify({ articles: context.window.campaignArticles, sources: context.window.articleSources }));
    """
    result = subprocess.run(
        ["node", "-e", node_script], cwd=ROOT, check=True, stdout=subprocess.PIPE, text=True, encoding="utf-8"
    )
    data = json.loads(result.stdout)
    sources_page = urljoin(SITE, "resources.html")
    for article in data["articles"]:
        post = str(article["post"])
        source = SITE + "#article-" + post
        add_link("share/" + post + ".html", SITE, source)
        if article.get("html"):
            parser = PageLinks()
            parser.feed(article["html"])
            for href in parser.links:
                add_link(href, SITE, source)
    for group in data["sources"]:
        post = str(group["post"])
        for source in group["sources"]:
            add_link(source["url"], SITE, sources_page + "#sources-article-" + post)

    while pending:
        page = pending.pop()
        if page in visited:
            continue
        visited.add(page)
        _, final_url, content_type, body = request(page, read_body=True)
        if content_type != "text/html":
            raise ValueError(f"Expected HTML at {page}, received {content_type}")
        parser = PageLinks()
        parser.feed(body.decode("utf-8"))
        pages[page] = parser.ids
        for href in parser.links:
            add_link(href, final_url, page)

    home_pages = [page for page in pages if urlsplit(page).path in ("/", "/index.html")]
    if not home_pages or sources_page not in pages:
        raise ValueError("Homepage or resource library was not found during the crawl.")
    for article in data["articles"]:
        for page in home_pages:
            pages[page].add("article-" + str(article["post"]))
    for group in data["sources"]:
        pages[sources_page].add("sources-article-" + str(group["post"]))

    missing_anchors = []
    for url, sources in links.items():
        page, fragment = urldefrag(url)
        if fragment and page in pages and unquote(fragment) not in pages[page]:
            missing_anchors.append((url, sorted(sources)))
    return pages, links, missing_anchors


def check_url(url):
    for attempt in range(2):
        try:
            try:
                status, _, _, _ = request(url, "HEAD")
            except HTTPError as error:
                error.close()
                status, _, _, _ = request(url)
            return "ok", str(status)
        except HTTPError as error:
            code = error.code
            error.close()
            if code in (404, 410):
                return "broken", f"HTTP {code}"
            if code not in (429, 500, 502, 503, 504) or attempt:
                return "warning", f"HTTP {code}"
        except URLError as error:
            if isinstance(error.reason, ssl.SSLCertVerificationError):
                return "warning", f"TLS certificate error: {error.reason}"
            if isinstance(error.reason, socket.gaierror) and error.reason.errno in (
                socket.EAI_NONAME, getattr(socket, "EAI_NODATA", socket.EAI_NONAME)
            ):
                if attempt:
                    return "broken", "Domain could not be resolved"
            elif attempt:
                return "warning", str(error.reason)
        except (TimeoutError, OSError) as error:
            if attempt:
                return "warning", str(error)
        time.sleep(2)
    raise RuntimeError(f"Could not classify link: {url}")


def main():
    pages, links, missing_anchors = collect_links()
    targets = {}
    for link, sources in links.items():
        targets.setdefault(urldefrag(link)[0], set()).update(sources)

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as pool:
        outcomes = list(pool.map(check_url, sorted(targets)))
    broken = []
    warnings = []
    for url, (kind, detail) in zip(sorted(targets), outcomes):
        if kind == "broken":
            broken.append((url, detail, sorted(targets[url])))
        elif kind == "warning":
            warnings.append((url, detail, sorted(targets[url])))
    for url, sources in missing_anchors:
        broken.append((url, "Page anchor not found", sources))

    lines = [
        "# BBPCA link check",
        "",
        f"Checked {len(targets)} URLs from {len(pages)} live pages and the article and source data.",
        f"Broken: {len(broken)}. Needs manual checking: {len(warnings)}.",
        "",
    ]
    for title, items in (("Broken links", broken), ("Needs manual checking", warnings)):
        lines.append("## " + title)
        if not items:
            lines.append("None.")
        for url, detail, sources in items:
            lines.append(f"- {url} — {detail}")
            for source in sources:
                lines.append(f"  - Found on: {source}")
        lines.append("")
    lines.append("403, 429, timeouts, TLS errors, and server errors can depend on the checker or be temporary; verify them manually.")
    report = "\n".join(lines) + "\n"
    print(report)
    summary = os.environ.get("GITHUB_STEP_SUMMARY")
    if summary:
        with open(summary, "a", encoding="utf-8") as file:
            file.write(report)
    return 1 if broken else 0


if __name__ == "__main__":
    sys.exit(main())
