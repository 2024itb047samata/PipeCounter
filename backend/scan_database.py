
import sqlite3

DATABASE_NAME = "pipecounter.db"


def get_scan_db():
    connection = sqlite3.connect(DATABASE_NAME)
    connection.row_factory = sqlite3.Row
    return connection


def generate_batch_sequence(connection, scan_date):
    cursor = connection.cursor()

    cursor.execute("BEGIN IMMEDIATE")

    cursor.execute("""
        INSERT INTO batch_sequences (scan_date, last_number)
        VALUES (?, 1)
        ON CONFLICT(scan_date)
        DO UPDATE SET last_number = last_number + 1
    """, (scan_date,))

    cursor.execute("""
        SELECT last_number
        FROM batch_sequences
        WHERE scan_date = ?
    """, (scan_date,))

    return cursor.fetchone()["last_number"]

def create_scan_table():
    connection = get_scan_db()
    cursor = connection.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS scans (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            batch_id TEXT UNIQUE NOT NULL,
            plant TEXT,
            status TEXT DEFAULT 'Completed',
            size TEXT,
            shift TEXT,
            tube_count INTEGER NOT NULL,
            quantity INTEGER,
            original_image_path TEXT NOT NULL,
            annotated_image_path TEXT,
            counted_by INTEGER,
            created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
    """)

    cursor.execute("PRAGMA table_info(scans)")
    columns = [row["name"] for row in cursor.fetchall()]

    if "quantity" not in columns:
        cursor.execute("ALTER TABLE scans ADD COLUMN quantity INTEGER")

    if "ai_count" not in columns:
        cursor.execute("ALTER TABLE scans ADD COLUMN ai_count INTEGER")

    if "final_count" not in columns:
        cursor.execute("ALTER TABLE scans ADD COLUMN final_count INTEGER")

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS batch_sequences (
            scan_date TEXT PRIMARY KEY,
            last_number INTEGER NOT NULL DEFAULT 0
        )
    """)

    connection.commit()
    connection.close()