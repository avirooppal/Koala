# Data Sources & Terms Compliance

| Source | URL | License / Terms | Date Checked | Allowed? | Notes |
|---|---|---|---|---|---|
| Wikipedia REST & Action API | `https://en.wikipedia.org/api/rest_v1/`, `https://en.wikipedia.org/w/api.php` | CC BY-SA 4.0 | 2026-12-07 | Yes | Company summaries and Infobox founder verification with attribution. |
| Wikidata EntityData API | `https://www.wikidata.org/wiki/Special:EntityData/{QID}.json` | CC0 1.0 Universal | 2026-12-07 | Yes | Human founder (`P112` / `P31=Q5`) and education (`P69`) claims. |
| Greenhouse Public Job Board API | `https://boards-api.greenhouse.io/v1/boards/{token}/jobs` | Public read-only JSON endpoint | 2026-12-07 | Yes | Keyless public job listings; `robots.txt` respected (`docs/evidence/robots-report.md`). |
| Lever Public Postings API | `https://api.lever.co/v0/postings/{slug}?mode=json` | Public read-only JSON endpoint | 2026-12-07 | Yes | Keyless public job listings; `robots.txt` respected. |
| Ashby Public Job Board API | `https://api.ashbyhq.com/posting-api/job-board/{slug}` | Public read-only JSON endpoint | 2026-12-07 | Yes | Keyless public job listings; `robots.txt` respected. |
| LinkedIn | `https://www.linkedin.com` | Prohibits automated scraping | 2026-12-07 | **No** | Never scraped or fetched. |
| User-Provided HR Contact Sheet | `https://docs.google.com/spreadsheets/d/1ItFNdah1jXuDc4iZf9a37L736ZJflSB7US9RiDjpp8k/edit?gid=47994240` | User-supplied public Google Sheet CSV | 2026-12-07 | Yes | Joined with live public Greenhouse/Lever/Ashby ATS boards; 42 direct HR emails matched to active hiring startups. |
