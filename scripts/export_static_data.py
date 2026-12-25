from __future__ import annotations

import json
import sys
from copy import deepcopy
from pathlib import Path
from urllib.parse import quote

PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

from api.main import cities, city_history, forecast, health

OUTPUT_DIR = PROJECT_ROOT / "public" / "api-data"


def write_json(path: Path, payload: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as destination:
        json.dump(payload, destination, ensure_ascii=True, separators=(",", ":"), allow_nan=False)


def main() -> None:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    city_rows = cities()
    write_json(OUTPUT_DIR / "health.json", health())
    write_json(OUTPUT_DIR / "cities.json", city_rows)

    for city_row in city_rows:
        city = city_row["city"]
        city_key = quote(city, safe="")
        write_json(OUTPUT_DIR / "cities" / city_key / "history.json", city_history(city, days=90))

        seven_day_result = forecast(city, horizon=7)
        for horizon in (1, 3, 7):
            result = deepcopy(seven_day_result)
            result["horizon_days"] = horizon
            result["predictions"] = result["predictions"][:horizon]
            write_json(OUTPUT_DIR / "forecasts" / city_key / f"{horizon}.json", result)

    print(f"Exported static historical data for {len(city_rows)} cities to {OUTPUT_DIR}")


if __name__ == "__main__":
    main()