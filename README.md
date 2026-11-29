<p align="center">
  <img src="static/icons/icon-192.png" width="96" height="96" alt="Sprout logo">
</p>

<h1 align="center">Smart Plant Pot</h1>

<p align="center">
  An IoT plant pot that shows how your plant feels, with a live dashboard and phone app.<br>
  <b><a href="https://ma7rizi.pythonanywhere.com">Live site</a></b> ·
  <a href="https://github.com/users/ma7rizi/projects/1">Roadmap</a> ·
  <a href="DEPLOY.md">Hosting guide</a> ·
  <a href="CONTRIBUTING.md">How the team works</a>
</p>

An ESP32 reads soil moisture, temperature, humidity and light, and shows a face on a small OLED screen. Every reading goes to **Sprout**, a web dashboard with live status, history charts, advice and alerts. It installs on a phone like an app and sends push alerts even when the app is closed.

> Diploma project in Software Engineering (Group D28).

## Features

**The pot**
- **Six faces:** SLEEPY, THIRSTY, OVERWATERED, HOT, COLD and HAPPY, chosen by fixed rules. The pot and the website use the same rules, in the same order.
- **Two connections:** Wi-Fi (HTTP POST), with USB serial as a backup.

**The website**
- **Landing page** for visitors, with a live animated demo pot (clearly labelled simulated data), how it works, features and the team.
- **Live dashboard:** plant status, a 0–100 health score that fills and counts up, an exact copy of the pot's screen, four sensor cards with animated icons, healthy ranges and a sparkline of the last hour, a "Today" summary, advice with 👍/👎 and notifications. Updates every second.
- **"Why this face?"** Tap the face or the status to see which rule fired, the measured value against its threshold and the plant's healthy range.
- **Ask Sprout:** chat with the plant in Arabic or English (floating button on every page, and its own page). It answers in the first person from its real readings, by voice too. Works with Google Gemini or Claude, and falls back to built-in answers ("basic mode") when AI is off or unavailable.
- **Plant doctor:** photograph a leaf and get likely causes, what to check and what to do (needs AI).
- **History:** today, 7 days, 30 days, a custom range or the last 120/360/1,200 readings; tooltips with the exact value and time, watering markers, a health calendar (one square per day), CSV export and a printable weekly report.
- **My plant:** give the plant a name (used on the dashboard, in alerts and by Sprout), choose a pot style, make a shareable status picture, collect badges, get care reminders (fertilise, rotate, clean, repot), keep a diary with photos, see which plant suits the pot's spot, and invite family read-only.
- **Plant library:** every profile with its ranges, care tips and the faces it tends to show.
- **Everyday helpers:** a watering forecast from how fast the soil dries ("next watering in about 14 hours"), a warning when a sensor looks disconnected, an alert when the pot goes quiet for 30 minutes, an optional morning message, an "I watered it" button, a step-by-step page for setting up a new pot that shows the first reading arriving live, a printable QR label for the pot, and a database backup download for the admin.
- **Help center:** searchable guides, a support assistant that tries first, support tickets with status and replies ("My requests", or check by reference number and email) and a WhatsApp button.
- **Animations:** watering drops and a springy perk-up, smooth face changes, breathing and blinking, stars and fireflies at night, heat shimmer when hot, frost when cold, tap the plant to make it wiggle and talk, and confetti when it is happy again. Everything respects "Reduce motion".
- **Look:** light, dark and automatic themes; full Arabic and English with a right-to-left layout; seasonal themes for Oman National Day, Ramadan and Eid.
- **Plant profiles:** healthy ranges for different plants (mint, basil, rosemary, peace lily and more).
- **Simulator:** a virtual pot, so the whole system can be tried without the hardware, plus a one-minute presentation mode for demos.

**Accounts**
- Sign up and sign in with a **username** and password. Two roles: **user** and **admin**, plus read-only **family** accounts made from an invite link.
- **Settings:** name, password, language, theme, reduce motion, seasonal themes, which alerts to get, quiet hours, and delete the account.
- **Admin:** system status, AI usage and fallback rate, the support inbox, users (make admin, disable), feedback and survey results, test phone alerts, and presentation mode. Clearing all readings is admin-only.

**Phone app**
- **Install from the browser** (Add to Home Screen) with its own logo. Opens full-screen like an app.
- **App layout:** bottom tab bar on phones and icons in the top tabs on tablets. It stays clear of the iPhone notch and Dynamic Island.
- **Push alerts:** "Water me now", "Too hot", "Watered"… even when the app is closed, in the user's language, with quiet hours.
- **Offline screen** with the last known reading when there's no internet, and app shortcuts (Dashboard, Ask Sprout, History).

**Security**
- The pot must send a secret **API key** with every reading.
- Passwords are **hashed**, never stored as plain text.
- After 5 wrong passwords in 5 minutes, that address is blocked for a while.
- Push messages are **signed and encrypted**.
- Keys and passwords live on the server, **never in this repository**.
- New endpoints are rate-limited and refuse cross-site requests; uploads are checked and size-limited; user and AI text is never inserted into the page as HTML; the server sends a Content-Security-Policy and other security headers.
- The AI never decides the plant's state: `rules.py` does. The AI only explains, from data the server gives it.

## How it works

```
 ┌──────────────┐  Wi-Fi: POST /api/readings + API key  ┌───────────────┐       ┌────────────┐
 │  ESP32 pot   │ ────────────────────────────────────▶ │ Flask server  │ ────▶ │ SQLite     │
 │  4 sensors   │  USB: "DATA {json}" lines (backup)    │ app.py        │ ◀──── │ plant.db   │
 │  OLED face   │ ────────────────────────────────────▶ │ rules.py      │       └────────────┘
 └──────────────┘                                       └──┬─────────┬──┘
                                     GET /api/live (1 s)   │         │  push alert
                                     GET /api/history      ▼         ▼  (Apple / Google)
                                                  ┌──────────────┐  ┌──────────────┐
                                                  │ Website /    │  │ Phone, even  │
                                                  │ phone app    │  │ app closed   │
                                                  └──────────────┘  └──────────────┘
```

1. The pot reads its sensors, picks a face and sends a reading about every 6 seconds.
2. The server checks the key and the reading, works out the status and advice, and saves it.
3. The website asks for the latest data every second. When the plant needs something, the server also sends a push alert to every phone that turned alerts on.

## Tech stack

| Part | Technology |
|---|---|
| Hardware | ESP32, capacitive soil moisture sensor v2.0, DHT22, BH1750, SSD1306 OLED 128×64 |
| Firmware | Arduino (C++) |
| Server | Python 3, Flask, pywebpush (push alerts) |
| AI assistant | Google Gemini or Claude over HTTPS (standard library `urllib`), with built-in fallback answers |
| Database | SQLite |
| Website | HTML, CSS, JavaScript (no framework, no build step), English and Arabic |
| Tests | pytest, run by GitHub Actions on every push to `New-update` |
| Phone app | Progressive Web App: web app manifest, service worker, Web Push |
| Hosting | PythonAnywhere (free plan) |

## Project structure

```
smart-plant-pot/
├── app.py                 Flask server: REST API, accounts, push alerts
├── rules.py               Plant profiles, face rules and health score
├── ai.py                  Ask Sprout: Gemini/Claude provider layer and built-in answers
├── assistant.py           Chat, "Why this face?", plant doctor and daily summary endpoints
├── helpdesk.py            Help articles, support tickets, feedback and survey
├── garden.py              Plant name, badges, diary, family, care, library, report, CSV, presentation mode
├── accounts.py            Account settings and admin panel endpoints
├── insights.py            Read-only views: rule explainer, summaries, badges, spot ranking
├── lang.py                Arabic texts for the rules' output and alerts
├── practical.py           Watering forecast, sensor faults, offline and morning alerts, setup check, backup
├── webutil.py             Rate limits, same-origin check, request helpers
├── simulator.py           Virtual pot for testing without hardware
├── wsgi.py                Entry point for hosting (PythonAnywhere)
├── requirements.txt       Python packages
├── run.bat                Start with the simulator
├── run_real.bat           Start and wait for the real pot (Wi-Fi)
├── run_usb.bat            Start with the real pot over USB (and Wi-Fi)
├── static/                The website and phone app
│   ├── index.html         Landing page and every page of the app
│   ├── 404.html           Friendly "page not found"
│   ├── css/style.css      Themes, right-to-left layout and all styles
│   ├── js/                i18n.js (every string, English and Arabic), ui.js, app.js, assistant.js,
│   │                      support.js, garden.js, account.js, scene.js, charts.js, oled.js, boot.js
│   ├── sw.js              Service worker: offline screen and push alerts
│   ├── manifest.json      Makes the site installable as an app
│   ├── offline.html       Shown when there's no internet
│   └── icons/             App logo in every size
├── firmware/smart_pot/    ESP32 code
│   ├── smart_pot.ino
│   └── secrets.example.h  Copy to secrets.h: Wi-Fi, server address, API key
├── tools/
│   └── make_oled_js.py    Builds static/js/oled.js from the firmware's faces
├── tests/                 pytest tests (run: python -m pytest tests)
├── .github/workflows/     Runs the tests on GitHub
├── UPGRADE_NOTES.md       Checklist of the website upgrade
├── DEPLOY.md              Hosting guide
└── CONTRIBUTING.md        How the team works with issues, branches and PRs
```

## Getting started

### Run it on your computer (no hardware needed)

You need Python 3.10 or newer.

```bash
pip install -r requirements.txt
python app.py
```

Open http://localhost:5000 and sign in with username **`admin`** and password **`admin123`** (laptop only). Click **Simulator** (top right) to control the virtual pot. On Windows you can double-click `run.bat` instead.

Ask Sprout works without an AI key, with built-in answers. To try the real AI, set `GEMINI_API_KEY` (free key from Google AI Studio) before `python app.py`.

Run the tests with:

```bash
pip install pytest
python -m pytest tests
```

### Run it online in one click (GitHub Codespaces)

Open the repository's **Code** button, then **Codespaces**, then **Create codespace on New-update** (or use a link like `https://codespaces.new/<owner>/<repo>?ref=New-update`). GitHub installs everything and starts Sprout with the simulator; the site opens on port 5000. Sign in with **`admin`** / **`admin123`**.

### Use the real pot

| Connection | Command | Windows shortcut |
|---|---|---|
| Wi-Fi | `python app.py --real` | `run_real.bat` |
| USB (and Wi-Fi) | `python app.py --real --usb COM5` | `run_usb.bat` |

Change `COM5` to the port your computer gives the ESP32.

### Flash the firmware

1. Install the [Arduino IDE](https://www.arduino.cc/en/software) and the ESP32 board package.
2. Install the libraries: **Adafruit SSD1306**, **Adafruit GFX**, **BH1750** and **DHT sensor library**.
3. In `firmware/smart_pot/`, copy `secrets.example.h` to `secrets.h` and fill in your Wi-Fi name and password, the server address and the `API_KEY`. `secrets.h` is ignored by Git.
4. Open `smart_pot.ino`, choose your ESP32 board and port, and upload.

If the pot's screen shows **BAD KEY**, the `API_KEY` doesn't match the server's.

**Wiring**

| Part | ESP32 pin |
|---|---|
| Soil sensor AOUT | D32 (VCC to 3V3, GND to GND) |
| DHT22 data | D4 |
| BH1750 and OLED (I²C) | SDA D21, SCL D22 |

### Host it online

[DEPLOY.md](DEPLOY.md) walks through putting the website on PythonAnywhere's free plan, step by step.

### Install it on a phone

1. Open **https://ma7rizi.pythonanywhere.com**. It must be the `https` address.
2. **iPhone (Safari):** Share, then **Add to Home Screen**. **Android (Chrome):** ⋮, then **Install app**.
3. Open **Sprout** from the home screen, sign in, and tap **Turn on alerts** on the Dashboard.
4. Admins can try every alert from **Admin**, then **Test phone alerts**.

On iPhone, push alerts work in the app added to the Home Screen, on iOS 16.4 or newer.

### Preview other devices

Add these to the address in any browser, together with the browser's device mode (F12, then Ctrl+Shift+M):

| Add to the address | Shows |
|---|---|
| `?app=1` | The installed-app layout (bottom tab bar on phones) |
| `?app=1&notch=1` | The same, plus a pretend iPhone notch |
| `?lang=ar` or `?lang=en` | The page in Arabic (right to left) or English |

## Accounts and roles

| Role | Can |
|---|---|
| **Family (read-only)** | See the dashboard and history, get alerts, chat with Sprout, write in the diary. Cannot change the plant or its settings. Made by signing up with an invite link from **My plant, Family** |
| **User** | Everything a family account can, plus change the plant profile and name, mark care as done, invite family |
| **Admin** | Everything a user can, plus the **Admin** tab and clearing all readings |

Everyone who signs up is a **user**. The admin signs in with username **`admin`**: the password is `admin123` on a laptop, and online it's the `ADMIN_PASSWORD` set on the server.

## Settings

Set as environment variables. When hosted they go in the PythonAnywhere WSGI file (see [DEPLOY.md](DEPLOY.md)), never in the code.

| Variable | What it does | If not set |
|---|---|---|
| `API_KEY` | Secret the pot must send with every reading | No check (fine on a laptop) |
| `SECRET_KEY` | Signs the login cookie | A key is made and saved in the database |
| `ADMIN_PASSWORD` | Password of the `admin` account | `admin123` on a laptop, no admin when hosted |
| `REAL_POT` | `1` = wait for the real pot, no simulator (set by `wsgi.py`) | Simulator on |
| `PORT` | Port when running `python app.py` | `5000` |
| `VAPID_PRIVATE_KEY` | Key that signs push alerts | A key is made and saved in the database |
| `PUSH_CONTACT` | Contact address sent to push services | The live site's address |
| `AI_PROVIDER` | `gemini`, `claude` or `off` | `gemini` if `GEMINI_API_KEY` is set, else `off` |
| `GEMINI_API_KEY` | Google Gemini key (free tier available) | AI off: built-in answers |
| `ANTHROPIC_API_KEY` | Claude key, used when `AI_PROVIDER=claude` | – |
| `AI_MODEL` | Model name override | `gemini-3.5-flash-lite` (Gemini) or `claude-haiku-5-5` (Claude) |
| `AI_DAILY_LIMIT` | AI questions per user per day | `30` |
| `AI_TIMEOUT` | Seconds to wait for the AI (at most 15) | `12` |
| `SUPPORT_WHATSAPP` | WhatsApp number for the support button, international format without `+` or spaces, e.g. `9689XXXXXXX` | No WhatsApp button |
| `DIARY_LIMIT_MB` | Diary photo storage per user | `25` |

## Face rules

The pot checks the rules in this order and shows the first one that matches.

| # | Face | Rule | Status |
|---|---|---|---|
| 1 | SLEEPY | Light under 10 lux | Resting |
| 2 | THIRSTY | Soil moisture under 25% | Normal |
| 3 | OVERWATERED | Soil moisture over 85% | Unhealthy |
| 4 | HOT | Temperature over 30 °C | Unhealthy |
| 5 | COLD | Temperature under 15 °C | Normal |
| 6 | HAPPY | None of the above | Healthy |

## API

| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| `POST` | `/api/readings` | the pot (API key) | Send a reading |
| `POST` | `/api/signup` | anyone | Create an account (name, username, password) |
| `POST` | `/api/login` | anyone | Sign in (username, password) |
| `POST` | `/api/logout` | signed in | Sign out |
| `GET` | `/api/me` | signed in | The signed-in user, or 401 |
| `GET` | `/api/live?after=<id>` | signed in | Latest reading, status, new notifications and trend data |
| `GET` | `/api/history?limit=<n>` | signed in | The newest `n` readings (10–2,000) |
| `GET` | `/api/profiles` | signed in | Available plant profiles |
| `POST` | `/api/profile` | signed in | Choose a plant profile |
| `GET` | `/api/push/key` | signed in | Public key a phone needs to subscribe to push |
| `POST` | `/api/push/subscribe` | signed in | Save this phone's push subscription |
| `POST` | `/api/push/unsubscribe` | signed in | Remove this phone's push subscription |
| `POST` | `/api/push/test` | **admin** | Send a test push to your own phones |
| `POST` | `/api/reset` | **admin** | Clear readings and notifications |
| `POST` | `/api/support` | anyone | Send a support message |

New in the website upgrade (all existing endpoints keep their requests and responses):

| Method | Endpoint | Who | Purpose |
|---|---|---|---|
| `GET` | `/api/session` | anyone | The signed-in user, or `user: null` (never 401) |
| `GET` | `/api/live?lang=ar` | signed in | Adds `local` (headline, advice in the user's language), `display_name`, `plant_name`, `spark_hour` and translated notifications |
| `GET` | `/api/history?range=today\|7d\|30d\|custom&from=&to=` | signed in | Readings by date range of the pot's clock, with `waterings` |
| `GET` | `/api/explain` | signed in | "Why this face?": the rule that fired, every check and the healthy ranges |
| `GET` `POST` | `/api/ai/chat` | signed in | Chat history; ask a question (`message`, up to 500 characters) |
| `POST` | `/api/ai/clear` | signed in | Clear your chat |
| `GET` | `/api/ai/status` | signed in | AI on/off, daily limit and questions used |
| `GET` | `/api/ai/summary` | signed in | Today's paragraph (AI, cached for an hour, or built-in) |
| `POST` | `/api/ai/doctor` | signed in | Plant doctor: a photo (base64 JPEG/PNG/WebP, ≤ 700 KB) and an optional note |
| `POST` | `/api/ai/help` | signed in | Support assistant (first-line support) |
| `GET` | `/api/help?lang=` | anyone | Help center articles |
| `GET` | `/api/support/config` | anyone | WhatsApp number from `SUPPORT_WHATSAPP` (empty when not set) |
| `GET` | `/api/tickets/mine` | signed in | Your support requests with replies |
| `POST` | `/api/tickets/lookup` | anyone | Check a request by reference number and email |
| `POST` | `/api/tickets/<ref>/reply` | signed in | Reply to your request |
| `POST` | `/api/feedback` | signed in | 👍/👎 on advice, AI answers or help articles |
| `GET` `POST` | `/api/survey/due`, `/api/survey` | signed in | Weekly 3-question survey |
| `GET` `POST` | `/api/plant` | signed in (change: owner) | The plant's own name |
| `GET` | `/api/achievements` | signed in | Badges and when they were earned |
| `GET` `POST` | `/api/diary`, `/api/diary/<id>/photo`, `/api/diary/<id>/delete` | signed in | Diary notes and photos |
| `GET` `POST` | `/api/family`, `/api/family/invite`, `/api/family/remove` | owner | Read-only family accounts |
| `GET` `POST` | `/api/care`, `/api/care/done` | signed in | Care reminders |
| `GET` | `/api/library`, `/api/spot`, `/api/calendar`, `/api/report` | signed in | Plant library, spot ranking, health calendar, weekly report data |
| `GET` | `/api/export.csv?from=&to=` | signed in | Readings as CSV for a date range |
| `GET` | `/api/forecast` | signed in | Watering forecast and suspected sensor faults |
| `POST` | `/api/water/manual` | signed in | Log a watering by hand |
| `GET` | `/api/setup/status` | signed in | New-pot setup: has a reading arrived, and the server address for `secrets.h` |
| `GET` | `/api/admin/backup` | **admin** | Download a copy of the database |
| `POST` | `/api/account`, `/api/account/password`, `/api/account/delete` | signed in | Settings, password, delete account |
| `GET` `POST` | `/api/admin/status`, `/api/admin/ai-usage`, `/api/admin/users`, `/api/admin/users/<id>` | **admin** | System status, AI usage, users |
| `GET` `POST` | `/api/admin/tickets`, `/api/admin/tickets/<ref>` | **admin** | Support inbox: reply and set status |
| `GET` | `/api/admin/feedback` | **admin** | Feedback and survey results |
| `GET` `POST` | `/api/admin/presentation` | **admin** | Presentation mode (simulator only) |

Example reading sent by the pot:

```json
POST /api/readings
X-Api-Key: <your key>

{"device_id": "pot-01", "soil_moisture": 56.1, "temperature": 24.4, "humidity": 54.4, "light": 11675}
```

## Database

SQLite (`plant.db`), created automatically on first run. It keeps the newest 20,000 readings. Older databases are upgraded automatically.

| Table | Stores |
|---|---|
| `readings` | Every sensor reading with its status and health score |
| `events` | Notifications, such as "Water me now" or "Watered" |
| `settings` | The chosen plant profile, and keys the server makes for itself (login cookie, push signing) |
| `support_messages` | Messages sent from the Support page |
| `users` | Accounts: name, username, hashed password, role (user or admin) |
| `push_subscriptions` | Phones that get push alerts: user, push address and encryption keys |
| `chat_messages` | Ask Sprout conversations: user, role, text, time, basic/AI mode |
| `ai_log` | One row per AI request (kind, provider, whether the fallback answered), for the daily limit and admin stats |
| `ticket_replies` | Replies on support requests (from the team or the user) |
| `feedback` | 👍/👎 on advice, AI answers and help articles |
| `surveys` | Answers to the 3-question survey |
| `achievements` | Badges and when they were earned |
| `diary_entries` | Diary notes, and photo file names (photos are in `uploads/diary/`, not in the database) |
| `invites` | Family invite links and who used them |
| `care_done` | When each care task was last done |

The `users` table gained `lang`, `theme`, `reduce_motion`, `disabled`, `access`, `prefs`, `seasonal` and `pot_style`, and `support_messages` gained `user_id`, `updated_at` and `chat`. The `readings` and `events` tables are unchanged.

## Team

| Role | Area |
|---|---|
| Group leader | Planning, report, About and Support pages |
| Hardware engineer | ESP32, sensors and firmware |
| Plant analyst | Face rules and project plan |
| Database designer | Database design and cloud sync |
| Web developer | Server, Dashboard, History, accounts and phone app |
| Tester | Testing and user questionnaire |
