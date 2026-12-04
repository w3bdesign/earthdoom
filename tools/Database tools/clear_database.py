"""Delete all data from every table in the public schema.

The table structure stays. So does `_prisma_migrations`, so Prisma still knows
which migrations have run.

Usage:
    python clear_database.py        # asks for confirmation first
    python clear_database.py --yes  # skips the confirmation
"""

import os
import sys

import dotenv
import psycopg2

dotenv.load_dotenv()

DATABASE_URL = os.environ.get("DATABASE_URL")

# Tables that must survive a wipe
KEEP_TABLE = "_prisma_migrations"

LIST_TABLES = """
    SELECT tablename
      FROM pg_tables
     WHERE schemaname = 'public'
       AND tablename <> %s
     ORDER BY tablename
"""

# One TRUNCATE for every table, run inside the database. format('%I') quotes
# each name there, so no SQL is built in Python. A single statement also keeps
# the wipe all-or-nothing.
TRUNCATE_ALL = """
DO $$
DECLARE
    table_list text;
BEGIN
    SELECT string_agg(format('%I.%I', schemaname, tablename), ', ')
      INTO table_list
      FROM pg_tables
     WHERE schemaname = 'public'
       AND tablename <> '_prisma_migrations';

    IF table_list IS NOT NULL THEN
        EXECUTE 'TRUNCATE TABLE ' || table_list || ' CASCADE';
    END IF;
END
$$;
"""


def connect_to_db():
    """Open a connection, or return None if that fails."""
    if not DATABASE_URL:
        print("DATABASE_URL is not set (put it in a .env file).")
        return None
    try:
        return psycopg2.connect(DATABASE_URL)
    except psycopg2.Error as e:
        print(f"Unable to connect to the database: {e}")
        return None


def confirm(conn, tables):
    """Ask before wiping, showing which database and how many tables."""
    params = conn.get_dsn_parameters()
    target = f"{params.get('dbname')} on {params.get('host')}"
    print(f"About to delete ALL data from {len(tables)} tables in {target}.")
    return input("Type 'yes' to continue: ").strip().lower() == "yes"


def clear_database(conn, skip_confirm=False):
    """Empty every public table except the Prisma migrations table."""
    try:
        with conn.cursor() as cursor:
            cursor.execute(LIST_TABLES, (KEEP_TABLE,))
            tables = [row[0] for row in cursor.fetchall()]

            if not tables:
                print("No tables to clear.")
                return

            if not skip_confirm and not confirm(conn, tables):
                print("Cancelled; nothing was deleted.")
                return

            for table in tables:
                print(f"Clearing table: {table}")
            cursor.execute(TRUNCATE_ALL)

        conn.commit()
        print("All data has been deleted successfully.")
    except psycopg2.Error as e:
        conn.rollback()
        print(f"An error occurred while deleting data: {e}")


def main():
    conn = connect_to_db()
    if conn:
        try:
            clear_database(conn, skip_confirm="--yes" in sys.argv[1:])
        finally:
            conn.close()


if __name__ == "__main__":
    main()
