"""Train all five models of the python-projects collection.

    python -m app.train          # from backend/ (≈30 s)

Every project keeps its original split for a like-for-like comparison and adds
cross-validation, because several test sets are tiny (heart: 31 patients).
"""
from __future__ import annotations

import json
import time
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import sklearn
from sklearn.calibration import CalibratedClassifierCV
from sklearn.compose import ColumnTransformer
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.impute import SimpleImputer
from sklearn.isotonic import IsotonicRegression
from sklearn.linear_model import LinearRegression, LogisticRegression
from sklearn.metrics import (accuracy_score, confusion_matrix, mean_absolute_error, r2_score, recall_score,
                             roc_auc_score)
from sklearn.model_selection import KFold, StratifiedKFold, cross_val_predict, cross_val_score, train_test_split
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler
from sklearn.svm import SVC

BASE = Path(__file__).resolve().parents[1]
DATA, MODELS = BASE / "data", BASE / "models"


def r(x, n=4):
    return round(float(x), n)


# --------------------------------------------------------------------------- #
def house() -> dict:
    df = pd.read_csv(DATA / "housing.csv")
    X, y = df.drop(columns="price"), df["price"]          # price in $100,000s, capped at 5.0
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=2)   # original split
    lin = LinearRegression().fit(X_tr, y_tr)
    hgb = HistGradientBoostingRegressor(max_iter=600, learning_rate=0.06, max_leaf_nodes=63, random_state=2)
    p_lin, p_hgb = lin.predict(X_te), hgb.fit(X_tr, y_tr).predict(X_te)
    err = np.abs(y_te - p_hgb)
    final = HistGradientBoostingRegressor(max_iter=600, learning_rate=0.06, max_leaf_nodes=63, random_state=2).fit(X, y)
    joblib.dump(final, MODELS / "house.joblib", compress=3)
    return {
        "features": list(X.columns),
        "ranges": {c: [r(X[c].quantile(.01), 3), r(X[c].quantile(.99), 3)] for c in X},
        "median": {c: r(X[c].median(), 3) for c in X},
        "results": {"original": {"name": "Linear regression (original)", "r2": r(r2_score(y_te, p_lin)), "mae": r(mean_absolute_error(y_te, p_lin))},
                    "new": {"name": "Gradient boosting", "r2": r(r2_score(y_te, p_hgb)), "mae": r(mean_absolute_error(y_te, p_hgb))}},
        "interval": r(np.quantile(err, 0.8), 3), "cap": 5.0, "share_capped": r((y >= 5).mean()),
        "rows": int(len(df)),
    }


def marks() -> dict:
    df = pd.read_csv(DATA / "hours_marks_50.csv")
    cv = KFold(5, shuffle=True, random_state=0)
    lin_cv = cross_val_predict(LinearRegression(), df[["Hours"]], df.Marks, cv=cv)
    iso = IsotonicRegression(y_min=0, y_max=100, out_of_bounds="clip")
    iso_cv = cross_val_predict(iso, df.Hours, df.Marks, cv=cv)
    lin = LinearRegression().fit(df[["Hours"]], df.Marks)
    iso.fit(df.Hours, df.Marks)
    joblib.dump({"linear": lin, "curve": iso}, MODELS / "marks.joblib")
    grid = np.round(np.arange(0, 10.01, 0.25), 2)
    return {
        "points": df[["Hours", "Marks"]].values.tolist(),
        "line": {"grid": grid.tolist(), "linear": np.round(lin.predict(pd.DataFrame({"Hours": grid})), 2).tolist(),
                 "curve": np.round(iso.predict(grid), 2).tolist()},
        "results": {"original": {"name": "Straight line (original)", "r2": r(r2_score(df.Marks, lin_cv)), "mae": r(mean_absolute_error(df.Marks, lin_cv), 2)},
                    "new": {"name": "Rising curve capped at 100 (isotonic)", "r2": r(r2_score(df.Marks, iso_cv)), "mae": r(mean_absolute_error(df.Marks, iso_cv), 2)}},
        "linear_at_10h": r(lin.predict(pd.DataFrame({"Hours": [10]}))[0], 1),
        "original_eval": "MAE/MSE/RMSE were computed on the same 50 rows the model was trained on",
        "rows": int(len(df)),
    }


def pakistan() -> dict:
    df = pd.read_csv(DATA / "student_dataset_pakistan_updated.csv")
    comps = ["Midterm_Score", "Final_Score", "Assignments_Avg", "Quizzes_Avg", "Participation_Score", "Projects_Score"]
    num = ["Age", "Attendance (%)", "Midterm_Score", "Assignments_Avg", "Quizzes_Avg", "Participation_Score",
           "Projects_Score", "study_hour_per_week", "stress_level"]
    cv = KFold(5, shuffle=True, random_state=0)
    r2_orig = cross_val_score(LinearRegression(), df[["study_hour_per_week", "Midterm_Score"]], df.Final_Score, cv=cv, scoring="r2").mean()
    cat = ["Gender", "Department", "family_income", "internet_access", "parent_education"]
    pre = ColumnTransformer([("n", "passthrough", num), ("c", OneHotEncoder(handle_unknown="ignore"), cat)])
    r2_all = cross_val_score(make_pipeline(pre, LinearRegression()), df[num + cat], df.Final_Score, cv=cv, scoring="r2").mean()
    total = LinearRegression().fit(df[comps], df.Total_Score)
    bands = df.groupby("Grade").Total_Score.agg(["min", "max"]).round(2)
    corr = df[num + ["Final_Score"]].corr()["Final_Score"].drop("Final_Score").round(3).to_dict()
    return {
        "components": comps, "weights": [r(w, 3) for w in total.coef_], "total_r2": r(r2_score(df.Total_Score, total.predict(df[comps])), 6),
        "grade_bands": {g: [r(v["min"], 2), r(v["max"], 2)] for g, v in bands.iterrows()},
        "grade_cutoffs": [["A", 85], ["B", 70], ["C", 55], ["D", 40], ["F", 0]],
        "grade_counts": df.Grade.value_counts().to_dict(),
        "final_correlations": corr, "final_mean": r(df.Final_Score.mean(), 2), "final_std": r(df.Final_Score.std(), 2),
        "results": {"original": {"name": "Linear regression: study hours + midterm → final", "r2": r(r2_orig)},
                    "all_features": {"name": "Linear regression: all 14 columns → final", "r2": r(r2_all)}},
        "rows": int(len(df)),
    }


def classifier_report(y, pred, prob) -> dict:
    tn, fp, fn, tp = confusion_matrix(y, pred).ravel()
    return {"accuracy": r(accuracy_score(y, pred)), "sensitivity": r(recall_score(y, pred)), "specificity": r(tn / (tn + fp)),
            "auc": r(roc_auc_score(y, prob)), "confusion": {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp)}}


def diabetes() -> dict:
    df = pd.read_csv(DATA / "diabetes.csv")
    X, y = df.drop(columns="Outcome"), df.Outcome
    zeros = {c: int((X[c] == 0).sum()) for c in ["Glucose", "BloodPressure", "SkinThickness", "Insulin", "BMI"]}
    cv = StratifiedKFold(10, shuffle=True, random_state=0)
    # the original linear SVM, but scaling inside the pipeline and calibrated probabilities for a risk %
    make = lambda: CalibratedClassifierCV(make_pipeline(StandardScaler(), SVC(kernel="linear")), cv=5)
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, stratify=y, random_state=2)   # original split
    m = make().fit(X_tr, y_tr)
    p = m.predict_proba(X_te)[:, 1]
    cv_prob = cross_val_predict(make(), X, y, cv=cv, method="predict_proba")[:, 1]
    lr_auc = cross_val_score(make_pipeline(SimpleImputer(missing_values=0, strategy="median"), StandardScaler(), LogisticRegression(max_iter=1000)),
                             X, y, cv=cv, scoring="roc_auc").mean()
    joblib.dump(make().fit(X, y), MODELS / "diabetes.joblib")
    lin = make_pipeline(StandardScaler(), SVC(kernel="linear")).fit(X, y)
    coef = dict(zip(X.columns, lin[-1].coef_[0].round(3)))
    return {
        "features": list(X.columns), "median": {c: r(X[c].median(), 3) for c in X}, "zeros": zeros,
        "results": {"original_split": classifier_report(y_te, (p >= .5).astype(int), p),
                    "cv10": classifier_report(y, (cv_prob >= .5).astype(int), cv_prob),
                    "original_reported_test_accuracy": 0.7727, "logreg_cv_auc": r(lr_auc)},
        "weights": coef, "rows": int(len(df)), "positive_share": r(y.mean()),
    }


def heart() -> dict:
    df = pd.read_csv(DATA / "heart_disease_data.csv")
    X, y = df.drop(columns="target"), df.target
    cat = ["cp", "restecg", "slope", "ca", "thal"]
    num = [c for c in X if c not in cat]
    make = lambda: make_pipeline(ColumnTransformer([("n", StandardScaler(), num), ("c", OneHotEncoder(handle_unknown="ignore"), cat)]),
                                 LogisticRegression(max_iter=1000, C=0.3))
    orig = lambda: make_pipeline(StandardScaler(), LogisticRegression(max_iter=1000))
    cv = StratifiedKFold(10, shuffle=True, random_state=0)
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.1, stratify=y, random_state=2)   # original 90/10 split
    res = {}
    for key, mk in (("original", orig), ("new", make)):
        p = mk().fit(X_tr, y_tr).predict_proba(X_te)[:, 1]
        cvp = cross_val_predict(mk(), X, y, cv=cv, method="predict_proba")[:, 1]
        res[key] = {"split31": classifier_report(y_te, (p >= .5).astype(int), p), "cv10": classifier_report(y, (cvp >= .5).astype(int), cvp)}
    joblib.dump(make().fit(X, y), MODELS / "heart.joblib")
    return {"features": list(X.columns), "median": {c: r(X[c].median(), 3) for c in X}, "results": res,
            "rows": int(len(df)), "positive_share": r(y.mean())}


def train() -> dict:
    t0 = time.time()
    MODELS.mkdir(parents=True, exist_ok=True)
    info = {"house": house(), "marks": marks(), "pakistan": pakistan(), "diabetes": diabetes(), "heart": heart(),
            "sklearn_version": sklearn.__version__, "trained_at": time.strftime("%Y-%m-%d %H:%M UTC", time.gmtime())}
    info["trained_in_seconds"] = round(time.time() - t0, 1)
    (MODELS / "model_info.json").write_text(json.dumps(info, indent=2, default=lambda o: o.item() if hasattr(o, "item") else str(o)))
    for k in ("house", "marks", "pakistan"):
        print(k, json.dumps(info[k]["results"]))
    print("diabetes", info["diabetes"]["results"]["original_split"]["accuracy"], info["diabetes"]["results"]["cv10"])
    print("heart", {k: (v["split31"]["accuracy"], v["cv10"]["accuracy"], v["cv10"]["auc"]) for k, v in info["heart"]["results"].items()})
    print("pakistan weights", info["pakistan"]["weights"], info["pakistan"]["total_r2"], info["pakistan"]["grade_bands"])
    return info


if __name__ == "__main__":
    train()
