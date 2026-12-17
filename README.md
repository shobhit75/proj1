# PropertySphere

PropertySphere is a browser-based property listings and rental-operations demonstration for Project 13.

## What works in this version

- Dashboard counts for total, available, rented and monthly asking rent.
- Property inventory table with search and status filtering.
- Add a property and change an available listing to rented (or reopen it).
- Import a spreadsheet-compatible CSV and export the current records to CSV.
- Responsive layout for desktop and mobile.

## No database required for this demo

The initial property records are in `public/data/properties.csv`. CSV files open in Microsoft Excel. To edit the sample data in Excel, open the downloaded CSV and use **Save As → CSV UTF-8**, then import it into the website.

Changes made through the website are stored in the current browser's `localStorage`. They are local to that browser and device; they are not shared with another user or browser. Export the current data to keep a portable copy. Clearing browser storage or using another browser will not carry those local changes over.

This design keeps the first working website simple: static HTML, CSS and JavaScript, with no PostgreSQL, Redis, paid database, API keys or backend process.

## Run locally

From the repository root:

```bash
python -m http.server 8080 --directory public
```

Open [http://localhost:8080](http://localhost:8080).

## Render hosting

The root `render.yaml` defines a **static site only**. Connect this GitHub repository to Render as a Blueprint and deploy the `propertysphere-frontend` static site. It publishes the `public/` folder and does not provision a database or paid web-service instance. Render static sites are delivered as files over its CDN.

## Important scope note

This is a usable front-end prototype with browser-local spreadsheet data, not a multi-user production rental platform. The Project 13 handbook describes a larger assessed system with secure APIs, authorization, relational data, testing and operations. A CSV/localStorage prototype does not satisfy those production or assessment requirements by itself. Add a shared API and a durable multi-user data store only when those capabilities are actually needed.

All people, locations, rent values and listings in the included CSV are synthetic demonstration data. They are not real offers or available properties.