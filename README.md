# ML Projects Hub

Five beginner machine-learning projects from
[python-projects.github.io](https://github.com/Huzaima372/python-projects.github.io), retrained, checked honestly
and turned into one web app you can use in the browser.

| Project | What you can do | Original | This app |
|---|---|---|---|
| **California house prices** | Pick a city or move the sliders and get a price with a likely range | Linear regression, R² 0.60 | Gradient boosting, R² 0.85 |
| **Marks from study hours** | Choose hours studied and see the mark on a chart | Straight line, says 107.6/100 at 10 h | Rising curve capped at 100, R² 0.997 |
| **Pakistan student grades** | Enter six scores and get the total, the letter grade and what the final exam would need | Final-score predictor, R² −0.01 | Exact grade calculator |
| **Diabetes risk** | Enter eight measurements and get a risk percentage | SVM with a yes/no answer | Same SVM, calibrated to give a % |
| **Heart disease risk** | Enter 13 clinical values and get a risk percentage | 81.5% accuracy (10-fold) | 85.8% accuracy (10-fold) |

- **Frontend:** React 19 + Vite, deployed on **Vercel**. Hash routing, live predictions while you type, form values saved in `localStorage`, GitHub buttons in the header, on every project page (linking to that project's folder) and on the About page.
- **Backend:** FastAPI + scikit-learn, deployed on **Render** (free plan).

```
├── backend/            FastAPI app, training script, data and trained models
│   ├── app/main.py     API
│   ├── app/train.py    retrains all models (about 5 s)
│   ├── data/           the five CSV files
│   └── models/         *.joblib + model_info.json
├── frontend/           React app
├── ml/original/        the original notebooks and scripts, unchanged
└── render.yaml         Render Blueprint
```

The [ML Projects Hub walkthrough](https://aneeqorax.site/work/ml-projects-hub/) gives a
short introduction to the five experiments. To reproduce the comparisons, use the
training and API instructions below.

## What was found and fixed

Every model was first re-run exactly as the notebook had it, on the notebook's own split, so the "before" numbers are fair. Cross-validation was then added because several test sets are tiny.

**House prices**
- Linear regression can't follow how prices jump near the coast. Gradient boosting cuts the typical error from about $54k to $30k (R² 0.60 → 0.85, same 80/20 split).
- The notebook's final prediction fed unscaled numbers into a model trained on scaled data, so its printed price was wrong. Scaling is now part of the saved model.
- About 4.8% of districts are recorded at the $500,001 ceiling; predictions are clipped to $15k–$500k and the page warns when you hit the cap.

**Marks from study hours**
- The notebook measured its error on the same 50 rows it trained on.
- A straight line predicts 107.6 marks for 10 hours. An isotonic (always-rising) curve fits better (5-fold R² 0.968 → 0.997, error 3.6 → 1.1 marks) and never passes 100.

**Pakistan student grades**
- The final exam score has no relationship with any other column (all correlations below ±0.05). The notebook's own R² was −0.01 and using all 14 columns gives −0.03, so the README's claim that study hours etc. affect the final score isn't supported.
- The notebook's last cell passed one value to a two-feature model and crashed.
- The total turns out to be the plain average of the six scores (R² = 1.000), with grade cut-offs A ≥ 85, B ≥ 70, C ≥ 55, D ≥ 40. The page is now an exact calculator that also tells you what final-exam score would lift you to the next grade.

**Diabetes**
- The SVM is kept: nothing else tried was clearly better (≈ 77% accuracy, AUC 0.83 for both SVM and logistic regression).
- It catches only about 56% of people who have diabetes. That number is shown instead of being hidden behind accuracy.
- Zeros in the data mean "not measured" (374 rows have insulin 0, 227 have skin thickness 0).
- The notebook printed the test accuracy labelled "training accuracy" and fitted the scaler on all rows before splitting. The scaler now lives inside the pipeline.

**Heart disease**
- Chest-pain type, thalassemia, ECG, slope and vessel count are categories, so they are one-hot encoded, and the numeric columns are scaled. 10-fold accuracy goes from 81.5% to 85.8% (AUC 0.898 → 0.916). On the notebook's 31-patient test set: 74.2% → 80.6%.
- The README reported MAE and R², which don't make sense for a yes/no prediction. The page shows sensitivity, specificity, AUC and a confusion matrix.

## Run locally

```bash
# backend
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m app.train          # optional: models are already included
uvicorn app.main:app --reload --port 8000               # docs at http://localhost:8000/docs

# frontend (new terminal)
cd frontend
cp .env.example .env.local   # set VITE_API_URL=http://localhost:8000
npm install
npm run dev                  # http://localhost:5173
```

## Deploy

### 1. Push to GitHub
Put this folder in a repository (for example a new `ml-projects-hub` repo, or a folder inside `python-projects.github.io`).

### 2. Backend on Render
1. Render dashboard → **New → Blueprint** → choose the repository. `render.yaml` creates the `ml-projects-hub-api` web service (root `backend`, Python 3.12.8).
2. Wait for the deploy, then open `https://<your-service>.onrender.com/health`. It should return `"model_loaded": true`.

Manual setup instead of the Blueprint: **New → Web Service**, root directory `backend`, build `pip install -r requirements.txt`, start `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, env var `PYTHON_VERSION=3.12.8`.

### 3. Frontend on Vercel
1. Vercel → **Add New → Project** → import the repository, set **Root Directory** to `frontend` (framework Vite is detected).
2. Environment variables:
   - `VITE_API_URL` = your Render URL, e.g. `https://ml-projects-hub-api.onrender.com`
   - `VITE_GITHUB_URL` = the repository the GitHub buttons should open (default `https://github.com/Huzaima372/python-projects.github.io`; project pages link to `<url>/tree/main/<project folder>`)
3. Deploy.

### 4. Lock down CORS
In Render, set `ALLOWED_ORIGINS` to your Vercel URL (e.g. `https://ml-projects-hub.vercel.app`) and redeploy.

> The free Render plan sleeps after 15 minutes idle. The first visit can take up to a minute; the badge in the header shows "Connecting…" and retries automatically.

## API

| Method | Path | Body |
|---|---|---|
| GET | `/health` | – |
| GET | `/api/info` | – (metrics and chart data for every project) |
| POST | `/api/house/predict` | `MedInc, HouseAge, AveRooms, AveBedrms, Population, AveOccup, Latitude, Longitude` |
| POST | `/api/marks/predict` | `{"hours": 6}` |
| POST | `/api/pakistan/grade` | `Midterm_Score, Final_Score, Assignments_Avg, Quizzes_Avg, Participation_Score, Projects_Score` |
| POST | `/api/diabetes/predict` | `Pregnancies, Glucose, BloodPressure, SkinThickness, Insulin, BMI, DiabetesPedigreeFunction, Age` |
| POST | `/api/heart/predict` | `age, sex, cp, trestbps, chol, fbs, restecg, thalach, exang, oldpeak, slope, ca, thal` |

Interactive docs: `/docs`.

## Notes
- `scikit-learn` is pinned to 1.9.1 because the saved `.joblib` models must be loaded with the version that trained them. If you change it, run `python -m app.train` again.
- The diabetes and heart pages are learning projects on small public datasets, not medical tools.

Made by **Huzaima Aneeq**.
