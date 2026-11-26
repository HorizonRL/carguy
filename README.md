# CarGuy — Fuel & Care

All-in-one car utility tracker as a web app: fuel consumption, cost analytics, service reminders, and Google Sheets storage for each car.

```bash
npm install
npm run dev      # http://localhost:5199
npm test         # tests for the fuel engine and analytics
npm run build    # static build in dist/ (host anywhere: Netlify, Vercel, GitHub Pages…)
```

## Features
- **Israeli plate lookup** (`src/lib/registry.ts`): enter a license plate and CarGuy fills in make, model, year, trim, fuel, engine, body, color, WLTP consumption and the license/test date from the Ministry of Transport open data (data.gov.il).
- **Trim & version**: the version you pick (e.g. Yaris 1.5 Petrol 40 L vs 1.5 Hybrid 36 L) sets the tank size, fuel type and official consumption. The dashboard compares your real consumption against the official figure.
- **Car visuals**: a side-view silhouette for each body type in the car's color, the brand logo, and an optional photo.
- **Expenses**: rental or lease payments, insurance, annual test, license fee, purchase price, garage visits (log as many as you like, optionally resetting the service counter), tires and more. Each can be one-time or repeat monthly, quarterly or yearly. Shows total cost of ownership, monthly average/median and all-in cost per km.
- **Odometer history**: the odometer when you got the car vs. when you started logging, giving lifetime km and km per year. Fill-ups can be entered by odometer reading instead of trip km.
- **Import**: CSV or a public Google Sheet link (e.g. Google Form responses). Columns are auto-detected, dates parsed, and swapped liters/price values are fixed automatically.
- **Sign in with Google** (`src/lib/cloud.ts`): all data is saved to a private app folder in your Google Drive and restored on any device. Needs an OAuth Client ID (setup guide in Settings, or set `VITE_GOOGLE_CLIENT_ID` in `.env.local`).

- **Garage**: register cars by vendor, model and year. The built-in model database (`src/lib/carDb.ts`) fills in the typical tank capacity, and you can change it.
- **Fill-up form**: price (total or per liter), km since last refuel, liters, date, plus *filled to full* and *missed a log* toggles. A live calculation preview flags impossible entries.
- **Consumption engine** (`src/lib/fuel.ts`):
  - full-to-full measurement; partial fills are merged into the next full fill
  - a missed log breaks the chain, and it re-anchors at the next full fill
  - uses the tank capacity: exact fuel left before a full fill (tank − liters), over-capacity entries, probably-missed fills (km driven needs more than a tank), estimated level and range
  - outlier segments are excluded from averages
- **Analytics**: km, spend, stops and consumption per month or year, with total, average, median, highest and lowest. You can pick a specific year, a specific month, or the same month across years. Km is spread over the days actually driven between refuels. Also shows insights (cost/km, days between fills, projected yearly spend, seasonality, price trend…).
- **Maintenance**: any number of counters (km and/or months). "Done — zero counter" resets one. Alerts appear in the app and, if enabled, as browser notifications, with a predicted due date based on your driving pace.
- **Google Sheets**: one sheet or tab per car through a small Apps Script (`apps-script/Code.gs`). The in-app guide walks you through setup and permissions. It works with empty sheets and with existing ones, matching columns by header name. Data is stored locally first, then uploaded automatically, with two-way sync.
