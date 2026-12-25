from __future__ import annotations

from functools import lru_cache
from pathlib import Path

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder
from sklearn.ensemble import RandomForestRegressor
from xgboost import XGBRegressor

DATA_DIR = Path(__file__).resolve().parents[1] / "src" / "assets"
POLLUTANTS = ["PM2.5", "PM10", "NO", "NO2", "NOx", "NH3", "CO", "SO2", "O3", "Benzene", "Toluene", "Xylene"]
LAGGED_POLLUTANTS = [f"{pollutant}_lag_1" for pollutant in POLLUTANTS]
NUMERIC_FEATURES = [*LAGGED_POLLUTANTS, "aqi_lag_1", "month", "day_of_year"]
COORDINATES = {
    "Ahmedabad": (23.0225, 72.5714),
    "Aizawl": (23.7271, 92.7176),
    "Amaravati": (16.5062, 80.6480),
    "Amritsar": (31.6340, 74.8723),
    "Bengaluru": (12.9716, 77.5946),
    "Bhopal": (23.2599, 77.4126),
    "Brajrajnagar": (21.8167, 83.9167),
    "Chandigarh": (30.7333, 76.7794),
    "Chennai": (13.0827, 80.2707),
    "Coimbatore": (11.0168, 76.9558),
    "Delhi": (28.6139, 77.2090),
    "Ernakulam": (9.9816, 76.2999),
    "Gurugram": (28.4595, 77.0266),
    "Guwahati": (26.1445, 91.7362),
    "Hyderabad": (17.3850, 78.4867),
    "Jaipur": (26.9124, 75.7873),
    "Jorapokhar": (23.7556, 86.4125),
    "Kochi": (9.9312, 76.2673),
    "Kolkata": (22.5726, 88.3639),
    "Lucknow": (26.8467, 80.9462),
    "Mumbai": (19.0760, 72.8777),
    "Patna": (25.5941, 85.1376),
    "Shillong": (25.5788, 91.8933),
    "Talcher": (20.9500, 85.2333),
    "Thiruvananthapuram": (8.5241, 76.9366),
    "Visakhapatnam": (17.6868, 83.2185),
}

app = FastAPI(title="Clearair Air Quality API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174"],
    allow_credentials=True,
    allow_methods=["GET"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def city_daily() -> pd.DataFrame:
    path = DATA_DIR / "city_day.csv"
    if not path.exists():
        raise RuntimeError(f"Missing dataset: {path.name}")
    frame = pd.read_csv(path, parse_dates=["Date"])
    frame = frame.sort_values(["City", "Date"]).reset_index(drop=True)
    for column in [*POLLUTANTS, "AQI"]:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    return frame


@lru_cache(maxsize=1)
def station_daily() -> pd.DataFrame:
    path = DATA_DIR / "station_day.csv"
    if not path.exists():
        raise RuntimeError(f"Missing dataset: {path.name}")
    frame = pd.read_csv(path, parse_dates=["Date"])
    for column in [*POLLUTANTS, "AQI"]:
        frame[column] = pd.to_numeric(frame[column], errors="coerce")
    return frame


@lru_cache(maxsize=1)
def station_metadata() -> pd.DataFrame:
    path = DATA_DIR / "stations.csv"
    if not path.exists():
        raise RuntimeError(f"Missing dataset: {path.name}")
    return pd.read_csv(path)


def category_for(aqi: float | int | None) -> str | None:
    if aqi is None or pd.isna(aqi):
        return None
    if aqi <= 50:
        return "Good"
    if aqi <= 100:
        return "Satisfactory"
    if aqi <= 200:
        return "Moderate"
    if aqi <= 300:
        return "Poor"
    if aqi <= 400:
        return "Very Poor"
    return "Severe"


def safe_records(frame: pd.DataFrame) -> list[dict]:
    clean = frame.astype(object).where(pd.notna(frame), None)
    for column in clean.columns:
        if pd.api.types.is_datetime64_any_dtype(frame[column]):
            clean[column] = frame[column].dt.strftime("%Y-%m-%dT%H:%M:%S")
    return clean.to_dict(orient="records")


def latest_city_row(frame: pd.DataFrame) -> pd.Series | None:
    valid = frame.dropna(subset=["AQI"])
    return None if valid.empty else valid.iloc[-1]


def city_summary(city: str, frame: pd.DataFrame) -> dict:
    latest = latest_city_row(frame)
    latitude, longitude = COORDINATES.get(city, (None, None))
    if latest is None:
        return {"city": city, "aqi": None, "category": None, "date": None, "latitude": latitude, "longitude": longitude}
    return {
        "city": city,
        "aqi": float(latest["AQI"]),
        "category": str(latest.get("AQI_Bucket") or category_for(latest["AQI"])),
        "date": latest["Date"].strftime("%Y-%m-%d"),
        "latitude": latitude,
        "longitude": longitude,
        "pollutants": {column: None if pd.isna(latest[column]) else float(latest[column]) for column in POLLUTANTS},
    }


def require_city(city: str) -> pd.DataFrame:
    frame = city_daily()
    city_frame = frame[frame["City"].str.casefold() == city.casefold()]
    if city_frame.empty:
        raise HTTPException(status_code=404, detail=f"No historical data found for {city}.")
    return city_frame


@app.get("/api/health")
def health() -> dict:
    frame = city_daily()
    return {
        "status": "ok",
        "mode": "historical_dataset",
        "city_count": int(frame["City"].nunique()),
        "first_observation": frame["Date"].min().strftime("%Y-%m-%d"),
        "last_observation": frame["Date"].max().strftime("%Y-%m-%d"),
        "live_sources_configured": False,
        "weather_data_available": False,
    }


@app.get("/api/cities")
def cities() -> list[dict]:
    frame = city_daily()
    summaries = []
    for city, city_frame in frame.groupby("City", sort=True):
        summaries.append(city_summary(city, city_frame))
    return summaries


@app.get("/api/cities/{city}/history")
def city_history(city: str, days: int = Query(default=30, ge=7, le=2009)) -> dict:
    frame = require_city(city)
    latest_date = frame["Date"].max()
    start_date = latest_date - pd.Timedelta(days=days - 1)
    selected = frame[frame["Date"] >= start_date][["Date", "AQI", "AQI_Bucket", *POLLUTANTS]]
    return {"city": frame.iloc[0]["City"], "days": days, "records": safe_records(selected)}


@app.get("/api/compare")
def compare(cities: str = "Kolkata,Delhi,Mumbai") -> list[dict]:
    frame = city_daily()
    requested = list(dict.fromkeys(name.strip() for name in cities.split(",") if name.strip()))
    if not 2 <= len(requested) <= 6:
        raise HTTPException(status_code=422, detail="Choose between 2 and 6 cities to compare.")
    result = []
    for name in requested:
        city_frame = frame[frame["City"].str.casefold() == name.casefold()]
        if city_frame.empty:
            raise HTTPException(status_code=404, detail=f"No historical data found for {name}.")
        result.append(city_summary(str(city_frame.iloc[0]["City"]), city_frame))
    return result


@app.get("/api/stations")
def stations(city: str | None = None) -> list[dict]:
    metadata = station_metadata()
    if city:
        metadata = metadata[metadata["City"].str.casefold() == city.casefold()]
    latest = station_daily().dropna(subset=["AQI"]).sort_values("Date").groupby("StationId", as_index=False).tail(1)
    joined = metadata.merge(latest[["StationId", "Date", "AQI", "AQI_Bucket", *POLLUTANTS]], on="StationId", how="left")
    joined = joined.rename(columns={"Date": "latest_date", "AQI": "aqi", "AQI_Bucket": "category"})
    records = safe_records(joined)
    for record in records:
        if record.get("latest_date") is not None:
            record["latest_date"] = str(record["latest_date"])[:10]
        record["category"] = record.get("category") or category_for(record.get("aqi"))
    return records


def read_hourly_slice(filename: str, key: str, value: str, limit: int) -> list[dict]:
    path = DATA_DIR / filename
    if not path.exists():
        raise HTTPException(status_code=404, detail=f"Missing dataset: {filename}")
    columns = [key, "Datetime", "AQI", "AQI_Bucket", *POLLUTANTS]
    matches = []
    for chunk in pd.read_csv(path, usecols=columns, chunksize=100_000, low_memory=False):
        selected = chunk[chunk[key].astype(str).str.casefold() == value.casefold()]
        if not selected.empty:
            matches.append(selected)
    if not matches:
        raise HTTPException(status_code=404, detail=f"No hourly data found for {value}.")
    result = pd.concat(matches, ignore_index=True).tail(limit).sort_values("Datetime")
    return safe_records(result)


@app.get("/api/cities/{city}/hourly")
def city_hourly(city: str, limit: int = Query(default=24, ge=1, le=720)) -> dict:
    require_city(city)
    return {"city": city, "records": read_hourly_slice("city_hour.csv", "City", city, limit)}


@app.get("/api/stations/{station_id}/hourly")
def station_hourly(station_id: str, limit: int = Query(default=24, ge=1, le=720)) -> dict:
    metadata = station_metadata()
    if station_id.casefold() not in set(metadata["StationId"].str.casefold()):
        raise HTTPException(status_code=404, detail=f"Unknown station: {station_id}.")
    return {"station_id": station_id, "records": read_hourly_slice("station_hour.csv", "StationId", station_id, limit)}


def make_model() -> Pipeline:
    features = ColumnTransformer(
        transformers=[
            ("numeric", SimpleImputer(strategy="median", add_indicator=True), NUMERIC_FEATURES),
            ("city", OneHotEncoder(handle_unknown="ignore"), ["City"]),
        ]
    )
    return Pipeline([("features", features), ("regressor", RandomForestRegressor(
        n_estimators=100,
        max_depth=12,
        min_samples_leaf=3,
        n_jobs=-1,
        random_state=42,
    ))])


def make_linear_model() -> Pipeline:
    features = ColumnTransformer(
        transformers=[
            ("numeric", SimpleImputer(strategy="median", add_indicator=True), NUMERIC_FEATURES),
            ("city", OneHotEncoder(handle_unknown="ignore"), ["City"]),
        ]
    )
    return Pipeline([("features", features), ("regressor", LinearRegression())])


def make_xgboost_model() -> Pipeline:
    features = ColumnTransformer(
        transformers=[
            ("numeric", SimpleImputer(strategy="median", add_indicator=True), NUMERIC_FEATURES),
            ("city", OneHotEncoder(handle_unknown="ignore"), ["City"]),
        ]
    )
    return Pipeline([("features", features), ("regressor", XGBRegressor(
        n_estimators=240,
        max_depth=5,
        learning_rate=0.05,
        subsample=0.85,
        colsample_bytree=0.85,
        objective="reg:squarederror",
        n_jobs=-1,
        random_state=42,
    ))])


@lru_cache(maxsize=1)
def trained_model() -> tuple[Pipeline, dict, pd.DataFrame]:
    frame = city_daily().copy()
    grouped = frame.groupby("City", sort=False)
    frame["aqi_lag_1"] = grouped["AQI"].shift(1)
    for pollutant, lagged in zip(POLLUTANTS, LAGGED_POLLUTANTS):
        frame[lagged] = grouped[pollutant].shift(1)
    frame["month"] = frame["Date"].dt.month
    frame["day_of_year"] = frame["Date"].dt.dayofyear
    usable = frame.dropna(subset=["AQI", "aqi_lag_1"]).copy()
    dates = np.sort(usable["Date"].unique())
    if len(dates) < 10:
        raise HTTPException(status_code=503, detail="Not enough historical AQI observations to train a model.")
    split_date = dates[int(len(dates) * 0.8)]
    train = usable[usable["Date"] < split_date]
    test = usable[usable["Date"] >= split_date]
    x_train, y_train = train[["City", *NUMERIC_FEATURES]], train["AQI"]
    x_test, y_test = test[["City", *NUMERIC_FEATURES]], test["AQI"]

    candidates = {
        "Linear Regression": make_linear_model(),
        "Random Forest": make_model(),
        "XGBoost": make_xgboost_model(),
    }
    metrics = {}
    for name, candidate in candidates.items():
        candidate.fit(x_train, y_train)
        predicted = candidate.predict(x_test)
        metrics[name] = {
            "mae": round(float(mean_absolute_error(y_test, predicted)), 2),
            "rmse": round(float(np.sqrt(mean_squared_error(y_test, predicted))), 2),
            "r2": round(float(r2_score(y_test, predicted)), 3),
        }

    winner = min(metrics, key=lambda name: metrics[name]["mae"])
    model = candidates[winner]
    model.fit(usable[["City", *NUMERIC_FEATURES]], usable["AQI"])
    report = {
        "selected_model": winner,
        "evaluation": metrics,
        "split": "chronological 80/20 by observation date",
        "training_rows": int(len(usable)),
        "test_rows": int(len(test)),
    }
    return model, report, usable


def explain_prediction(model: Pipeline, features: pd.DataFrame) -> dict:
    transformed = model.named_steps["features"].transform(features)
    regressor = model.named_steps["regressor"]
    try:
        import shap

        explainer = shap.TreeExplainer(regressor)
        values = np.asarray(explainer.shap_values(transformed)).reshape(-1)
        names = model.named_steps["features"].get_feature_names_out()
        top = sorted(zip(names, values), key=lambda item: abs(float(item[1])), reverse=True)[:6]
        return {
            "method": "SHAP",
            "base_value": float(np.asarray(explainer.expected_value).reshape(-1)[0]),
            "factors": [{"feature": str(name), "impact": round(float(value), 3)} for name, value in top],
        }
    except Exception:
        importances = getattr(regressor, "feature_importances_", None)
        names = model.named_steps["features"].get_feature_names_out()
        if importances is None:
            return {"method": "unavailable", "factors": []}
        top = sorted(zip(names, importances), key=lambda item: float(item[1]), reverse=True)[:6]
        return {
            "method": "global_feature_importance_fallback",
            "factors": [{"feature": str(name), "importance": round(float(value), 4)} for name, value in top],
        }


@app.get("/api/forecast/{city}")
def forecast(city: str, horizon: int = Query(default=3, ge=1, le=7)) -> dict:
    if horizon not in {1, 3, 7}:
        raise HTTPException(status_code=422, detail="Forecast horizon must be 1, 3, or 7 days.")
    frame = require_city(city)
    latest = latest_city_row(frame)
    if latest is None:
        raise HTTPException(status_code=404, detail=f"No AQI readings are available for {city}.")
    model, report, _ = trained_model()
    current_aqi = float(latest["AQI"])
    latest_date = latest["Date"]
    features = {f"{column}_lag_1": latest[column] for column in POLLUTANTS}
    predictions = []
    first_features = None

    for offset in range(1, horizon + 1):
        future_date = latest_date + pd.Timedelta(days=offset)
        row = {
            "City": str(latest["City"]),
            **features,
            "aqi_lag_1": current_aqi,
            "month": future_date.month,
            "day_of_year": future_date.dayofyear,
        }
        model_input = pd.DataFrame([row])[["City", *NUMERIC_FEATURES]]
        value = float(model.predict(model_input)[0])
        lower = upper = value
        regressor = model.named_steps["regressor"]
        if hasattr(regressor, "estimators_"):
            transformed = model.named_steps["features"].transform(model_input)
            tree_values = np.array([tree.predict(transformed)[0] for tree in regressor.estimators_])
            lower, upper = np.percentile(tree_values, [10, 90]).tolist()
        predictions.append({
            "date": future_date.strftime("%Y-%m-%d"),
            "aqi": max(0, round(value, 1)),
            "lower": max(0, round(float(lower), 1)),
            "upper": max(0, round(float(upper), 1)),
            "category": category_for(value),
        })
        current_aqi = value
        if first_features is None:
            first_features = model_input

    return {
        "city": str(latest["City"]),
        "source": "historical_dataset_model",
        "latest_observation": latest_date.strftime("%Y-%m-%d"),
        "horizon_days": horizon,
        "assumption": "Latest measured pollutant concentrations are held constant beyond the observed date.",
        "model": report,
        "predictions": predictions,
        "explanation": explain_prediction(model, first_features) if first_features is not None else None,
    }


frontend_dir = Path(__file__).resolve().parents[1] / "dist"
if frontend_dir.exists():
    app.frontend("/", directory=str(frontend_dir), fallback="index.html")
