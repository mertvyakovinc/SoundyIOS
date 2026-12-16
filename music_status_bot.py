#!/usr/bin/env python3
"""
Telegram Bot: Мониторинг статуса музыкальных сервисов и инфраструктуры Soundy
Проверяет доступность серверов Soundy (soundy.space), стриминговых прокси,
а также внешних платформ (Яндекс Музыка, Spotify, Apple Music, VK Music, SoundCloud, YouTube Music, Deezer, LRCLIB).

Требования:
    pip install requests

Запуск:
    python music_status_bot.py --token "ВАШ_ТОКЕН_БОТА"
    или
    python music_status_bot.py --cli   (для локального мониторинга без Telegram)
"""

import sys
import os
import time
import json
import logging
import argparse
import threading
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor, as_completed
import requests

logging.basicConfig(
    format="%(asctime)s [%(levelname)s] %(message)s",
    level=logging.INFO
)
logger = logging.getLogger("SoundyStatusBot")

# Группы сервисов для мониторинга
SERVICE_GROUPS = [
    {
        "group_name": "🌐 Инфраструктура Soundy",
        "services": [
            {
                "id": "soundy_core",
                "name": "Soundy Core Backend (Health)",
                "url": "https://soundy.space/api/health",
                "method": "GET",
                "timeout": 6,
                "valid_statuses": [200],
            },
            {
                "id": "soundy_search",
                "name": "Soundy Search Engine",
                "url": "https://soundy.space/api/search?q=test",
                "method": "GET",
                "timeout": 7,
                "valid_statuses": [200],
            },
            {
                "id": "soundy_trending",
                "name": "Soundy Trending & Feed",
                "url": "https://soundy.space/api/trending",
                "method": "GET",
                "timeout": 7,
                "valid_statuses": [200],
            },
            {
                "id": "soundy_stream_sc",
                "name": "Soundy Stream Proxy (SoundCloud)",
                "url": "https://soundy.space/api/stream/sc?id=1",
                "method": "GET",
                "timeout": 7,
                "valid_statuses": [200, 302],
            },
            {
                "id": "soundy_stream_yt",
                "name": "Soundy Stream Gateway (YouTube)",
                "url": "https://soundy.space/api/stream/yt",
                "method": "GET",
                "timeout": 7,
                "valid_statuses": [200, 400],  # 400 без query означает живой сервис
            },
        ]
    },
    {
        "group_name": "🎧 Внешние музыкальные платформы",
        "services": [
            {
                "id": "yandex_web",
                "name": "Яндекс Музыка (Веб)",
                "url": "https://music.yandex.ru/",
                "method": "GET",
                "timeout": 6,
                "valid_statuses": [200, 301, 302],
            },
            {
                "id": "yandex_api",
                "name": "Яндекс Музыка (API)",
                "url": "https://api.music.yandex.net/tracks/1",
                "method": "GET",
                "timeout": 6,
                "valid_statuses": [200, 400, 401, 404],
            },
            {
                "id": "spotify_web",
                "name": "Spotify",
                "url": "https://open.spotify.com/",
                "method": "GET",
                "timeout": 7,
                "valid_statuses": [200, 301, 302, 307, 308],
            },
            {
                "id": "spotify_api",
                "name": "Spotify API Gate",
                "url": "https://accounts.spotify.com/api/token",
                "method": "POST",
                "timeout": 6,
                "valid_statuses": [400, 401, 200],
            },
            {
                "id": "apple_music",
                "name": "Apple Music",
                "url": "https://music.apple.com/",
                "method": "GET",
                "timeout": 7,
                "valid_statuses": [200, 301, 302],
            },
            {
                "id": "vk_music",
                "name": "VK Музыка",
                "url": "https://vk.com/audio",
                "method": "GET",
                "timeout": 6,
                "valid_statuses": [200, 301, 302],
            },
            {
                "id": "soundcloud",
                "name": "SoundCloud",
                "url": "https://soundcloud.com/",
                "method": "GET",
                "timeout": 7,
                "valid_statuses": [200, 301, 302],
            },
            {
                "id": "youtube_music",
                "name": "YouTube Music",
                "url": "https://music.youtube.com/",
                "method": "GET",
                "timeout": 8,
                "valid_statuses": [200, 301, 302, 303],
            },
            {
                "id": "deezer_api",
                "name": "Deezer API",
                "url": "https://api.deezer.com/track/3135556",
                "method": "GET",
                "timeout": 8,
                "valid_statuses": [200],
            },
            {
                "id": "lrclib",
                "name": "LRCLIB (Синхронные тексты)",
                "url": "https://lrclib.net/api/get?track_name=test&artist_name=test",
                "method": "GET",
                "timeout": 7,
                "valid_statuses": [200, 404],
            },
        ]
    }
]

ALL_SERVICES = [svc for grp in SERVICE_GROUPS for svc in grp["services"]]

DEFAULT_HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/128.0.0.0 Safari/537.36",
    "Accept": "text/html,application/json,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    "Accept-Language": "ru-RU,ru;q=0.9,en-US;q=0.8,en;q=0.7",
    "Cookie": "CONSENT=PENDING+999",
}

SUBSCRIBERS_FILE = "subscribers.json"


class ServiceChecker:
    """Многопоточная проверка состояния сервисов."""

    @staticmethod
    def check_single(service: dict) -> dict:
        url = service["url"]
        method = service.get("method", "GET")
        timeout = service.get("timeout", 6)
        valid_statuses = service.get("valid_statuses", [200])

        start_time = time.time()
        try:
            if method == "POST":
                resp = requests.post(
                    url,
                    headers=DEFAULT_HEADERS,
                    timeout=timeout,
                    allow_redirects=True,
                    data={"grant_type": "client_credentials"}
                )
            else:
                resp = requests.get(
                    url,
                    headers=DEFAULT_HEADERS,
                    timeout=timeout,
                    allow_redirects=True
                )

            elapsed_ms = int((time.time() - start_time) * 1000)
            status_code = resp.status_code
            is_ok = status_code in valid_statuses
            speed_status = "slow" if elapsed_ms > 4000 else "normal"

            return {
                "id": service["id"],
                "name": service["name"],
                "url": url,
                "is_ok": is_ok,
                "speed": speed_status,
                "status_code": status_code,
                "latency_ms": elapsed_ms,
                "error": None,
            }
        except requests.exceptions.Timeout:
            elapsed_ms = int((time.time() - start_time) * 1000)
            return {
                "id": service["id"],
                "name": service["name"],
                "url": url,
                "is_ok": False,
                "speed": "timeout",
                "status_code": 0,
                "latency_ms": elapsed_ms,
                "error": f"Таймаут ({timeout}с)",
            }
        except Exception as exc:
            elapsed_ms = int((time.time() - start_time) * 1000)
            err_msg = str(exc)
            if "Max retries exceeded" in err_msg or "Failed to establish a new connection" in err_msg:
                err_msg = "Нет соединения"
            return {
                "id": service["id"],
                "name": service["name"],
                "url": url,
                "is_ok": False,
                "speed": "down",
                "status_code": 0,
                "latency_ms": elapsed_ms,
                "error": err_msg[:50],
            }

    @classmethod
    def check_all(cls) -> list:
        results = []
        with ThreadPoolExecutor(max_workers=min(len(ALL_SERVICES), 14)) as executor:
            future_to_service = {executor.submit(cls.check_single, s): s for s in ALL_SERVICES}
            for future in as_completed(future_to_service):
                results.append(future.result())

        order_map = {s["id"]: i for i, s in enumerate(ALL_SERVICES)}
        results.sort(key=lambda r: order_map.get(r["id"], 999))
        return results


class TelegramBot:
    """Управление Telegram ботом через Long Polling."""

    def __init__(self, token: str, check_interval: int = 120):
        self.token = token
        self.api_url = f"https://api.telegram.org/bot{self.token}"
        self.check_interval = check_interval
        self.last_update_id = 0
        self.subscribers = self.load_subscribers()
        self.service_states = {}
        self.is_running = True

    def load_subscribers(self) -> set:
        if os.path.exists(SUBSCRIBERS_FILE):
            try:
                with open(SUBSCRIBERS_FILE, "r", encoding="utf-8") as f:
                    data = json.load(f)
                    return set(data.get("subscribers", []))
            except Exception as e:
                logger.error(f"Ошибка загрузки подписчиков: {e}")
        return set()

    def save_subscribers(self):
        try:
            with open(SUBSCRIBERS_FILE, "w", encoding="utf-8") as f:
                json.dump({"subscribers": list(self.subscribers)}, f, ensure_ascii=False, indent=2)
        except Exception as e:
            logger.error(f"Ошибка сохранения подписчиков: {e}")

    def api_request(self, method: str, params: dict = None, json_data: dict = None):
        url = f"{self.api_url}/{method}"
        try:
            resp = requests.post(url, params=params, json=json_data, timeout=30)
            if resp.status_code == 200:
                data = resp.json()
                if data.get("ok"):
                    return data.get("result")
            logger.warning(f"Telegram API ({method}) error {resp.status_code}: {resp.text}")
        except Exception as e:
            logger.error(f"Сетевая ошибка к Telegram ({method}): {e}")
        return None

    def send_message(self, chat_id: int, text: str, reply_markup: dict = None):
        payload = {
            "chat_id": chat_id,
            "text": text,
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        }
        if reply_markup:
            payload["reply_markup"] = reply_markup
        return self.api_request("sendMessage", json_data=payload)

    def edit_message(self, chat_id: int, message_id: int, text: str, reply_markup: dict = None):
        payload = {
            "chat_id": chat_id,
            "message_id": message_id,
            "text": text,
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        }
        if reply_markup:
            payload["reply_markup"] = reply_markup
        return self.api_request("editMessageText", json_data=payload)

    def answer_callback(self, callback_id: str, text: str = None):
        payload = {"callback_query_id": callback_id}
        if text:
            payload["text"] = text
        return self.api_request("answerCallbackQuery", json_data=payload)

    @staticmethod
    def format_status_report(results: list) -> str:
        res_by_id = {r["id"]: r for r in results}
        now_str = datetime.now().strftime("%d.%m.%Y %H:%M:%S")

        lines = [
            "🎧 <b>Мониторинг Soundy & Музыкальных сервисов</b>",
            f"🕒 <i>Обновлено: {now_str}</i>\n"
        ]

        all_ok = True
        down_count = 0

        for grp in SERVICE_GROUPS:
            lines.append(f"<b>{grp['group_name']}</b>")
            for svc in grp["services"]:
                r = res_by_id.get(svc["id"])
                if not r:
                    continue

                latency = f"{r['latency_ms']} мс"
                if r["is_ok"]:
                    if r["speed"] == "slow":
                        icon = "🟡"
                        desc = f"Замедление ({latency})"
                    else:
                        icon = "🟢"
                        desc = f"Онлайн ({latency})"
                else:
                    all_ok = False
                    down_count += 1
                    icon = "🔴"
                    err = r.get("error") or f"HTTP {r['status_code']}"
                    desc = f"<b>Сбой ({err})</b>"

                lines.append(f"{icon} {r['name']}: {desc}")
            lines.append("")

        if all_ok:
            lines.append("✅ <b>Все сервисы и серверы Soundy в строю!</b>")
        else:
            lines.append(f"⚠️ <b>Внимание: сбои в работе {down_count} сервисов!</b>")

        return "\n".join(lines)

    @staticmethod
    def get_keyboard(is_subscribed: bool) -> dict:
        sub_text = "🔕 Отписаться от алертов" if is_subscribed else "🔔 Включить алерты"
        sub_callback = "sub_off" if is_subscribed else "sub_on"

        return {
            "inline_keyboard": [
                [
                    {"text": "🔄 Проверить статус сейчас", "callback_data": "refresh_status"}
                ],
                [
                    {"text": sub_text, "callback_data": sub_callback}
                ]
            ]
        }

    def handle_command(self, chat_id: int, command: str):
        cmd = command.strip().split()[0].lower()
        is_sub = chat_id in self.subscribers

        if cmd in ("/start", "/help"):
            text = (
                "👋 <b>Привет! Я бот мониторинга экосистемы Soundy.</b>\n\n"
                "Я постоянно отслеживаю здоровье серверов Soundy (бэкенд soundy.space, парсеры каталогов, "
                "стриминг-прокси), а также доступность внешних музыкальных сервисов.\n\n"
                "📌 <b>Команды:</b>\n"
                "• /status — полный отчёт о доступности всех серверов\n"
                "• /subscribe — получать моментальные алерты, если что-то отвалится\n"
                "• /unsubscribe — выключить алерты\n\n"
                "Нажмите кнопку ниже для моментальной проверки 👇"
            )
            self.send_message(chat_id, text, self.get_keyboard(is_sub))

        elif cmd in ("/status", "/check"):
            wait_msg = self.send_message(chat_id, "⏳ <i>Опрашиваю серверы Soundy и музыкальные сервисы...</i>")
            results = ServiceChecker.check_all()
            report = self.format_status_report(results)
            kb = self.get_keyboard(is_sub)

            if wait_msg and "message_id" in wait_msg:
                self.edit_message(chat_id, wait_msg["message_id"], report, kb)
            else:
                self.send_message(chat_id, report, kb)

        elif cmd == "/subscribe":
            self.subscribers.add(chat_id)
            self.save_subscribers()
            self.send_message(
                chat_id,
                "🔔 <b>Подписка оформлена!</b>\nЕсли серверы Soundy или музыкальные сервисы упадут или поднимутся, я сразу пришлю алерт.",
                self.get_keyboard(True)
            )

        elif cmd == "/unsubscribe":
            self.subscribers.discard(chat_id)
            self.save_subscribers()
            self.send_message(
                chat_id,
                "🔕 <b>Вы отписались от уведомлений.</b>",
                self.get_keyboard(False)
            )

    def handle_callback_query(self, query: dict):
        callback_id = query.get("id")
        data = query.get("data")
        message = query.get("message")
        if not message:
            return

        chat_id = message["chat"]["id"]
        message_id = message["message_id"]

        if data == "refresh_status":
            self.answer_callback(callback_id, "Опрашиваю серверы...")
            self.edit_message(chat_id, message_id, "⏳ <i>Обновление данных...</i>")
            results = ServiceChecker.check_all()
            report = self.format_status_report(results)
            is_sub = chat_id in self.subscribers
            self.edit_message(chat_id, message_id, report, self.get_keyboard(is_sub))

        elif data == "sub_on":
            self.subscribers.add(chat_id)
            self.save_subscribers()
            self.answer_callback(callback_id, "Подписка включена!")
            self.send_message(
                chat_id,
                "🔔 <b>Подписка активна!</b>",
                self.get_keyboard(True)
            )

        elif data == "sub_off":
            self.subscribers.discard(chat_id)
            self.save_subscribers()
            self.answer_callback(callback_id, "Подписка выключена.")
            self.send_message(
                chat_id,
                "🔕 <b>Подписка отключена.</b>",
                self.get_keyboard(False)
            )

    def background_monitor_loop(self):
        logger.info(f"Фоновый мониторинг запущен (интервал: {self.check_interval}с).")
        init_results = ServiceChecker.check_all()
        for r in init_results:
            self.service_states[r["id"]] = r["is_ok"]

        while self.is_running:
            time.sleep(self.check_interval)
            try:
                results = ServiceChecker.check_all()
                alerts = []

                for r in results:
                    sid = r["id"]
                    curr_ok = r["is_ok"]
                    prev_ok = self.service_states.get(sid, True)

                    if prev_ok and not curr_ok:
                        err = r.get("error") or f"HTTP {r['status_code']}"
                        alerts.append(f"🚨 <b>Сбой:</b> {r['name']} отвалился!\nПричина: {err}")
                    elif not prev_ok and curr_ok:
                        alerts.append(f"🎉 <b>Восстановление:</b> {r['name']} снова доступен! (пинг {r['latency_ms']} мс)")

                    self.service_states[sid] = curr_ok

                if alerts and self.subscribers:
                    full_alert = "\n\n".join(alerts)
                    logger.info(f"Отправка {len(alerts)} алертов подписчикам ({len(self.subscribers)})...")
                    for chat_id in list(self.subscribers):
                        try:
                            self.send_message(chat_id, full_alert, self.get_keyboard(True))
                        except Exception as e:
                            logger.error(f"Не удалось отправить пользователю {chat_id}: {e}")

            except Exception as e:
                logger.error(f"Ошибка в фоновом цикле: {e}")

    def start_polling(self):
        monitor_thread = threading.Thread(target=self.background_monitor_loop, daemon=True)
        monitor_thread.start()

        logger.info("Бот слушает события Telegram...")
        while self.is_running:
            try:
                payload = {
                    "offset": self.last_update_id + 1,
                    "timeout": 25,
                    "allowed_updates": ["message", "callback_query"]
                }
                updates = self.api_request("getUpdates", json_data=payload)

                if updates:
                    for update in updates:
                        self.last_update_id = update["update_id"]
                        if "message" in update:
                            msg = update["message"]
                            chat_id = msg.get("chat", {}).get("id")
                            text = msg.get("text", "")
                            if chat_id and text:
                                self.handle_command(chat_id, text)
                        elif "callback_query" in update:
                            self.handle_callback_query(update["callback_query"])
            except KeyboardInterrupt:
                logger.info("Остановка бота...")
                self.is_running = False
                break
            except Exception as e:
                logger.error(f"Polling error: {e}")
                time.sleep(3)


def run_cli_monitor(interval: int = 60):
    """Режим работы в консоли / демоне без Telegram токена."""
    print("=" * 65)
    print("🎵 Soundy Infrastructure & Music Services Status Monitor")
    print(f"Период опроса: каждые {interval} сек. (Ctrl+C для выхода)")
    print("=" * 65)

    states = {}
    while True:
        results = ServiceChecker.check_all()
        print(f"\n[{datetime.now().strftime('%H:%M:%S')}] Срез статусов:")
        for r in results:
            icon = "🟢" if r["is_ok"] else "🔴"
            latency = f"{r['latency_ms']}ms"
            status_desc = f"OK ({latency})" if r["is_ok"] else f"FAIL ({r.get('error') or r['status_code']})"
            print(f"  {icon} {r['name']:<38} {status_desc}")

            prev = states.get(r["id"])
            if prev is not None and prev != r["is_ok"]:
                alert_type = "ВОССТАНОВЛЕНИЕ" if r["is_ok"] else "СБОЙ"
                print(f"  >>> ВНИМАНИЕ: [{alert_type}] {r['name']}")
            states[r["id"]] = r["is_ok"]

        time.sleep(interval)


def main():
    parser = argparse.ArgumentParser(description="Soundy Music Services Status Bot")
    parser.add_argument("--token", type=str, help="Telegram Bot Token от @BotFather")
    parser.add_argument("--interval", type=int, default=120, help="Интервал проверки в секундах")
    parser.add_argument("--cli", action="store_true", help="Запустить в режиме локального демона без Telegram")
    args = parser.parse_args()

    token = args.token or os.environ.get("TELEGRAM_BOT_TOKEN")

    if args.cli or not token:
        if not token:
            print("\n[!] Токен Telegram бота не задан. Запускаю локальный фоновый демон мониторинга.")
            print("    Для подключения к Telegram передайте токен: python music_status_bot.py --token \"ТОКЕН\"\n")
        run_cli_monitor(interval=args.interval)
        return

    bot = TelegramBot(token=token, check_interval=args.interval)
    bot.start_polling()


if __name__ == "__main__":
    main()
