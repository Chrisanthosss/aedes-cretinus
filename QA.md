# Aedes cretinus in Greece · 8.3 Solid · Long-Term Release

## Updating this repository

Edit the sources under `content/`, `styles/`, `scripts/`, `layout.html` or `site.json`. The build regenerates the website under `docs/`. A push to main, including a merge, runs verification and can deploy to the existing GitHub Pages environment. Pull requests run verification alone. Manual dispatch on main remains available, for example after changing the public Worker URL in the repository variable COUNTER_URL. Never put secrets in that URL.

The publishing jobs are restricted to this repository and main. The second build uses the URL returned by Pages. Only verified docs/ files are packaged. A deployment rechecks main while holding the Pages deployment slot. Superseded commits are skipped. The deployment summary and the book-commit meta tag identify the deployed revision. A separate read-only public check retries the home page, Chapter 8 and its #hypothesis target, a missing route and the sitemap. It compares both HTML revision tags with the deployed SHA. An inconclusive result produces a warning. A warning after deployment does not undo the deployment.

### Deployment queue · 8.3 package revision 2

Only deploy uses the pages concurrency group. With the default single waiting slot, a slower older build could displace a newer pending job. The [GitHub queue setting](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency) is now `queue: max` with `cancel-in-progress: false`. Up to 100 jobs may wait. Excess jobs can be cancelled. Arrival order can differ from commit order, so the guard rechecks main for every deployment. A newer failed build does not authorise an obsolete commit. After a failure or full queue, check main and the run summary before manually dispatching a fresh run on main. Changing only COUNTER_URL requires a fresh run to take effect immediately. Leave site.json counter_url empty. When changing the book edition, update the README and site.json together.

- **Public revision and sitemap confirmed.** The expected revision and public checks passed.
- **Skipped superseded commit.** This job did not deploy. Check the newer run.
- **Live check inconclusive.** The deployment action completed, but at least one check is unresolved. Inspect the live site before further action.

The unmodified actionlint 1.7.12 reports the documented queue key as unknown ([issue 746](https://github.com/rhysd/actionlint/issues/746)). This release was checked against the GitHub workflow JSON schema and the exact concurrency mapping. Local linting allowed just this one known diagnostic. No lint exception or external schema download is needed by the hosted workflow.

### Rehearsal

Use Python 3.10+ and Node.js 20+ from the root, with an empty COUNTER_URL and no PAGES_BASE_URL or PAGES_COMMIT overrides.

```sh
python3 build.py
python3 tests/validate.py
python3 tests/seo_checks.py
node tests/reader.cjs
python3 tests/release.py
python3 tests/check-project-paths.py
```

The general checks support alternate URL layouts in disposable copies. The release check deliberately requires this project's canonical address, verification tag, existing bookmark destinations, edition and approved data relationships. The private export checks and print tools live outside the repository. Avoid committing files from the private package. Public deployment checks cannot prevent accidental Git commits from being visible.

### 8.3 preparation on 22 December 2026

The release was built locally from the public revision 09f6928 and the 8.2 Checked package. Its manuscript, chart inputs, photographs, styles, reader scripts and publisher files are unchanged. The local test runs covered 16 reading pages, 1,602 internal links, 416 destinations, 247 search entries, 49 originals, 139 responsive images, 86 chart choices and the existing 404 recovery page. The initial workflow and its queue revision were rehearsed locally. See the queue compatibility note above. A production run and the private service settings require separate verification.

### Rights to confirm

Keep image credits and the article licence with the material. The acknowledgment for Daniel Vontz describes permission for an educational post. Confirm any additional uses including the public website, archived comparison, redistribution of originals, standalone reader and printed copies. Cover and social preview rights also require confirmation.

---

# Verification of 8.2 Solid · Long-Term Release

## Checked release · 22 December 2026

This revision keeps the 8.2 manuscript, original images, chart data, tables, article, PDF and F12 icons. It changes navigation, search, one chart transition, two text colours and how the optional counter handles delayed requests. The release number remains 8.2.

| Check | Result |
| --- | --- |
| Site | All 16 reading pages built and 1,602 internal links resolved to 416 destinations. The default build, a project path and a custom domain passed. A clean rebuild matched the generated files. The sitemap and structured metadata passed the local checks. |
| Search | The index now has 247 distinct destinations. Welcome had repeated eight chapter titles. Each chapter title now opens its own chapter in both readers. Early Enter, cancellation during a delayed lookup and Abstract with the optional counter passed. |
| Contents | Both thesis names in the References outline open their page guides. Source links in the actual headings remain available. The 12 subject groups, 36 entries, keyboard skip, phone drawer, Back and Forward were checked. Chapter 8 keeps its full reading width. |
| Layout | All 16 site pages were checked at 17 widths from 320 to 1,920 CSS pixels in Chromium. No page overflow, overlapping columns, duplicate IDs, nested outline links or failed image decodes were detected. The offline reader passed at 12 widths. Muted text under the author name and numbers in the Welcome contents have stronger contrast. |
| Charts and media | Tested all 86 chart choices at three sizes. Checked the Chapter 5 range markers through complete scale transitions at six widths. Exercised galleries, image enlargement, both ecological diagrams, article pages 1–10 and simulated swipe and pinch gestures. |
| Numerical checks | Re-ran the thesis cross-checks, including the 225 values in the Attica zone tables and the Athens totals. Original inconsistencies remain identified in the text. |
| Counter 08 | Simulated 126 combinations of screen layout and visit counts, including long totals. The desktop badge remained aligned below the Welcome outline. Reversed requests across midnight in Athens now leave one visit, one online address and one daily entry for a single new session. Tested refresh, deployment with the same database, expiry, failure recovery and private CSV. |
| Forms and network | Feedback validation, failure and success were simulated with intercepted requests. No comment was sent. The configured counter used a local simulation of the service. No live deployment was made. |

These are local checks in Chromium and a SQLite adapter. They do not measure live service uptime, search rank, real visitor numbers or compatibility with every physical device. External links were checked for structure. Only selected sources were opened. The earlier reports below record their original versions and counts.

## Initial 8.2 build before the maintenance checks

The 7.9.1 reader and compact preview were compared byte for byte after substituting only the release number. The publication assets, all chapter sources, original photographs, tables and chart data were compared with the previous ZIP. The 88 rendered PDF pages, article attachment, links and bookmark destinations were also compared directly. Only the edition metadata changed in the PDF.

The standard reader and site tests were run on the 8.2 build. The configured build was tested with an intercepted HTTPS endpoint, Chromium and the actual Worker code using a local SQLite adapter. The tests covered one shared count across reloads, chapter changes and a fresh website build, a second network, a failed request and recovery, mobile layout, and the final right column placement. The default build omits the counter. No real visitor traffic was sent and no external deployment occurred.

The Worker simulation also checked duplicate requests, session expiry, the Athens midnight boundary, database reopening, rollback, private CSV export and session cleanup. It does not certify the configuration of a live Cloudflare or GitHub account.

## Prior evidence from 7.9.1

| Component | Result |
| --- | --- |
| Reader | 16 articles, 445 unique IDs, 687 internal fragment links, 49 original images and 15 tables. |
| Site | 16 static pages and a recovery page. Verified 1,602 internal links, 416 destinations, 255 search entries and the URL structure of 72 external links. |
| Metadata | Unique titles and descriptions, canonical URLs, ebook and chapter data, breadcrumbs, sitemap with 16 page URLs and 45 distinct images. The thank-you photograph and thesis scans are excluded from the image sitemap. |
| Build | All three URL configurations passed. A clean default rebuild produced byte-identical static and offline files. |
| Browser | Headless Chromium 143. All 16 offline sections were checked at widths of 320, 360, 390, 430, 568, 768, 1024, 1101, 1280, 1366, 1536 and 1920 CSS pixels. No horizontal page overflow was detected. |
| Interaction | Checked all ten pages in the full offline build at 320, 390 and 1536 pixels, plus the compact preview and locally served website at 1280 pixels. Verified direct page entry, arrow navigation, Home, pointer zoom, drag, exact percentages, fit, both diagrams and both pairs of annotated claws. Swipe, pinch and tap were checked with Chromium touch emulation. No physical devices tested. |
| Print | Rendered 88 A4 pages. Checked 90 bookmarks, 604 internal links, 182 external annotations and all 37 figure and plate destinations. All 36 index links remain. The attached PDF and the reader download match the publisher’s original byte for byte. |
| Numerical checks inherited from V7.8 | Confirmed 225 cells against the 2011 thesis tables, 6 date intervals, the 2014 survey denominators, 12 egg means and their sample sizes, all 3 long-survey tables and the winter survival data. |

No real mobile hardware, Safari or Firefox was available for this release. Local checks do not determine search ranking or field performance.

## Photographs · Version 7.9.1

The six photographs in Figures 7.7–7.9 represent five observations. The photographs from İzmir show the same observation twice. The heading and the author’s assessment appear in Section 7.3 and the image archive, on PDF pages 51 and 80. The separate reference material in Figure 7.10 retains its original caption. The 14 photographs by Georgios Balatsos retain the original numbers, gaps and credits.

The tests checked the 14 enlarged captions and all six community credits on both the single-file reader and locally served website in Chromium at 390 and 1420 pixels. The desktop and touch layouts retain the complete ebook. The PDF has 88 pages and the page destinations of all 90 bookmarks agree with 7.9. All page images in Chapter 8 match the previous edition. The full reader carries the same image and chart data and the same journal article as 7.9. No photographs were redrawn or relabelled as verified.

## Chapter 8 · Notes from 7.9

- **Summer.** In the 2003 Belek series, 37 of 69 adults in May gives 53.6% and 392 of 769 in June gives 51.0%. The count increased as the share fell. Records from the 2000 paper are kept separate. The new interpretation links directly to the survey tables on PDF pages 63, 65 and 66.
- **Winter.** The [Chalandri paper](https://doi.org/10.14411/eje.2025.020) reports that 21.1% and 11% of females survived beyond 1 March 2024 under shelter. The comparison at that date gave *p* = 0.07. The survival curves over the full period address a different question. Neither analysis estimates how many spring females survived the winter outdoors as adults.
- **Egg stage.** The [ECDC factsheet](https://www.ecdc.europa.eu/en/disease-vectors/facts/mosquito-factsheets/aedes-albopictus) describes winter egg diapause for temperate *Ae. albopictus*. [Koliopoulos (2011)](https://phdtheses.ekt.gr/eadd/handle/10442/26335), printed p. 268, proposes egg overwintering for *Ae. cretinus* in Attica based on field observations. A small adult contribution and a later change in the relative numbers are hypotheses. No numerical field estimate is assigned.
- **Figures.** Both SVGs retain accessible labels and zoom controls. All 17 dashed connectors in Figure 8.2 are present in print. The two solid arrows lead from counts to species shares. The warning note follows both figures.
- **Navigation.** The sidebar and opening contents use the same four hypothesis titles. The heading stayed below the mobile toolbar in direct-link checks at 390 and 780 CSS pixels.

## Scientific notes

**Black Sea.** [Bega et al. (2022), Table 1](https://sciencejournals.ru/view-article/?a=GenRus2203002Bega&j=genrus&n=3&v=58&y=2022) give the 2020 morphological identifications for Adler (12 adults) and Sochi (42). The table gives no COI haplotypes for those two *Ae. cretinus* rows. The question raised in [Gornostaeva (2000)](https://pubmed.ncbi.nlm.nih.gov/11089252/) predates those collections. [Levitsky (2019)](https://doi.org/10.15421/281901) lists the species for Ukraine. [Şimşek and Yavaşoğlu (2023), discussion](https://doi.org/10.4274/tpd.galenos.2023.72692) mention the south. The sources checked did not establish an original collection site in southern Ukraine.

**Belek.** [Caglar et al. (2003)](https://pubmed.ncbi.nlm.nih.gov/12831124/) describe their work as part of the survey reported by [Alten et al. (2000)](https://pubmed.ncbi.nlm.nih.gov/11217213/). Both cover the 1997 season. Each publication retains its own denominator in Table S1. Only the Caglar series feeds Table S2 and Figure S2.

| Publication | New Jersey light | CO₂ | *Ae. cretinus* | Adults analysed | Calculated share | June count |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Alten et al. (2000), Table 1 and p. 150 | 193 | 296 | 489 | 4,542 | 10.77% | 397 |
| Caglar et al. (2003), Tables 1–3 | 191 | 293 | 484 | 4,529 | 10.69% | 392 |

Alten prints 10.76% in Table 1. The recalculated proportion rounds to 10.77%. The two trap comparisons account numerically for the five extra *Ae. cretinus* in Alten. The June counts also differ by five. No reported reason for that difference was found. The exclusion of six *Ae. vexans* can only explain part of the 13-adult difference across all species. The Belek results support a June maximum despite the late-summer wording in the abstract. In the 2003 series May has the largest share of the monthly catch (37/69), June the highest count (392 of 484 for the season), and July the last catch (55). The eight monthly counts, percentages, totals and chart data were checked together.

**Athens.** The first Attica report of *Ae. albopictus* was in Rizoupoli in September 2008. In the [Athens survey](https://doi.org/10.1603/ME11096), the 193 *Ae. cretinus* from East in 2010 appear in two denominators. They represent 4.73% of 4,078 and 0.70% of 27,591. For Giatropoulos (2014), Diagram 4b on p. 147 shows that the 2010 week 30 sum of the green and blue categories is 30% (3/10). The text reports 20%. The two series stay separate in Figure S1. Table S1 retains the published 2011 East denominator of 3,868. The two species counts total 3,858.

**Attica.** The Table S3 annual rows and chart totals for Koliopoulos (2011) agree. There were 289,607 eggs and 5,372 positive substrates among 9,728 examined. Peak labels appear in all 13 rows of S1, with seven marked n.m. for a missing peak. The first and last positive weeks are intervals. July–September describes the high-activity period across years. The thesis gives no single peak month for Attica in each year.

**Egg measurements.** The 12 means and associated sample sizes were compared with Tables 5.3 and 5.4 of Koliopoulos (2011). The length ranges overlap at 593.1–629.4 μm. Inconsistent printed ratios are identified alongside the facsimile. The chart keeps length and width separate.

## Live checklist after deployment

1. Confirm the final Pages URL, HTTPS, the 16 sitemap entries, the 404 return link and a bookmarked chapter fragment. Inspect the network panel for missing assets or incorrect base paths.
2. Test 360, 390, 768 and 1280 pixel viewports, mobile Safari and Chrome, keyboard focus, reduced motion, font zoom and landscape orientation. Try the phone menu, 4th chapter year rail, zoom arrows, chart switches and search with a slow connection.
3. Try a first visit and a cached visit. Test a stalled search request, restoration with Back, and offline reading in the self-contained HTML. A live feedback submission needs internet access and an owner-controlled mailbox check.
4. Use PageSpeed Insights and Search Console to monitor the public site. At the 75th percentile, aim for LCP at or below 2.5 seconds, INP at or below 200 milliseconds and CLS at or below 0.1. Field reports need sufficient traffic.
5. Check periodically that the indexed canonical is correct and article links still resolve. No guarantee of indexing, rank, speed or zero stalls is implied.
