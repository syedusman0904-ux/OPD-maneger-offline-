# OPD Manager Website
A multi-page, offline OPD patient register based on the supplied OPD Manager HTML.

## Files
- `index.html` — dashboard
- `patients.html` — patient directory and visit history
- `new-visit.html` — patient registration and OPD visit form
- `reports.html` — date-filtered visit and payment reports
- `settings.html` — JSON backup, CSV export, JSON and CSV restore, PIN and local data deletion
- `style.css` — shared responsive design
- `app.js` — shared application logic and localStorage database

## Run
Open `index.html` in a modern browser. No server or internet connection is required.

## Important
Data is stored in the browser's localStorage on the current device only. Different browsers/devices do not sync. Export backups regularly. The owner PIN is only a basic in-browser check, not strong security. This is a starter tool, not a certified medical-record system.
