# ChernihivRP · Кабинет сотрудника

Код Telegram-бота, Mini App и веб-портала находится в папке [portal](portal) в ветке `main`.

| Компонент | Файлы |
|---|---|
| API, авторизация и команды Telegram | [main.py](portal/main.py) |
| Меню бота, уведомления и проверки Roblox | [worker.py](portal/worker.py) |
| Запуск на бесплатном Render | [preview.py](portal/preview.py) |
| Интерфейс и стили | [main.tsx](portal/web/src/main.tsx) · [style.css](portal/web/style.css) |
| Миграции Supabase | [sql](portal/sql) |
| Проверки GitHub Actions | [portal-ci.yml](.github/workflows/portal-ci.yml) |
| Документация | [Настройка портала](portal/README.md) |

## Render

Для этого репозитория выберите ветку `main` и корневую папку `portal`. Указания на `feature/employee-portal` в исходной инструкции относятся к прежнему репозиторию.

Команда сборки

```sh
pip install -r requirements.txt && cd web && npm ci && npm run build
```

Команда запуска

```sh
uvicorn preview:app --host 0.0.0.0 --port $PORT
```

Храните секреты в Environment сервиса. [Шаблон](portal/.env.example) содержит только имена переменных. Для работающего проекта не применяйте миграции повторно и не запускайте второй экземпляр бота с тем же токеном. Файл `portal/render.yaml` описывает отдельный платный вариант.

Перенесено из [ChernihivRP](https://github.com/sabaturavlad10-sudo/ChernihivRP/tree/e48f6455f1e59105bf3af1e8e6e00a3f91ead476/portal) без истории коммитов и без сайта правил.
