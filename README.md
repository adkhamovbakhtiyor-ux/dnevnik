# Дневник

Личный сайт-приложение: разделы Сегодня, Финансы, Цели, Спорт, Трекер, Статистика, Настройки.
Хранилище данных — Obsidian: сайт пишет markdown прямо в файлы хранилища в Dropbox, Remotely Save синхронизирует их в Obsidian.

- `SAIT/` — сам сайт (PWA), выкладывается в Cloudflare Workers (`wrangler.jsonc`, воркер `dnevnik`):
  - `index.html` — разметка, `style.css` — оформление, `sw.js` — офлайн-кэш;
  - `js/core.js` — пути хранилища, Dropbox, разбор markdown, очередь отправки;
  - `js/today.js` (задачи, заметка дня, расписание), `js/money.js`, `js/sport.js`, `js/tracker.js` (привычки по дням, настроение), `js/stats.js` (итоги), `js/planner.js` (цели, проекты, день подробно), `js/book.js` (прошлые дни), `js/clock.js`;
  - `js/settings.js` — настройки (привычки, распорядок, бюджеты и категории, цели спорта), пишутся в те же заметки Obsidian;
  - `js/main.js` — навигация, быстрая запись, запуск.
- `KAK-VYLOZHIT-SAIT.md` — как выложить и подключить Dropbox.
