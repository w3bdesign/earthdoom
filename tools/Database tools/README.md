# Database Tools

Utilities for managing the EarthDoom PostgreSQL database.

## Tools

### clear_database.py
Deletes all data from every table in the `public` schema. The tables themselves stay, and so does `_prisma_migrations`, so Prisma's migration history survives.

#### Features
- Asks for confirmation first, showing the database and table count (skip with `--yes`)
- Cascading deletion support
- Error handling and rollback
- Environment variable configuration

#### Requirements
- Python 3.x
- psycopg2
- python-dotenv

#### Usage
1. Copy `.env.example` to `.env` and set your database URL:
```bash
copy .env.example .env   # Windows
cp .env.example .env     # macOS/Linux
```
```
DATABASE_URL=postgresql://username:password@host:port/dbname
```

2. Run the utility:
```bash
python clear_database.py        # asks before deleting
python clear_database.py --yes  # no prompt
```

#### How it works
- Connects to the database using environment variables
- Lists the tables in the public schema (except `_prisma_migrations`)
- Empties them all with one cascading `TRUNCATE`, built inside PostgreSQL so no SQL is assembled in Python
- Handles errors with automatic rollback
