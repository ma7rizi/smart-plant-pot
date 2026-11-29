# Website upgrade: checklist and notes

The upgrade touches the **website only**. The pot, its six faces, `rules.py`, the firmware, `POST /api/readings`,
the USB `DATA {json}` format and the simulator's readings are unchanged (`tests/test_rules.py` checks `rules.py`
against results recorded from `main`). Existing endpoints keep their request and response shapes; new data is
added as new fields, new endpoints and new tables.

## How it is built

- **Server:** the new features live in their own files (`ai.py`, `assistant.py`, `helpdesk.py`, `garden.py`,
  `accounts.py`, `insights.py`, `lang.py`, `webutil.py`). Each registers a Flask blueprint from `app.py`.
  No new Python packages: AI calls use `urllib`.
- **Website:** still plain HTML, CSS and JavaScript with no build step. Every string is in one dictionary,
  `static/js/i18n.js` (English and Arabic). `tests/i18n_check.js` checks that both languages have every key.
- **AI:** the server builds the context (reading, face, the rule that fired, 24-hour summary, recent alerts,
  chat history) and the model only explains. Gemini by default, Claude with `AI_PROVIDER=claude`, built-in
  answers when AI is off, fails or times out.

## Checklist

Status: ✅ done · 🟡 done, needs a check on a real phone, the real pot or with a real AI key (see below)

### Phase A: Ask Sprout
- [x] 1 🟡 Chat with the plant: floating button and its own page, first person, Arabic or English, server-built context, `chat_messages` table, clear chat, daily limit, 500-character limit, built-in fallback with a "basic mode" tag, suggestion chips. Tested with a fake provider and with AI off; not yet with a real key.
- [x] 2 ✅ "Why this face?" card: rule that fired, value vs threshold, healthy range, all five checks in `rules.py` order.
- [x] 3 🟡 Plant doctor: browser resizes to 1024 px / ~500 KB, server checks the image type and size, photo not kept unless saved to the diary, "this is a guess" note, hidden when AI is off. Needs a real key to try.
- [x] 4 ✅ Daily summary: AI version written in the background at most once an hour per language; built-in version meanwhile.
- [x] 5 🟡 Voice: mic (speech recognition) and read-aloud (speech synthesis) in Arabic and English; hidden where the browser has no support. Voice quality depends on the phone.

### Phase B: Customer service
- [x] 6 ✅ WhatsApp button: number only from `SUPPORT_WHATSAPP`, passed by `/api/support/config`, hidden when empty, message includes the username.
- [x] 7 ✅ Help center: searchable guides (BAD KEY, offline, 2.4 GHz, iPhone alerts, installing, faces and more), deep links like `#help/offline`.
- [x] 8 ✅ Tickets: Open / In progress / Answered / Closed, admin replies on the website, "My requests", push alert to the user on a reply, lookup by reference + email. The old `new` status is shown as `open`.
- [x] 9 ✅ Feedback: 👍/👎 on advice, AI answers and help guides; 3-question survey at most once a week; results in Admin, Feedback.
- [x] 10 ✅ AI first-line support: the assistant answers from the guides and the pot's status; "Still need help" fills the ticket form with the conversation (the team sees it in the inbox).

### Phase C: Animations
- [x] 11 ✅ Watering: drops, then a springy perk-up.
- [x] 12 ✅ Smooth face changes (fade with a blink), breathing, blinking. `oled.js` is untouched.
- [x] 13 ✅ Stars and fireflies at night, heat shimmer when HOT, frost when COLD.
- [x] 14 ✅ Tap the plant: it wiggles and says a short line for its mood.
- [x] 15 ✅ Health ring fills and numbers count up from 0.
- [x] 16 ✅ Confetti and a toast when the plant is HAPPY again after being unhappy.
- [x] 17 ✅ Page transitions, button micro-interactions, skeleton loading.
- [x] 18 🟡 `prefers-reduced-motion` plus a "Reduce motion" setting (the scene drops to 2 frames a second, no particles); the canvas pauses when the tab is hidden. 60 fps on a mid-range phone still needs checking on a real phone.

### Phase D: Look and design
- [x] 19 ✅ Light, dark and automatic themes, remembered in the browser and on the account.
- [x] 20 ✅ Full Arabic and English with right-to-left layout; one dictionary; language saved per user on the server, so push alerts and AI answers use it. Arabic font: IBM Plex Sans Arabic (Google Fonts) with system fallbacks. Charts stay left-to-right.
- [x] 21 ✅ Seasonal themes (National Day by date, Ramadan and Eid by the Umm al-Qura calendar), can be turned off; 4 pot styles.
- [x] 22 ✅ Sensor cards with animated icons and a sparkline of the last hour.
- [x] 23 ✅ Landing page for visitors with a labelled demo pot, how it works, features and team roles.

### Phase E: Features that bring users back
- [x] 24 ✅ Plant name on the dashboard, in alerts and in the AI's answers.
- [x] 25 ✅ 12 badges computed from stored data (first watering, 7 happy days, heat wave, rescuer, night owl…), badges page and a toast when one is earned.
- [x] 26 ✅ Diary timeline with notes and photos (resized in the browser), per-user storage limit (`DIARY_LIMIT_MB`, default 25 MB).
- [x] 27 ✅ Family sharing: invite link makes a read-only account that sees the dashboard and gets alerts.
- [x] 28 ✅ Shareable status card drawn on a canvas (Web Share on phones, download elsewhere).
- [x] 29 ✅ "Which plant suits this spot?" from the last 7 days of light, temperature and humidity.
- [x] 30 ✅ Care reminders per profile with "Done" buttons, shown on the dashboard, plus one push a day when something is due.
- [x] 31 ✅ Health calendar on the History page.
- [x] 32 ✅ Weekly report page, printable / save as PDF.
- [x] 33 ✅ CSV export for a date range.
- [x] 34 ✅ Plant library page per profile.
- [x] 35 ✅ History by date range (today, 7 days, 30 days, custom) next to the reading counts; tooltips with exact value, date and time; watering markers.

### Phase F: Accounts, admin and quality
- [x] 36 ✅ Settings: name, password, language, theme, reduce motion, delete account (password + confirmation).
- [x] 37 ✅ Alert choices per kind and quiet hours (in the user's time zone).
- [x] 38 ✅ Admin: users (make admin, disable), support inbox, feedback, system status (last reading, online, database size, readings), AI usage per day and fallback rate.
- [x] 39 ✅ Presentation mode (admin, simulator only): a 60-second story through the simulator's normal reading path, with captions.
- [x] 40 ✅ First-time tour after sign-up (plant, alerts, Ask Sprout, simulator, My plant); can be shown again from Settings.
- [x] 41 ✅ Friendly 404 page (server and in-app) and clearer empty states.
- [x] 42 ✅ App shortcuts in `manifest.json`, last known reading on the offline screen, service worker cache `sprout-v4`.
- [x] 43 ✅ Rate limits on the new endpoints, upload checks (type by content, size), no `innerHTML` with user or AI text, Content-Security-Policy, `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, same-origin check (CSRF) on the new POST endpoints.
- [x] 44 ✅ Keyboard navigation, visible focus, labels, skip link, AA contrast in both themes. Lighthouse 12 (mobile and desktop): Accessibility 100 and Best Practices 100 on Landing and Dashboard; Performance 99 on desktop, 83–86 on throttled mobile. Lighthouse 12 no longer has a PWA category; the manifest has name, icons (including maskable), start URL, display mode and shortcuts.
- [x] 45 ✅ 46 pytest tests (rules unchanged, existing API shapes, chat with and without AI, fallback, daily limit, tickets, feedback, badges, CSV, family permissions, uploads, settings, security headers, CSRF, translations) and `.github/workflows/tests.yml` for pushes to `New-update`.

## Extra: everyday helpers (added after the 45 items)

- ✅ Watering forecast on the dashboard, from how fast the soil dried since the last watering, plus a "water soon" alert about 3 hours ahead (once per drying cycle).
- ✅ Sensor fault warnings: soil stuck at 0 % or 100 %, temperature or humidity frozen for an hour, impossible temperatures, 0 lux at midday.
- ✅ "Pot offline" alert after 30 minutes without a reading (once per outage).
- ✅ Morning message at a time each user chooses (Settings, Notifications).
- ✅ "I watered it" button for waterings the sensor misses.
- ✅ New-pot setup page with a live "waiting for the first reading" check.
- ✅ Printable QR label for the pot (optionally with a family invite).
- ✅ Database backup download in Admin, System.

The background checks run after API requests (at most once a minute) and from the 5-minute timer that also sends care reminders, so they work even where background threads are not kept running.

## Things that need something we don't have yet

| What | Why | What happens meanwhile |
|---|---|---|
| Real AI answers, plant doctor | A Gemini (or Claude) key on the server | Built-in answers ("basic mode"); the plant doctor card is hidden |
| WhatsApp button | `SUPPORT_WHATSAPP` set in the WSGI file | The button is hidden |
| GitHub Actions run | The branch must be pushed to GitHub | The tests run locally with `python -m pytest tests` |

## Check by hand

- On a real iPhone and Android phone: install the app, push alerts in Arabic and English, quiet hours, the bottom tab bar and the notch, voice input and read-aloud, the share card, taking a photo for the plant doctor and the diary, smoothness of the animations.
- With the real pot: the dashboard, "Why this face?" and the pot's own screen agree; a real watering shows the drops and the "Watered" alert.
- With a Gemini key on PythonAnywhere: an answer arrives within a few seconds, Arabic questions get Arabic answers, and Admin, System shows the AI as on.
