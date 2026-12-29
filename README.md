# Atmos — Weather App

A dependency-free weather web app built with plain HTML, CSS, and JavaScript using `fetch()` and the free [Open-Meteo](https://open-meteo.com/) APIs (no API key or signup required).

**Live demo:** <https://pravinaa18.github.io/sdm-weather-app/>

## Run

Serve the folder over HTTP (recommended, so the browser allows all API calls):

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>.

## Features

- **City search** via the [Open-Meteo Geocoding API](https://open-meteo.com/en/docs/geocoding-api), with popular-city shortcuts and disambiguation by population when multiple cities share a name.
- **Current conditions + 7-day forecast** via the [Open-Meteo Forecast API](https://open-meteo.com/en/docs), including feels-like, humidity, wind, precipitation, and daily rain probability.
- **Loading state** with animated skeleton placeholders, `aria-busy`, and screen-reader status announcements.
- **Error states** for empty input, unknown cities, network/offline failures, HTTP 4xx/5xx, rate limiting, timeouts (10s), malformed responses, and geolocation denial/unavailability — each with a **Try again** retry action.
- **Request cancellation** via `AbortController` so a newer search never gets overwritten by a slower earlier one.
- **Unit toggle** (°C/mm/km/h ↔ °F/in/mph) that re-renders immediately with no extra API calls.
- **"My location"** using browser geolocation, plus short-lived in-memory caching (10 minutes) and a live local clock for the displayed city.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Semantic markup, search form, views, loading skeletons, error panel |
| `styles.css` | Responsive layout, weather-reactive themes, skeleton shimmer |
| `app.js` | `fetch()` requests, error mapping, state management, rendering |
