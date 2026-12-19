FROM node:24-bookworm-slim AS ui
WORKDIR /ui
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund
COPY web/index.html web/style.css ./
COPY web/public/ public/
COPY web/src/ src/
RUN npm run build

FROM python:3.12-slim-bookworm
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 PORT=8080
RUN apt-get update && apt-get install -y --no-install-recommends redis-server tini ca-certificates \
    && rm -rf /var/lib/apt/lists/* && useradd --uid 10001 --create-home portal
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY cloud_observer.py friend_links.py roster_source.py main.py preview.py worker.py container_start.py ./
COPY --from=ui /ui/dist/ web/dist/
USER 10001:10001
EXPOSE 8080
ENTRYPOINT ["/usr/bin/tini","--","python","container_start.py"]
