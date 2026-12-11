# 🛡️ RAIN-SHIELD AI

> **"Predict the rain. Map the risk. Warn before the flood."**

**Smart India Hackathon 2026** | **Problem Statement ID:** 26071  
**Organization:** Ministry of Earth Sciences (MoES)  
**Department:** India Meteorological Department (IMD)  
**Theme:** Disaster Management | **Category:** Software  

---

## 📌 Executive Summary

Urban and riverine flood disasters in India frequently occur not because of a total lack of meteorological forecasts, but because **rainfall predictions alone are disconnected from localized drainage hydrology and terrain elevation**. Traditional bulletins state: *"Heavy to very heavy rainfall likely over Hyderabad/Mumbai"*. Disaster authorities and municipal corporations cannot determine:
1. *Which specific low-lying wards will inundate first?*
2. *Which critical hospital corridors and evacuation causeways will be cut off?*
3. *What is the actionable lead time before stormwater outfalls are choked?*

**RAIN-SHIELD AI** bridges this critical operational gap. It is an AI/ML-powered integrated heavy-rainfall early-warning and inundation risk decision-support platform that fuses:
- **Doppler Weather Radar (DWR)** polarimetric reflectivity (dBZ) & QPE
- **INSAT-3D/3DR Satellite** Hydro-Estimator (HEM) precipitation flux
- **Ground Automatic Weather Stations (AWS/ARG)** surface rainfall rate & barometric pressure
- **Numerical Weather Prediction (NWP)** NCUM / WRF 3km regional forecast ensembles
- **Digital Elevation Models (ISRO CartoDEM / SRTM 10m)** terrain slope & catchment depressions
- **Municipal Stormwater Drainage (SWD)** conduits, nallahs, and outfall discharge vectors
- **NDMA / SDMA Historical Inundation Registry** 20-year recurrence frequencies

---

## 🏛️ System Architecture

```text
  [INSAT-3D/3DR Satellite]       [Doppler Weather Radar]       [IMD AWS Ground Stations]
            │                              │                              │
            └──────────────────────────────┼──────────────────────────────┘
                                           │
                                           ▼
                                [Multi-Source Data Fusion]
                                           │
                   ┌───────────────────────┴───────────────────────┐
                   ▼                                               ▼
     [AI/ML Rainfall Forecast]                       [Data Adequacy & Quality System]
  (Random Forest Multi-Horizon)                     (8 Channels + Missing Penalty)
  • +1h, +3h, +6h Precipitation mm                  • Rainfall (20%), Radar (15%), Satellite (15%)
  • Heavy Rain Classification F1=0.94               • NWP (10%), DEM (10%), Drainage (10%)
                   │                                               │
                   └───────────────────────┬───────────────────────┘
                                           │
                                           ▼
                       [Progressive-Resolution Flood Risk Engine]
                    • Hydrological Scoring: Rain (30%), Cumulative (15%), DEM (15%),
                      Drainage (15%), Soil Moisture (10%), Recurrence (10%), River Proximity (5%)
                    • Progressive Resolution: LOCALIZED vs. ZONE vs. AREA LEVEL
                                           │
                   ┌───────────────────────┴───────────────────────┐
                   ▼                                               ▼
       [Explainable Risk Engine]                       [Early Warning Dispatch]
   (Ranked Contributing Drivers)                    (GREEN, YELLOW, ORANGE, RED Alerts)
                   │                                               │
                   └───────────────────────┬───────────────────────┘
                                           │
                                           ▼
                          [Disaster Authority Decision Support]
                       • P1 / P2 / P3 Evacuation Priority Matrix
                       • Critical Infrastructure (Hospitals, Shelters, Submerged Roads)
                       • Interactive Heavy Rainfall Event Simulator
```

---

## 🌟 Key SIH Innovations & Differentiators

### 1. Progressive-Resolution Flood Risk System
Universal street-level flood prediction is fundamentally impossible without high-resolution terrain and drainage network vectors. Rather than making misleading claims:
- **LOCALIZED LEVEL**: Activated when high-resolution DEM (<10m) and municipal stormwater GIS vectors are available.
- **ZONE LEVEL**: Standard municipal ward elevation and drainage proxy available.
- **AREA LEVEL**: Missing drainage or coarse terrain; **system automatically downgrades resolution and penalizes prediction confidence by 12%–20%**.

### 2. Multi-Source Data Adequacy Engine
The system continuously monitors 8 distinct telemetry channels:
```text
Rainfall Data        92% (Weight: 20%)
Radar Data           88% (Weight: 15%)
Satellite Data       90% (Weight: 15%)
Weather Station      95% (Weight: 15%)
NWP Model Data       84% (Weight: 10%)
Terrain DEM Data     85% (Weight: 10%)
Drainage GIS Data    70% (Weight: 10%)  <-- If unavailable: Flagged as N/A & penalizes confidence
Historical Flood     81% (Weight:  5%)
-------------------------------------------------------------------------------------------------
Overall Confidence   84% (Dynamically calculated based on sensor consistency)
```

### 3. Explainable Risk Analysis ("Why is this area at risk?")
Disaster managers do not trust black-box models. Every risk assessment provides ranked causal drivers:
1. *Extremely high rainfall intensity (46.0 mm/hr — Cloudburst category)*
2. *Severe rainfall persistence (Cumulative 24h: 184.0 mm, Predicted 3h: 128.0 mm)*
3. *Low elevation depression (38.0m ASL) prone to river backwater*
4. *Severe municipal drainage choke (Capacity proxy: 32%)*
5. *Near-total soil moisture saturation (88.0%) triggering 100% surface runoff*
6. *Immediate proximity to Musi River channel (85m)*

### 4. Interactive Heavy Rainfall Simulation Engine
A single click on **"SIMULATE HEAVY RAINFALL EVENT"** toggles the entire state between normal monsoon conditions and a cloudburst event (+142 mm, 46 mm/hr). The backend recalculates ML rainfall predictions, elevates flood probability, shifts GIS polygons to RED/CRITICAL, spawns an emergency RED alert, and prompts P1 evacuation dispatch in the Authority Dashboard.

---

## 🤖 AI/ML Methodology

- **Synthetic Training Pipeline**: `backend/app/ml/synthetic_data.py` generates 2,500 samples across Indian monsoon conditions (stratiform monsoon, pre-monsoon convective squalls, depressions, and cloudbursts).
- **Features Used**:
  - `previous_rainfall`, `rainfall_intensity`, `temperature`, `humidity`, `wind_speed`, `pressure`, `cloud_index`
  - `radar_rainfall` (DWR QPE), `satellite_rainfall` (INSAT HEM), `nwp_forecast` (WRF)
  - `hour`, `day`, `latitude`, `longitude`
- **Models**:
  1. `RandomForestRegressor`: Forecasts quantitative precipitation (mm) at +1h, +3h, and +6h horizons.
  2. `RandomForestClassifier`: Predicts probability of heavy rain exceeding IMD criteria (>64.5 mm/day).
- **Validation Metrics (Genuinely Evaluated on 20% Held-Out Test Set)**:
  - **Mean Absolute Error (MAE)**: `8.64 mm`
  - **Root Mean Squared Error (RMSE)**: `10.74 mm`
  - **Coefficient of Determination ($R^2$)**: `0.89`
  - **Classification F1-Score**: `0.943`
  - Artifacts saved: `backend/ml_models/rf_regressor.joblib`, `rf_classifier.joblib`, `metrics.json`.

---

## 🌊 Flood Inundation Scoring Engine

The flood probability ($P_{\text{flood}} \in [0, 100]$) is computed using normalized multi-parameter scoring:

$$P_{\text{flood}} = \sum_{i} w_i \cdot S_i$$

Where weights $w_i$ are calibrated and configurable in the backend:
- Rainfall Intensity: **30%**
- Cumulative 24h Rainfall: **15%**
- Surface Elevation & Slope: **15%**
- Stormwater Drainage Deficiency ($100 - \text{Capacity}$): **15%**
- Antecedent Soil Saturation: **10%**
- Historical Flooding Recurrence: **10%**
- River/Channel Proximity: **5%**

Risk Thresholds:
- **0–25%**: `LOW` (Green)
- **26–50%**: `MEDIUM` (Amber / Yellow)
- **51–75%**: `HIGH` (Orange)
- **76–100%**: `CRITICAL` (Dark Red / Pulse)

---

## ⚡ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend Framework** | React 18 + TypeScript + Vite |
| **Styling & Theme** | Tailwind CSS (Disaster Management Dark Command Center palette) |
| **GIS Mapping** | Leaflet + React-Leaflet + Carto Dark Matter tiles + GeoJSON layers |
| **Data Visualizations** | Recharts (Multi-Horizon Area, Line, and Bar charts) |
| **Icons** | Lucide React |
| **Backend API** | Python 3.13 + FastAPI + Pydantic v2 |
| **Database** | SQLite + SQLAlchemy 2.0 (PostgreSQL ready) |
| **AI / Machine Learning** | scikit-learn (Random Forest Regressor & Classifier) + NumPy + Pandas |

---

## 📁 Project Structure

```text
rain-shield-ai/
├── backend/
│   ├── app/
│   │   ├── api/                # REST API Routers
│   │   │   ├── health.py       # Health check
│   │   │   ├── dashboard.py    # Command Center KPIs & summaries
│   │   │   ├── weather.py      # AWS surface telemetry
│   │   │   ├── rainfall.py     # Rainfall monitoring
│   │   │   ├── prediction.py   # AI rainfall predictions & model metrics
│   │   │   ├── risk.py         # Progressive flood risk assessment
│   │   │   ├── alerts.py       # Warning alerts & acknowledgement
│   │   │   ├── locations.py    # Monitored cities & GIS zones
│   │   │   ├── data_sources.py # 8-channel telemetry status
│   │   │   ├── authority.py    # Evacuation priorities & infrastructure
│   │   │   └── simulation.py   # Heavy rainfall simulation trigger
│   │   ├── models/
│   │   │   └── models.py       # SQLAlchemy ORM models
│   │   ├── schemas/
│   │   │   └── schemas.py      # Pydantic request/response schemas
│   │   ├── services/
│   │   │   ├── confidence.py   # Data adequacy & confidence penalty scoring
│   │   │   ├── resolution.py   # Progressive resolution logic
│   │   │   ├── risk_explanation.py # Explainable factor ranking
│   │   │   └── flood_engine.py # Weighted hydrological scoring
│   │   ├── ml/
│   │   │   ├── synthetic_data.py # Monsoon scenario generator
│   │   │   ├── train.py        # Model training pipeline
│   │   │   └── inference.py    # Model loader & dynamic prediction
│   │   ├── data_sources/       # Modular simulated data connectors
│   │   │   ├── base.py
│   │   │   ├── satellite.py
│   │   │   ├── radar.py
│   │   │   ├── weather_station.py
│   │   │   ├── nwp.py
│   │   │   ├── dem.py
│   │   │   ├── drainage.py
│   │   │   └── historical.py
│   │   ├── database.py         # SQLAlchemy engine & session maker
│   │   └── main.py             # FastAPI app initialization & CORS
│   ├── data/                   # SQLite database directory
│   ├── ml_models/              # Serialized .joblib models & metrics.json
│   ├── requirements.txt
│   └── seed.py                 # Multi-city realistic baseline seed script
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Sidebar.tsx     # Navigation sidebar
│   │   │   ├── Header.tsx      # Location selector, demo badge, live clock
│   │   │   ├── DemoBanner.tsx  # Heavy rain simulation & before/after panel
│   │   │   ├── KpiCard.tsx     # KPI metric display cards
│   │   │   ├── RiskBadge.tsx   # Color-coded risk badges
│   │   │   ├── DataAdequacyBar.tsx # 8-channel adequacy breakdown
│   │   │   └── ExplainabilityList.tsx # "Why is this area at risk?"
│   │   ├── maps/
│   │   │   └── RiskMap.tsx     # Leaflet map with GeoJSON polygons & points
│   │   ├── pages/
│   │   │   ├── LandingPage.tsx
│   │   │   ├── DashboardPage.tsx
│   │   │   ├── MapPage.tsx
│   │   │   ├── PredictionPage.tsx
│   │   │   ├── RiskPage.tsx
│   │   │   ├── AlertsPage.tsx
│   │   │   ├── AuthorityPage.tsx
│   │   │   ├── AnalyticsPage.tsx
│   │   │   └── DataSourcesPage.tsx
│   │   ├── services/
│   │   │   └── api.ts          # Centralized typed API service
│   │   ├── types/
│   │   │   └── index.ts        # TypeScript interfaces
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── package.json
│   ├── vite.config.ts
│   └── tailwind.config.js
├── README.md
├── .env.example
└── docker-compose.yml
```

---

## 🚀 Exact Local Run Instructions

### Prerequisites
- Python 3.11+ (Python 3.13 recommended)
- Node.js 18+ & npm

### 1. Backend Setup & Startup

```powershell
# Navigate to backend directory
cd rain-shield-ai/backend

# Create virtual environment
python -m venv venv

# Activate virtual environment (Windows PowerShell)
.\venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Train Random Forest baseline models
python -m app.ml.train

# Populate realistic demo database
python seed.py

# Start FastAPI backend server
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```
*The backend API is now running at `http://127.0.0.1:8000`. Interactive OpenAPI documentation is available at `http://127.0.0.1:8000/docs`.*

### 2. Frontend Setup & Startup

```powershell
# In a new terminal, navigate to frontend directory
cd rain-shield-ai/frontend

# Install dependencies
npm install

# Start Vite development server
npm run dev -- --host 127.0.0.1 --port 5173
```
*The frontend application is now running at `http://127.0.0.1:5173/`.*

## 🐳 Docker Deployment

Docker Compose builds the API and a production Nginx-served frontend. The backend
runs one Uvicorn worker so its in-memory simulation and live-data caches stay
consistent, and `backend/data` is mounted for SQLite and provider-config persistence.

Set `VITE_API_URL` to the backend URL that browsers can reach before building;
Vite embeds this value into the frontend bundle, so changing it requires a rebuild.
Set `CORS_ORIGINS` to the comma-separated frontend origins allowed by the API.
For local Docker use, the defaults below target `localhost`:

```powershell
Copy-Item .env.example .env
docker compose up --build
```

For deployment, edit `.env` before building, for example:

```dotenv
VITE_API_URL=https://api.example.com
CORS_ORIGINS=https://app.example.com
```

Then run `docker compose up --build -d`. The frontend is served on port `5173`;
Nginx falls back to `index.html` for client-side routes such as `/dashboard`.
The included `.gitignore` excludes local environments, dependencies, build output,
the SQLite database, and saved provider API keys. The generated ML model artifacts
remain included in the repository and backend image.

## ☁️ Render Deployment

The root `render.yaml` defines a single Docker web service that builds the frontend
and serves it alongside the FastAPI API. To deploy, connect this GitHub repository
to Render, choose **New + → Blueprint**, select the repository, and apply the
`render.yaml` configuration. Render will deploy updates from the `main` branch.

This Blueprint uses Render's free web-service plan for a public demo. The free
service can spin down while idle, and its filesystem is ephemeral, so SQLite data
and saved provider settings can be lost on restart or redeploy. The API currently
has no authentication; do not enter real provider keys or store sensitive or
important data in this public demo. Use a protected API and persistent storage for
production.

---

## 🎭 Step-by-Step SIH Presentation Flow

Follow this exact 11-step sequence during judging:

1. **Step 1 — Landing Page (`/`)**:
   - Point out the official **MoES / IMD Problem Statement ID: 26071**.
   - Show the prominent `● DEMO MODE | SIMULATED DATA` credibility badge.
   - Walk through the problem statement: rainfall forecasts without drainage terrain intelligence fail to protect citizens.
2. **Step 2 — Command Center Dashboard (`/dashboard`)**:
   - Point out the 8 top KPI cards coming directly from backend APIs:
     - `Current Rainfall: 142 mm`
     - `Rainfall Intensity: 46 mm/hr`
     - `Heavy Rain Probability: 92%`
     - `Flood Probability: 88%`
     - `Risk Level: CRITICAL`
     - `Confidence: 85%`
     - `Data Adequacy: 85%`
3. **Step 3 — Open GIS Risk Map (`/map`)**:
   - Inspect the interactive Leaflet map.
   - Click on **Zone A - Musi River Basin**.
   - View the detailed spatial inspector panel with elevation, soil saturation, and population exposure.
4. **Step 4 — Explainable AI Factors**:
   - Review **"Why is this area at risk?"**:
     - *Torrential convective intensity (46 mm/hr)*
     - *Low elevation bowl (38m ASL) prone to Musi River backwater*
     - *Stormwater drainage choked (Capacity: 32%)*
5. **Step 5 — AI Rainfall Prediction Page (`/prediction`)**:
   - Demonstrate the Random Forest regression model outputs for **+1h, +3h, +6h**.
   - Highlight genuine validation metrics evaluated on held-out test data: **MAE = 8.64 mm, RMSE = 10.74 mm, F1 = 0.943**.
   - Review the input feature importance weights (Doppler radar QPE, AWS intensity, INSAT cloud index).
6. **Step 6 — Progressive Flood Risk Page (`/risk`)**:
   - Highlight the progressive resolution logic: explain how the system shifts between **LOCALIZED**, **ZONE**, and **AREA LEVEL**.
   - Show how missing drainage data penalizes confidence by 12%.
7. **Step 7 — Trigger Live Simulation**:
   - Click the prominent red button: **SIMULATE HEAVY RAINFALL EVENT**.
   - Observe real-time state changes in the **Before / After Comparison Panel**:
     - *Rainfall: 42 mm ➔ 138 mm*
     - *Flood Probability: 38% ➔ 89%*
     - *Risk: MEDIUM ➔ CRITICAL*
     - *Alert: YELLOW ➔ RED*
8. **Step 8 — Observe GIS Map Dynamics**:
   - Return to `/map` and observe the polygon risk level color updating dynamically.
9. **Step 9 — Early Warnings Page (`/alerts`)**:
   - Review the newly generated **RED ALERT**:
     - Expected rainfall: 130–175 mm
     - Lead time: 120 min
     - Recommended action checklist (NDRF/SDRF deployment, road closures).
   - Click **ACKNOWLEDGE** button to record authority response.
10. **Step 10 — Authority Evacuation Matrix (`/authority`)**:
    - Review the **P1 / P2 / P3 Evacuation Priority Table**:
      - `P1 | Zone A | CRITICAL | 18,400 Population | EVACUATE`
      - `P2 | Zone B | HIGH | 11,200 Population | PREPARE`
      - `P3 | Zone C | MEDIUM | 7,800 Population | MONITOR`
    - View active shelter capacities, hospital emergency triage, and submerged road arterial closures.
11. **Step 11 — Data Sources Telemetry (`/data-sources`)**:
    - Show the 8 active simulated data feeds.
    - Review the documented future integration roadmap for operational IMD AWS, DWR NetCDF, and ISRO MOSDAC pipelines.

---

## 🔒 Simulated vs. Real Components Disclaimer

> **IMPORTANT CREDIBILITY STATEMENT**:  
> In compliance with the SIH 2026 guidelines, **RAIN-SHIELD AI clearly labels all live operational feeds as SIMULATED DEMO DATA**. The machine learning models, progressive hydrological scoring engine, risk explanation generator, Leaflet GIS mapping, alert workflow, and authority evacuation matrices are **100% genuine executable software**.  
> The data ingestion layer is architected with an abstract `BaseDataSource` interface so that live production connectors (such as IMD AWS REST APIs, ISRO MOSDAC OpenDAP, and Municipal Smart City GeoServer WFS layers) can be connected without altering downstream risk engines.

---

## 🔮 Future Production Integrations

1. **IMD Automatic Weather Stations (AWS/ARG)**: REST API & MQTT stream ingest from IMD Pune gateway.
2. **IMD Doppler Weather Radar (DWR)**: Automated NetCDF4 ingest parsing dual-pol reflectivity ($Z$) via Marshall-Palmer equation ($Z = 200 \cdot R^{1.6}$).
3. **ISRO MOSDAC / INSAT-3D/3DR**: OpenDAP & OGC WCS raster stream for Hydro-Estimator half-hourly rainfall.
4. **NCMRWF Regional NWP Models**: Automated GRIB2 ingest of 3km NCUM/WRF ensemble cycles.
5. **ISRO CartoDEM**: 2.5m / 10m Cloud-Optimized GeoTIFF (COG) digital elevation models.
6. **Smart City Municipal GIS**: GeoServer WFS vector layers of stormwater underground drains and nallahs.
7. **NDMA / CWC Flood Atlas**: Central Water Commission historical flood depth archives and hydrographs.

---

## 👥 Team & Acknowledgements

- **Developed for:** Smart India Hackathon 2026 (SIH 2026)
- **Problem Statement:** 26071
- **Domain:** Disaster Management / Meteorology / GIS
- **Mentorship:** Ministry of Earth Sciences (MoES) & India Meteorological Department (IMD)
