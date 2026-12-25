# AirSense Air Quality Observatory

AirSense is a responsive React dashboard backed by a FastAPI service. It uses the uploaded Indian air-quality datasets in `src/assets` and keeps archived observations distinct from current conditions.

## Run locally

Requirements: Node.js 20.19+ and Python 3.10+.

```powershell
npm install
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r api/requirements.txt
```

Start the API and frontend in separate terminals from the project root:

```powershell
npm run api:dev
```

```powershell
npm run dev -- --host 127.0.0.1
```

Open the Vite URL printed in the frontend terminal. The API listens at `http://127.0.0.1:8000`; its interactive docs are at `/docs`.

Set `VITE_API_BASE_URL` in a frontend `.env.local` file if the API runs at another URL.

## Current features

- Historical city dashboard with daily AQI and pollutant measurements.
- City and station data endpoints; hourly CSVs are queried only when requested.
- One-, three-, and seven-day model estimates, compared across Linear Regression, Random Forest, and XGBoost.
- Chronological holdout metrics (MAE, RMSE, R²) and SHAP feature attributions.
- Historical city map, AQI comparisons, activity guidance, and browser-local alert thresholds.
- Responsive navigation, dark/light theme, chart/report export, and location-to-nearest-covered-city selection.

## Model and data limitations

The bundled city archive covers 2015-01-01 through 2020-07-01. The latest date varies by city. Forecast inputs use previous-day pollutant/AQI values; future estimates hold the latest observed pollutant concentrations constant. They are historical-model outputs, not live forecasts and not health guarantees.

The CSVs do not include weather. OpenAQ live monitoring, weather, PostgreSQL persistence, and Supabase authentication are not connected in this initial build. The map uses city-center coordinates, not monitoring-station coordinates. Do not treat any archive date as current.

## API routes

- `GET /api/health`
- `GET /api/cities`
- `GET /api/cities/{city}/history?days=90`
- `GET /api/cities/{city}/hourly?limit=24`
- `GET /api/stations?city=Kolkata`
- `GET /api/compare?cities=Kolkata,Delhi,Mumbai`
- `GET /api/forecast/{city}?horizon=3`

## Deploy to GitHub Pages

The `Deploy AirSense to GitHub Pages` workflow builds static city summaries, 90-day histories, model comparisons, and one-, three-, and seven-day forecasts from the uploaded daily dataset, then publishes the Vite site. The first deployment is triggered by pushing to `main`. The site URL is `https://joysamul.github.io/airsense-air-quality-prediction/` after the workflow completes.

GitHub Pages serves static files only. The static deployment does not run FastAPI, on-demand hourly queries, live AQI, weather, or persistent alerts. Use the FastAPI service locally for those backend routes.
