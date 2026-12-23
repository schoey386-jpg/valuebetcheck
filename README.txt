ValueBetCheck - your private site, set up from your phone
=========================================================

Files: index.html, _worker.js, icon-192.png, icon-512.png

1. GitHub (holds the files)
   github.com > sign up free > + > New repository > name: valuebetcheck > tick Private > Create.
   Add file > Upload files > choose all 4 files > Commit changes.

2. Cloudflare (runs the site, free)
   dash.cloudflare.com > sign up free.
   Storage & Databases > KV > Create > name: valuebetcheck.
   Workers & Pages > Create > Pages > Connect to Git > pick valuebetcheck >
   leave the build settings empty > Save and Deploy.

3. Settings (in the Pages project > Settings)
   Bindings > Add > KV namespace:  Variable name STORE,  namespace valuebetcheck.
   Variables and Secrets > Add, tick Encrypt for each:
     SITE_KEY  = a passcode you choose (this is what keeps the site private)
     FD_KEY    = your free key from football-data.org (for same-day scores; optional)
   Then Deployments > ... > Retry deployment, so the settings take effect.

4. Open it and install it
   Open https://valuebetcheck.pages.dev (or the address shown in your project), type your passcode.
   Chrome menu (three dots) > Add to Home screen (or Install app).
   It opens full screen like an app, and stays signed in on that phone for a year.

Good to know
  - Anyone without the passcode only sees a passcode page, and search engines are told not to list it.
  - With SITE_KEY set and no OWNER_KEY, you can save and settle picks straight away.
  - Free plan limits are far more than one person needs.
  - Updating later: upload the new files on GitHub; Cloudflare updates the site by itself.
  - To delete everything: in Cloudflare, Pages project > Settings > Delete project; in GitHub, the repository's Settings > Delete.
  - Going public later: remove SITE_KEY, add OWNER_KEY, and see the ad-link settings (LINK_BET365 etc.)
    and the 18+ and UK-only rules already built in.
