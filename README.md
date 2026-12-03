# Kansas Beauty and Barber Professionals Consumer Advocates

Static website for the Kansas Beauty and Barber Professionals Consumer Advocates.

## Publish with GitHub Pages

The `Deploy static site to GitHub Pages` workflow publishes the site whenever changes are
pushed to the `main` branch. In the repository settings, set **Pages → Build and deployment →
Source** to **GitHub Actions**. After the first successful workflow run, the public site is
available at:

`https://bbpca-kansas.github.io/`

## Local preview

Open `index.html` in a web browser. The site uses static HTML, CSS, and JavaScript; no package
installation or build step is required for the main pages.

## Website search

Search runs in the browser against `search-index.json` and the article and source data. Use a
local HTTP server (for example, `python -m http.server`) to preview search; opening files directly
may prevent the index from loading. Search terms appear in the address-bar fragment and browser
history, but the search feature does not send them to a search provider.

After changing site HTML or PDFs, stage any new pages and documents, then run
`python scripts/build-search-index.py` from the repository root. PDF indexing requires
`pip install pypdf==7.2.0`. Review the generated index before publishing: extracted PDF text
can include hidden or personal information. Scanned pages without extractable text are not
searchable. Commit the reviewed index with the content changes. Run
`python scripts/build-search-index.py --check` to check for an outdated index; without rebuilding,
search results may be stale. Changes made directly on GitHub also require an index update.

## Link monitoring

The **Check website links** GitHub Actions workflow runs daily at approximately 06:17 UTC and can
also be started from the Actions tab with **Run workflow**. It checks live page links, generated
article-share links, and URLs in the article and source data on the default branch. It checks
HTTP(S) URLs, not email addresses or form submissions. The run summary
lists affected URLs and the pages or articles where they appear. HTTP 404/410, unresolved domains
after a retry, and missing internal anchors fail the run.
Blocks such as HTTP 403, rate limits, timeouts, TLS errors, and server errors are listed for manual review
without failing the run; an automated check cannot verify those links. Some sites may return a
successful status for an error page, so a passing check is not a guarantee.

To receive failure emails, watch the repository and configure **System → Actions → Email** and
**Only notify for failed workflows** in [GitHub notification settings](https://github.com/settings/notifications).
Check those settings and your email address; adding this workflow does not enable emails for you.
Scheduled runs can be delayed, and GitHub can disable schedules after repository inactivity. Run
`python scripts/check-links.py` locally with Python and Node.js installed, or run its focused tests
with `python tests/check-links.test.py`.

The **From the campaign** section displays articles and infographics newest first by default.
The index and cards can also be sorted by number or title, and page controls show nine entries per page.
Article 30 uses its first successful website deployment time because its original posting time is unconfirmed.
Cards can be opened or closed by clicking the card or using the control with a keyboard; selecting one in
the index opens it. Image cards place the image above the text. To add an image to an article, provide both
`image` (the image path) and `imageAlt` (a description of the image) in `campaign-articles-data.js`.
Long plain-text blocks are displayed in shorter paragraphs when sentence segmentation is available.
Existing specially formatted articles retain their markup. Articles with source lists link directly to
their sources and back.

The founder story, full goals, and article-source lists can also be closed by clicking their expanded
text. Links and text selection remain available, and their summary controls work with a keyboard.

Each card has a copy-link button for sharing the article in Facebook, email, messages, or other
services. Infographic cards also offer an image download. Facebook and other services decide how
to display or cache previews.

The Pages workflow runs `node scripts/generate-share-pages.cjs _site` to create a separate preview
page for each card from `campaign-articles-data.js`. Article previews use the BBPCA social image;
infographic previews use their own image. Shared links point to the public site and open the
corresponding card. To generate preview pages locally, install Node.js and run
`node scripts/generate-share-pages.cjs`; the generated `share/` directory is ignored by Git.
Run `node --test tests/share-pages.test.cjs` to check preview generation.

## Bing Webmaster Tools

After deploying the site, sign in at [Bing Webmaster Tools](https://www.bing.com/webmasters/)
and add `https://bbpca-kansas.github.io/`. If the site is already verified in Google Search
Console, use Bing's import option to add and verify it. Otherwise, choose HTML meta tag
verification and copy the `msvalidate.01` tag Bing provides into the `<head>` of `index.html`.
Deploy the change, then return to Bing and select Verify. In Bing's Sitemaps section, submit
`https://bbpca-kansas.github.io/sitemap.xml` (check whether it was already imported).
See [Bing's verification instructions](https://www.bing.com/webmasters/help/add-and-verify-site-12184f8b).
The sitemap lists the site's canonical content pages; the redirect and generated share-preview
pages are excluded.

The homepage shows selected news and resources. The complete searchable resource catalog and
article-by-article citations are on `resources.html`; the publisher filter applies to resource
cards, topic filtering narrows resource cards, and article filtering narrows article-source entries.
Search covers resource cards and article-source entries. The SB 30 fact sheet is available at
`fact-sheet.html` with links to primary sources.
`consumer-watch.html` is a manually maintained, dated legislative watch with links to its sources;
review its dates, bill statuses, and citations when updating it.

Archived article images are kept out of the website in `archive/article-images/`, with the article-to-image
mapping in `archive/article-images.json`. The deploy workflow excludes `archive/`.

The site's fonts (DM Sans and Playfair Display) are self-hosted in `assets/fonts/`, so the page
does not load anything from Google Fonts.

GoatCounter measures page views on the homepage, resource library, Consumer Watch, Advocacy
Action Center, and 2027 Priorities page. Events count article openings, copy-link clicks,
action-button clicks, and external resource-link clicks; action clicks do not confirm form
submissions. Event names use public titles and identifiers, not form entries or search terms.
URLs with query strings are not tracked, and
page-view referrers are limited to their origin. Blockers or unavailable analytics can prevent counts.
Run `node --test tests/analytics.test.cjs` to check event tracking.

The site includes [privacy-policy.html](privacy-policy.html), [terms-of-use.html](terms-of-use.html),
and [website-disclaimer.html](website-disclaimer.html), linked from site footers. The legal pages do
not load the site's analytics script. The footer disclaimer notes that the site does not provide
legal or professional advice and that visiting or contacting BBPCA does not create an attorney-client
relationship.
The [priority polls](priority-polls.html) include a short privacy notice and link to the policy;
update these disclosures if poll providers, storage, or data handling change.

## Contact and campaign links

- Email: [bbpconsumeradvocates@gmail.com](mailto:bbpconsumeradvocates@gmail.com)
- Advocacy Action Center: `advocacy-action-center.html` (nine actions link to Google Forms; `petitions.html` redirects here)
- Facebook: [Kansas Beauty and Barber Professionals Consumer Advocates](https://www.facebook.com/people/Kansas-Beauty-and-Barber-Professionals/61594822378441/)
- Instagram: [@ksbbpca](https://www.instagram.com/ksbbpca/)
