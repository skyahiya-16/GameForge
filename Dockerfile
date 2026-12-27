FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq-dev \
    gcc \
    && rm -rf /var/lib/apt/lists/*

COPY gameforge3d/requirements.txt .

RUN pip install --no-cache-dir -r requirements.txt

COPY gameforge3d/ .

RUN DJANGO_DEBUG=False DJANGO_SECRET_KEY=temporary-build-key-only python manage.py collectstatic --noinput

EXPOSE 8000

CMD ["sh", "-c", "python manage.py migrate --noinput && if [ -n \"$DJANGO_SUPERUSER_USERNAME\" ] && [ -n \"$DJANGO_SUPERUSER_PASSWORD\" ]; then python manage.py create_admin; fi && exec gunicorn gameforge3d.wsgi:application --bind 0.0.0.0:${PORT:-10000}"]