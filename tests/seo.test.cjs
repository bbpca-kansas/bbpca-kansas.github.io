const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const site = "https://bbpca-kansas.github.io/";
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("sitemap includes canonical content pages, not redirects or preview pages", () => {
  const pages = [
    "index.html", "fact-sheet.html", "resources.html", "advocacy-action-center.html",
    "2027-priorities.html", "priority-polls.html", "consumer-watch.html",
    "privacy-policy.html", "terms-of-use.html", "website-disclaimer.html",
  ];
  const urls = [...read("sitemap.xml").matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
  const expected = pages.map((page) => site + (page === "index.html" ? "" : page));
  assert.deepEqual(new Set(urls), new Set(expected));
  assert.equal(urls.length, expected.length);
  for (const [index, page] of pages.entries()) {
    assert.ok(read(page).includes(`<link rel="canonical" href="${expected[index]}">`), page);
  }
});

test("homepage exposes Instagram in organization schema and a follow link", () => {
  const html = read("index.html");
  const schema = JSON.parse(html.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/)[1]);
  const instagram = "https://www.instagram.com/ksbbpca/";
  assert.ok(schema.sameAs.includes(instagram));
  assert.match(html, /<a class="button button-light" href="https:\/\/www\.instagram\.com\/ksbbpca\/"[^>]*>Follow us on Instagram/);
});

test("homepage Twitter metadata uses the same content as its Open Graph preview", () => {
  const html = read("index.html");
  assert.match(html, /<meta name="twitter:card" content="summary_large_image">/);
  for (const field of ["title", "image", "image:alt"]) {
    const og = html.match(new RegExp(`<meta property="og:${field}" content="([^"]+)">`));
    const twitter = html.match(new RegExp(`<meta name="twitter:${field}" content="([^"]+)">`));
    assert.ok(og && twitter, field);
    assert.equal(twitter[1], og[1], field);
  }
  const description = html.match(/<meta\s+property="og:description"\s+content="([^"]+)"/);
  const twitterDescription = html.match(/<meta name="twitter:description" content="([^"]+)">/);
  assert.ok(description && twitterDescription);
  assert.equal(twitterDescription[1], description[1]);
});
