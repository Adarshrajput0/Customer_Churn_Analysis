from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
import sqlite3

app = FastAPI(title="Customer Churn Intelligence API")

# Exact database path from Jupyter
# DB_PATH = Path(
#     r"C:\Users\adars\OneDrive\Desktop\Data Analysis\customer_churn.db"
# )

from pathlib import Path

DB_PATH = Path(__file__).resolve().parent / "customer_churn.db"
# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def get_connection():

    if not DB_PATH.is_file():
        raise FileNotFoundError(f"Database not found: {DB_PATH}")

    return sqlite3.connect(str(DB_PATH))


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
    
    
   