# ValueBetCheck

Personal value bet finder for football. Live at https://schoey386-jpg.github.io/valuebetcheck/

A scheduled GitHub job (`.github/workflows/update.yml`) fetches fixtures, results and odds from
football-data.co.uk about every 15 minutes (results files at most every 2 hours), saves them in `data/`
and publishes the site with GitHub Pages.

Optional secrets (Settings > Secrets and variables > Actions > New repository secret):
- `FD_KEY`: free key from football-data.org, for same-day scores in the main leagues.
- `SITE_KEY`: a passcode; the site then asks for it once per device. This is a light lock only:
  the data files themselves stay readable to anyone who finds them.

Your pick record is saved in the browser you use, not in this repository.
