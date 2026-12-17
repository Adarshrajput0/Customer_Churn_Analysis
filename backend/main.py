from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
import sqlite3

import pandas as pd
import io
import re

from fastapi import UploadFile, File, HTTPException

app = FastAPI(title="Customer Churn Intelligence API")

DB_PATH = Path(__file__).resolve().parent / "customer_churn.db"

# app.add_middleware(
#     CORSMiddleware,
#     allow_origins=[
#         "http://127.0.0.1:5500",
#         "http://localhost:5500",
#         "https://customerchurnanalysis-fronte-git-567ccc-adarshrajput0s-projects.vercel.app/"
#     ],
#     allow_credentials=False,
#     allow_methods=["*"],
#     allow_headers=["*"],
# )


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_connection():
    if not DB_PATH.is_file():
        raise FileNotFoundError(f"Database not found: {DB_PATH}")

    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    return conn


@app.get("/")
def home():
    return {"message": "Customer Churn API is running"}


@app.get("/api/debug")
def debug_database():

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT name
        FROM sqlite_master
        WHERE type='table';
    """)

    tables = [row[0] for row in cursor.fetchall()]

    conn.close()

    return {
        "database_path": str(DB_PATH),
        "database_exists": DB_PATH.exists(),
        "database_size": DB_PATH.stat().st_size,
        "tables": tables
    }


@app.get("/api/tables")
def get_tables():

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT name
        FROM sqlite_master
        WHERE type='table';
    """)

    tables = [row[0] for row in cursor.fetchall()]

    conn.close()

    return {"tables": tables}


@app.get("/api/schema")
def get_schema():

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT name
        FROM sqlite_master
        WHERE type='table';
    """)

    tables = [row[0] for row in cursor.fetchall()]

    schema = {}

    for table in tables:

        cursor.execute(f'PRAGMA table_info("{table}")')

        columns = cursor.fetchall()

        schema[table] = [
            {
                "column": col[1],
                "type": col[2]
            }
            for col in columns
        ]

    conn.close()

    return schema

@app.get("/api/summary")
def get_summary():

    conn = get_connection()
    cursor = conn.cursor()

    # Total customers
    cursor.execute("""
        SELECT COUNT(DISTINCT customerid)
        FROM db_subscription
    """)
    total_customers = cursor.fetchone()[0] or 0

    # Churned customers
    # A non-null cancellation_date indicates cancellation.
    cursor.execute("""
        SELECT COUNT(DISTINCT customerid)
        FROM db_subscription
        WHERE cancellation_date IS NOT NULL
          AND TRIM(cancellation_date) != ''
    """)
    churned_customers = cursor.fetchone()[0] or 0

    # Retained customers
    retained_customers = total_customers - churned_customers

    # Churn rate
    churn_rate = (
        (churned_customers / total_customers) * 100
        if total_customers > 0 else 0
    )

    # Retention rate
    retention_rate = (
        (retained_customers / total_customers) * 100
        if total_customers > 0 else 0
    )

    conn.close()

    return {
        "total_customers": total_customers,
        "churned_customers": churned_customers,
        "retained_customers": retained_customers,
        "churn_rate": round(churn_rate, 2),
        "retention_rate": round(retention_rate, 2)
    }



@app.get("/api/churn-by-plan")
def churn_by_plan():

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            plan_type,
            COUNT(DISTINCT customerid) AS total_customers,
            COUNT(DISTINCT CASE
                WHEN cancellation_date IS NOT NULL
                AND TRIM(cancellation_date) != ''
                THEN customerid
            END) AS churned_customers
        FROM db_subscription
        GROUP BY plan_type
        ORDER BY total_customers DESC
    """)

    rows = cursor.fetchall()
    conn.close()

    result = []

    for row in rows:
        total = row[1]
        churned = row[2]

        result.append({
            "plan_type": row[0],
            "total_customers": total,
            "churned_customers": churned,
            "churn_rate": round(
                (churned / total) * 100, 2
            ) if total else 0
        })

    return result

@app.get("/api/churn-by-contract")
def churn_by_contract():

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            contract_type,
            COUNT(DISTINCT customerid) AS total_customers,

            COUNT(DISTINCT CASE
                WHEN cancellation_date IS NOT NULL
                AND TRIM(cancellation_date) != ''
                THEN customerid
            END) AS churned_customers

        FROM db_subscription
        GROUP BY contract_type
        ORDER BY total_customers DESC
    """)

    rows = cursor.fetchall()
    conn.close()

    result = []

    for row in rows:

        total = row[1]
        churned = row[2]

        result.append({
            "contract_type": row[0],
            "total_customers": total,
            "churned_customers": churned,
            "churn_rate": round(
                (churned / total) * 100, 2
            ) if total else 0
        })

    return result

@app.get("/api/churn-reasons")
def churn_reasons():

    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT
            cancellation_reason,
            COUNT(DISTINCT customerid) AS total_customers
        FROM db_subscription
        WHERE cancellation_date IS NOT NULL
          AND TRIM(cancellation_date) != ''
          AND cancellation_reason IS NOT NULL
          AND TRIM(cancellation_reason) != ''
        GROUP BY cancellation_reason
        ORDER BY total_customers DESC
    """)

    rows = cursor.fetchall()
    conn.close()

    return [
        {
            "reason": row[0],
            "customers": row[1]
        }
        for row in rows
    ]
    
    
    # ==========================================
# DYNAMIC CUSTOMER DATASET ANALYSIS
# ==========================================

def normalize_column(column):
    """Normalize column names for automatic detection."""
    return re.sub(r"[^a-z0-9]", "", str(column).lower())


def find_column(df, possible_names):
    """Find a matching column even if its name varies."""

    columns = {
        normalize_column(col): col
        for col in df.columns
    }

    for name in possible_names:
        normalized = normalize_column(name)

        if normalized in columns:
            return columns[normalized]

    return None


def convert_churn(value):
    """Convert common churn values into True/False."""

    if pd.isna(value):
        return None

    value = str(value).strip().lower()

    if value in ["yes", "true", "1", "churned", "cancelled", "canceled"]:
        return True

    if value in ["no", "false", "0", "retained", "active"]:
        return False

    return None


@app.post("/api/analyze-upload")
async def analyze_uploaded_dataset(file: UploadFile = File(...)):

    filename = file.filename.lower()

    if not filename.endswith((".csv", ".xlsx", ".xls")):
        raise HTTPException(
            status_code=400,
            detail="Only CSV, XLSX and XLS files are supported."
        )

    try:
        contents = await file.read()

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty."
            )

        if filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(contents))
        else:
            df = pd.read_excel(io.BytesIO(contents))

        if df.empty:
            raise HTTPException(
                status_code=400,
                detail="The uploaded dataset contains no records."
            )

        if len(df.columns) > 200:
            raise HTTPException(
                status_code=400,
                detail="Dataset contains too many columns."
            )

        if len(df) > 100000:
            raise HTTPException(
                status_code=400,
                detail="Maximum supported dataset size is 100,000 rows."
            )

        # ----------------------------------
        # Detect important columns
        # ----------------------------------

        churn_col = find_column(
            df,
            ["Churn", "Exited", "IsChurned", "CustomerStatus"]
        )

        cancellation_col = find_column(
            df,
            ["CancellationDate", "CancelDate"]
        )

        customer_col = find_column(
            df,
            ["CustomerID", "CustomerId", "ClientID", "ID"]
        )

        plan_col = find_column(
            df,
            ["Plan", "PlanType", "SubscriptionPlan", "InternetService"]
        )

        contract_col = find_column(
            df,
            ["Contract", "ContractType", "ContractTerm"]
        )

        reason_col = find_column(
            df,
            ["ChurnReason", "CancellationReason", "Reason"]
        )

        # ----------------------------------
        # Validate churn information
        # ----------------------------------

        if churn_col is None and cancellation_col is None:
            raise HTTPException(
                status_code=400,
                detail=(
                    "Could not detect a churn column. "
                    "Include a column named Churn, or CancellationDate."
                )
            )

        if churn_col is not None:

            churn_values = df[churn_col].apply(convert_churn)

            if churn_values.notna().sum() == 0:
                raise HTTPException(
                    status_code=400,
                    detail="No recognizable Yes/No churn values were found."
                )

            # Exclude records with unknown churn status.
            valid = churn_values.notna()
            df = df.loc[valid].copy()
            df["_churn"] = churn_values.loc[valid].astype(bool)

        else:

            cancellation_values = (
                df[cancellation_col]
                .astype("string")
                .str.strip()
            )

            df["_churn"] = (
                cancellation_values.notna()
                & cancellation_values.ne("")
            )

        # ----------------------------------
        # Remove duplicate customer records
        # ----------------------------------

        if customer_col is not None:

            df = df.drop_duplicates(
                subset=[customer_col]
            )

        total = len(df)

        if total == 0:
            raise HTTPException(
                status_code=400,
                detail="No valid customer records found."
            )

        churned = int(df["_churn"].sum())
        retained = total - churned

        churn_rate = round((churned / total) * 100, 2)
        retention_rate = round((retained / total) * 100, 2)

        # ----------------------------------
        # Churn by plan
        # ----------------------------------

        plan_results = []

        if plan_col:

            grouped = df.groupby(
                plan_col,
                dropna=False
            )

            for name, group in grouped:

                group_total = len(group)
                group_churned = int(group["_churn"].sum())

                plan_results.append({
                    "plan_type": str(name),
                    "total_customers": group_total,
                    "churned_customers": group_churned,
                    "churn_rate": round(
                        group_churned / group_total * 100, 2
                    )
                })

        # ----------------------------------
        # Churn by contract
        # ----------------------------------

        contract_results = []

        if contract_col:

            grouped = df.groupby(
                contract_col,
                dropna=False
            )

            for name, group in grouped:

                group_total = len(group)
                group_churned = int(group["_churn"].sum())

                contract_results.append({
                    "contract_type": str(name),
                    "total_customers": group_total,
                    "churned_customers": group_churned,
                    "churn_rate": round(
                        group_churned / group_total * 100, 2
                    )
                })

        # ----------------------------------
        # Cancellation reasons
        # ----------------------------------

        reasons = []

        if reason_col:

            churned_df = df[df["_churn"]]

            counts = (
                churned_df[reason_col]
                .dropna()
                .astype(str)
                .str.strip()
            )

            counts = counts[counts != ""].value_counts()

            reasons = [
                {
                    "reason": str(reason),
                    "customers": int(count)
                }
                for reason, count in counts.items()
            ]

        # ----------------------------------
        # Return complete analysis
        # ----------------------------------

        return {
            "success": True,
            "source": "uploaded_dataset",
            "filename": file.filename,

            "summary": {
                "total_customers": total,
                "churned_customers": churned,
                "retained_customers": retained,
                "churn_rate": churn_rate,
                "retention_rate": retention_rate
            },

            "churn_by_plan": plan_results,
            "churn_by_contract": contract_results,
            "churn_reasons": reasons,

            "dataset_info": {
                "rows_analyzed": total,
                "columns_found": list(df.columns.drop("_churn")),
                "customer_id_detected": customer_col is not None,
                "plan_detected": plan_col is not None,
                "contract_detected": contract_col is not None,
                "reasons_detected": reason_col is not None
            }
        }

    except HTTPException:
        raise

    except Exception as error:
        raise HTTPException(
            status_code=400,
            detail=f"Could not process dataset: {str(error)}"
        )

    finally:
        await file.close()
    
   # ======================================================
# DYNAMIC CSV / EXCEL DATASET ANALYSIS
# ======================================================

@app.post("/api/analyze-upload")
async def analyze_uploaded_dataset(file: UploadFile = File(...)):

    try:

        # Validate file extension
        filename = file.filename.lower()

        if not filename.endswith((".csv", ".xlsx", ".xls")):
            raise HTTPException(
                status_code=400,
                detail="Only CSV, XLSX and XLS files are supported."
            )

        # Read uploaded file with a 10 MB limit
        contents = await file.read(10 * 1024 * 1024 + 1)

        if len(contents) > 10 * 1024 * 1024:
            raise HTTPException(
                status_code=413,
                detail="File size must not exceed 10 MB."
            )

        if not contents:
            raise HTTPException(
                status_code=400,
                detail="Uploaded file is empty."
            )

        # Load dataset
        if filename.endswith(".csv"):
            df = pd.read_csv(io.BytesIO(contents))

        else:
            df = pd.read_excel(io.BytesIO(contents))

        if df.empty:
            raise HTTPException(
                status_code=400,
                detail="The uploaded dataset contains no records."
            )

        # Clean column names
        df.columns = [
            re.sub(r"[^a-z0-9]", "", str(col).lower())
            for col in df.columns
        ]

        # Remove completely empty rows
        df = df.dropna(how="all")

        # Column detection
        def find_column(aliases):

            for alias in aliases:

                normalized = re.sub(
                    r"[^a-z0-9]", "", alias.lower()
                )

                if normalized in df.columns:
                    return normalized

            return None

        customer_col = find_column([
            "customerid",
            "customer_id",
            "customer",
            "userid",
            "user_id",
            "id"
        ])

        churn_col = find_column([
            "churn",
            "ischurned",
            "churnstatus",
            "customerstatus",
            "exited",
            "attrition"
        ])

        cancellation_date_col = find_column([
            "cancellationdate",
            "cancellation_date",
            "canceldate",
            "terminationdate"
        ])

        plan_col = find_column([
            "plantype",
            "plan",
            "internetservice",
            "subscriptiontype",
            "product"
        ])

        contract_col = find_column([
            "contract",
            "contracttype",
            "contract_type",
            "paymentterm"
        ])

        reason_col = find_column([
            "cancellationreason",
            "churnreason",
            "reason",
            "exitreason"
        ])

        # Determine churn status
        if churn_col:

            churn_values = (
                df[churn_col]
                .astype(str)
                .str.strip()
                .str.lower()
            )

            churned = churn_values.isin([
                "yes",
                "true",
                "1",
                "churned",
                "exited",
                "cancelled",
                "canceled"
            ])

        elif cancellation_date_col:

            cancellation_values = (
                df[cancellation_date_col]
                .astype(str)
                .str.strip()
                .str.lower()
            )

            churned = ~cancellation_values.isin([
                "",
                "nan",
                "none",
                "null",
                "nat"
            ])

        else:

            raise HTTPException(
                status_code=400,
                detail=(
                    "Could not identify a churn column. "
                    "Please include Churn, Exited, "
                    "CustomerStatus or CancellationDate."
                )
            )

        # Calculate customer counts
        df = df.copy()

        df["_churned"] = churned

        # Deduplicate by customer ID.
        # Assumes each customer's first row represents their record.
        if customer_col:

            df = df.drop_duplicates(
                subset=[customer_col],
                keep="first"
            )

        total = len(df)

        if total == 0:
            raise HTTPException(
                status_code=400,
                detail="No valid customer records were found."
            )

        churned_count = int(df["_churned"].sum())

        retained_count = total - churned_count

        churn_rate = (churned_count / total) * 100

        retention_rate = (retained_count / total) * 100

        # Summary
        summary = {
            "total_customers": total,
            "churned_customers": churned_count,
            "retained_customers": retained_count,
            "churn_rate": round(churn_rate, 2),
            "retention_rate": round(retention_rate, 2)
        }

        # Group analysis
        def group_analysis(column):

            if not column:
                return []

            result = []

            grouped = df.groupby(
                column,
                dropna=False
            )

            for name, group in grouped:

                group_total = len(group)

                group_churned = int(
                    group["_churned"].sum()
                )

                result.append({

                    "category": (
                        "Unknown"
                        if pd.isna(name)
                        else str(name)
                    ),

                    "total_customers": group_total,

                    "churned_customers": group_churned,

                    "churn_rate": round(
                        (group_churned / group_total) * 100,
                        2
                    ) if group_total else 0

                })

            return sorted(
                result,
                key=lambda item: item["total_customers"],
                reverse=True
            )

        # Plan analysis
        plans = group_analysis(plan_col)

        for item in plans:
            item["plan_type"] = item.pop("category")

        # Contract analysis
        contracts = group_analysis(contract_col)

        for item in contracts:
            item["contract_type"] = item.pop("category")

        # Churn reason analysis
        reasons = []

        if reason_col:

            churned_df = df[df["_churned"]]

            reason_groups = (
                churned_df[reason_col]
                .dropna()
                .astype(str)
                .str.strip()
            )

            reason_groups = reason_groups[
                reason_groups != ""
            ]

            reason_counts = reason_groups.value_counts()

            reasons = [
                {
                    "reason": str(reason),
                    "customers": int(count)
                }

                for reason, count in reason_counts.items()
            ]

        # Final response
        return {

            "success": True,

            "filename": file.filename,

            "summary": summary,

            "churn_by_plan": plans,

            "churn_by_contract": contracts,

            "churn_reasons": reasons,

            "detected_columns": {

                "customer_id": customer_col,

                "churn": churn_col,

                "cancellation_date": cancellation_date_col,

                "plan": plan_col,

                "contract": contract_col,

                "reason": reason_col

            }

        }

    except HTTPException:
        raise

    except Exception as error:

        print("Dataset analysis error:", str(error))

        raise HTTPException(
            status_code=400,
            detail=(
                "Unable to process this file. "
                "Check that it is a valid CSV or Excel dataset."
            )
        )

    finally:
        await file.close()