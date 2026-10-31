FROM python:3.13-slim-bookworm
WORKDIR /app
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    ADMIN_DATA_DIR=/app/data/admin \
    ADMIN_REQUIRE_POSTGRES=true \
    ADMIN_AUTO_MIGRATE=false \
    ADMIN_WORKERS=1 \
    ADMIN_WORKER_HEALTHCHECK_TIMEOUT=30
COPY services/admin/requirements.txt /app/services/admin/requirements.txt
RUN pip install --no-cache-dir -r services/admin/requirements.txt \
    && groupadd --system --gid 1001 app \
    && useradd --system --uid 1001 --gid app app \
    && mkdir -p /app/data/admin/uploads \
    && chown -R app:app /app/data
COPY services/admin /app/services/admin
COPY brand-logo-wordmark.webp /app/brand-logo-wordmark.webp
USER app
EXPOSE 8040
CMD ["sh", "-c", "python -m services.admin.initialize && exec python -m uvicorn services.admin.app:app --host 0.0.0.0 --port 8040 --workers ${ADMIN_WORKERS:-1} --timeout-worker-healthcheck ${ADMIN_WORKER_HEALTHCHECK_TIMEOUT:-30} --no-proxy-headers"]
