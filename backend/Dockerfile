# FastAPI backend. Build from the repository root:  docker build -f backend/Dockerfile .
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app
RUN useradd --create-home --uid 10001 app

COPY backend/requirements.txt backend/requirements.txt
RUN pip install -r backend/requirements.txt

COPY alembic.ini ./
COPY alembic ./alembic
COPY backend ./backend
# The authentic EPO corpus snapshot and the labelled synthetic fixtures (no database, index or models).
COPY data/corpus ./data/corpus
COPY data/fixtures ./data/fixtures
RUN mkdir -p data/models data/qdrant data/email_spool && chown -R app:app /app/data

USER app
EXPOSE 8000

HEALTHCHECK --interval=15s --timeout=5s --start-period=60s --retries=5 \
  CMD python -c "import urllib.request; import os; urllib.request.urlopen('http://127.0.0.1:%s/health' % os.environ.get('PORT', '8000'), timeout=3)"

# --proxy-headers honours X-Forwarded-* only from FORWARDED_ALLOW_IPS (uvicorn default 127.0.0.1);
# set it to your proxy's address rather than '*', or rate limits can be evaded by spoofed headers.
CMD ["sh", "-c", "exec uvicorn backend.app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers"]
