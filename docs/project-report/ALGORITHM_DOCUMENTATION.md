# Algorithms and Intelligence Documentation

## 1. Intelligence & AI/ML Audit Statement

**Verified Finding:** **No Artificial Intelligence (AI), Machine Learning (ML), Deep Learning, or Computer Vision (CV) models are implemented in this project.**
- `backend/requirements.txt` contains zero ML/CV libraries (no `scikit-learn`, `tensorflow`, `torch`, `xgboost`, `opencv-python`, `ultralytics`, etc.).
- Legacy references to "Congestion Forecasting" on `LoginPage.jsx` / `RegisterPage.jsx`, the `/predictions` route redirect in `App.jsx`, and the `# ML artifacts` section in `.gitignore` are remnants of an earlier academic plan superseded in Phase 4 (commit `d8385a3`). Indeed, `backend/tests/test_monitoring_rules_and_trends.py` explicitly verifies `assert "/api/v1/predictions/predict" not in paths`.
- All traffic intelligence in the live system is **deterministic, rule-based, and transparent**, operating on **simulated corridor telemetry** or manually posted readings.

---

## 2. Implemented Algorithms

### Algorithm 1: Deterministic Rule-Based Congestion Percentage & Level Classification
- **Location:** `backend/app/services/traffic_service.py` (`compute_congestion_pct`, `classify_congestion`, `record_traffic_reading`)
- **Why Selected:** Provides zero-latency, explainable, configuration-driven traffic congestion assessment suitable for municipal control rooms without needing labeled historical training datasets.
- **How It Works:** Computes percentage road utilization relative to each corridor's configured `road_capacity` (clamped to `[0.0, 100.0]`), then categorizes the score against two environment-configurable thresholds (`CONGESTION_LOW_MAX_PCT=40.0`, `CONGESTION_MEDIUM_MAX_PCT=70.0`).
- **Step-by-Step Implementation:**
  1. Receive `vehicle_count` ($\ge 0$) and `road_capacity` ($> 0$).
  2. Compute raw ratio: $\text{ratio} = \frac{\text{vehicle\_count}}{\max(\text{road\_capacity}, 1)} \times 100.0$.
  3. Clamp and round to 2 decimal places: $\text{congestion\_pct} = \text{round}(\max(0.0, \min(100.0, \text{ratio})), 2)$.
  4. Classify:
     - If $\text{congestion\_pct} < T_{\text{low}}$ (`40.0`): return `"Low"`.
     - Else if $\text{congestion\_pct} < T_{\text{med}}$ (`70.0`): return `"Medium"`.
     - Else: return `"High"`.
  5. Persist `TrafficReadingRecord`; if `level == "High"`, invoke `create_notification(..., category="high_congestion", severity="warning")`.
- **Input:** `vehicle_count: int`, `road_capacity: int`, `low_max_pct: float`, `medium_max_pct: float`.
- **Output:** `congestion_pct: float` (`0.00`–`100.00`), `congestion_level: Literal["Low", "Medium", "High"]`, and conditional alert record.
- **Advantages:** $100\%$ deterministic, $O(1)$ execution, zero cold-start data requirements, easily tuned via `.env` without code changes, validated at startup (`low_max_pct < medium_max_pct`).
- **Limitations:** Ignores multi-lane geometry nuances, heavy-vehicle PCU (Passenger Car Unit) weighting, upstream/downstream queue spillback, and temporal momentum; assumes accurate `vehicle_count` input.
- **Computational Complexity:** Time: $O(1)$ per reading; Space: $O(1)$ (excluding atomic file rewrite of $O(N)$ records in `traffic_data.json`).

---

### Algorithm 2: Peak-Hour & Weather-Weighted Simulated Corridor Telemetry Generator
- **Location:** `backend/app/services/traffic_service.py` (`simulate_corridor_readings`)
- **Why Selected:** Enables repeatable demonstration and stress-testing of the monitoring dashboard, map, trends, and high-congestion alert pipeline without physical loop detectors or live CCTV feeds.
- **How It Works:** Combines time-of-day rush-hour classification with an empirical weather congestion multiplier and inverse speed-density relationship.
- **Step-by-Step Implementation:**
  1. Filter `storage.locations` to active corridors (`loc.is_active == True`), or single target `location_id`.
  2. Determine hour (`hour_override` if provided, else local system hour). Classify `is_peak = (8 <= hour <= 11) or (17 <= hour <= 21)`.
  3. Select `weather` (given `weather_condition` or random draw from `["Clear", "Clear", "Cloudy", "Rain", "Heavy Rain"]`, giving `Clear` 40% prior probability).
  4. Map `weather_penalty`: `Clear=1.0`, `Cloudy=1.05`, `Fog=1.15`, `Rain=1.18`, `Heavy Rain=1.32`.
  5. For each target corridor:
     - Draw `base_load ~ Uniform(0.55, 0.92)` if `is_peak`, else `Uniform(0.22, 0.58)`.
     - Compute `load_factor = min(1.05, base_load * weather_penalty)`.
     - Compute `vehicle_count = int(loc.road_capacity * load_factor)`.
     - Compute `speed_factor = max(0.22, 1.05 - load_factor * 0.78)`.
     - Compute `avg_speed = round(max(8.0, loc.speed_limit_kmh * speed_factor), 2)`.
     - Call `record_traffic_reading()` with `data_source="simulated"`.
- **Input:** Active `TrafficLocationRecord` list, optional `location_id`, `weather_condition`, `hour_override`.
- **Output:** `List[TrafficReadingRecord]` persisted to `traffic_data.json`.
- **Advantages:** Produces realistic inverse correlation between load and speed plus weather degradation; supports deterministic hour/weather overrides for testing.
- **Limitations:** Synthetic uniform random draw per corridor without spatial correlation between adjacent junctions or temporal autocorrelation across consecutive simulation ticks.
- **Computational Complexity:** Time: $O(L \cdot R)$ due to $L$ sequential atomic appends into `traffic_data.json` of size $R$ (each append reads/writes $R$ records); computation itself is $O(L)$.

---

### Algorithm 3: Multi-Corridor Status Join, KPI Aggregation & Historical Trend Analytics
- **Location:** `backend/app/services/traffic_service.py` (`build_location_statuses`, `build_dashboard_summary`, `build_traffic_trends`)
- **Why Selected:** Computes real-time latest snapshot per corridor, city-wide KPIs, and historical min/max/avg aggregations directly from flat JSON collections without SQL `GROUP BY` or `JOIN`.
- **Step-by-Step Implementation:**
  1. **`build_location_statuses`:** Performs single-pass hash-map reduction (`latest_by_loc[r.location_id]`) keeping the reading with maximum `recorded_at`, and counts non-`Resolved` incidents in `active_inc_counts[inc.location_id]`.
  2. **`build_dashboard_summary`:** Iterates over `statuses` to accumulate `total_vehicles`, `congestion_scores`, and `breakdown` counts (`Low`/`Medium`/`High`), computes arithmetic mean `avg_congestion`, classifies city-wide `overall_congestion_level`, and counts active vs resolved incidents.
  3. **`build_traffic_trends`:** Groups readings by `location_id` into `grouped` dictionary, sorts each corridor's series chronologically to compute `avg_congestion_pct`, `min_congestion_pct`, `max_congestion_pct`, `avg_speed_kmh`, `high_congestion_events`, and `latest_*`. Filters global readings by optional `location_id`, sorts descending, slices `[:limit]`, and reverses back to ascending chronological order for chart rendering.
- **Computational Complexity:** Let $L$ = locations, $R$ = readings, $I$ = incidents:
  - `build_location_statuses`: $O(L + R + I)$ time and space.
  - `build_traffic_trends`: $O(L + R \log R)$ time (sorting grouped and filtered readings), $O(L + R)$ space.

---

### Algorithm 4: Double-Locked Atomic JSON Read-Modify-Write Transaction
- **Location:** `backend/app/storage/json_store.py` (`JsonStorageService._locked`, `_read_items_unlocked`, `_write_items_unlocked`, `transaction`)
- **Why Selected:** Prevents lost updates and partial-write file corruption when concurrent FastAPI threads or multi-worker processes update the same JSON file.
- **Step-by-Step Implementation:**
  1. Acquire in-process `threading.RLock` (keyed by resolved file path) with `timeout=lock_timeout`.
  2. Acquire OS-level `filelock.FileLock` on `<file>.lock` with `timeout=lock_timeout`.
  3. Read file text, `json.loads`, validate `_Envelope`, and validate each item with Pydantic `item_model`.
  4. Execute caller's pure mutator `mutator(items) -> (updated_items, result)`.
  5. Validate `updated_items`, write formatted JSON to `.<file>.tmp.<uuid4>`, `flush()`, `os.fsync()`, and atomically swap via `os.replace()`.
  6. Release `FileLock` and `RLock` in reverse order inside `finally` blocks.
- **Advantages:** Cross-thread & cross-process safe; crash-safe atomic replacement (`os.replace`); strict schema enforcement on both read and write.
- **Limitations:** Full-collection rewrite ($O(N)$ serialization/disk I/O per write) limits throughput at very high write frequencies or tens of thousands of records compared to B-tree/WAL databases.
- **Computational Complexity:** Time: $O(N)$ per read/write transaction where $N$ is records in that JSON collection; Space: $O(N)$ in memory during serialization.

---

## 3. Proposed Future Algorithmic Enhancements (Not Currently Implemented)

1. **Time-Series Congestion Forecasting:** Replace/augment historical trends with ARIMA, Prophet, or LSTM models trained on accumulated `traffic_data.json` logs.
2. **Computer Vision Vehicle Counting:** Integrate YOLOv8 / OpenCV edge inference on municipal CCTV streams to populate `POST /api/v1/traffic/readings` with `data_source="cctv_cv"` and Passenger Car Unit (PCU) vehicle classification.
3. **Adaptive Signal Timing & Green-Wave Routing:** Use Webster's optimal cycle-length formula or Reinforcement Learning to adjust signal phases and compute Dijkstra/A* emergency vehicle preemption paths.
