# Soundy

Запускайте команды из корня проекта.

| Команда | Результат |
| --- | --- |
| `npm run build` | Приложение для Windows: `build/Soundy.exe` |
| `npm run build:android` | APK для Android ARM64: `build/Soundy-arm64.apk` |
| `npm run build:web` | Веб-часть для Tauri: `build/web/` |
| `npm run tauri -- dev` | Режим разработки |

Перед первой сборкой установите зависимости через `npm ci`. Для Android нужны JDK, Android SDK и NDK. Скрипт учитывает переменные `JAVA_HOME`, `ANDROID_HOME` и `NDK_HOME`.

Каждая успешная сборка заменяет свой готовый файл в `build`. Перед обновлением Windows закройте запущенный `build/Soundy.exe`. Кеши Cargo и Gradle остаются в их рабочих папках и ускоряют повторную сборку.

## Воспроизведение из Deezer, TIDAL и Qobuz

Soundy ищет треки по каталогам сервисов и запрашивает аудио по исходному ID. Если сервис не возвращает поток, Soundy сообщает об ошибке.

| Сервис | Настройка |
| --- | --- |
| Deezer | Доступные фрагменты воспроизводятся с CDN Deezer. |
| TIDAL | Задайте на сервере `TIDAL_CLIENT_ID` и `TIDAL_CLIENT_SECRET`. Soundy ищет треки в каталоге TIDAL без входа пользователя. Для воспроизведения Soundy ищет совпадающий трек в доступных источниках. |
| Qobuz | Задайте выданные Qobuz `QOBUZ_APP_ID` и `QOBUZ_APP_SECRET` на сервере. Добавьте свой токен Qobuz в настройках Soundy. Доступность полного трека зависит от подписки и каталога. |

Настройки сервера читает `.deploy/catalog-parser/server.js`. Укажите их в окружении или в файле, заданном переменной `SOUNDY_SECRETS`. После обновления сервер должен обслуживать `/api/catalog/playback`.
