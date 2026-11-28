# Hosting the website online (PythonAnywhere, free plan)

This puts the dashboard at **https://ma7rizi.pythonanywhere.com**, so it opens from anywhere, installs on phones and sends push alerts. The pot can send readings over any internet connection.

**Steps 1–6 are done once.** After that you only need [Updating the website](#updating-the-website) and [Keeping it running](#keeping-it-running).

## Free plan: what to know

| Limit | What it means for us |
|---|---|
| 1 web app | Enough: this project is one app. |
| 1 web worker | Requests are answered one at a time. Fine for the pot and a few viewers. |
| 100 CPU-seconds a day | Counts **consoles and scheduled tasks only**, not the website. Don't leave commands running in a console. |
| 512 MB storage | The database keeps at most 20,000 readings (a few MB). |
| Expires after 3 months | Log in and click **Run until 3 months from today** on the **Web** tab before it expires. |

## 1. Get the code

On **pythonanywhere.com** (not your own PC's terminal), open **Consoles → Bash** and run:

```bash
git clone https://github.com/ma7rizi/smart-plant-pot.git
cd smart-plant-pot
pip3.10 install --user -r requirements.txt
```

Close the console when it's done, so it doesn't use CPU time.

## 2. Create the web app

1. Open the **Web** tab and click **Add a new web app**.
2. Click **Next**, choose **Manual configuration** (not "Flask"), then **Python 3.10**.
3. In the **Code** section set:
   - **Source code:** `/home/ma7rizi/smart-plant-pot`
   - **Working directory:** `/home/ma7rizi/smart-plant-pot`

## 3. Point it at our app

In the **Code** section, click the **WSGI configuration file** link. Delete everything in it and paste:

```python
import os
import sys

path = "/home/ma7rizi/smart-plant-pot"
if path not in sys.path:
    sys.path.insert(0, path)

os.environ["API_KEY"] = "PASTE_YOUR_SECRET_KEY_HERE"   # the pot must send this key
os.environ["SECRET_KEY"] = "PASTE_A_SECOND_KEY_HERE"   # signs the login cookie
os.environ["ADMIN_PASSWORD"] = "CHOOSE_ADMIN_PASSWORD"  # password for the "admin" account
# Optional (see "Ask Sprout and support" below):
# os.environ["GEMINI_API_KEY"] = "PASTE_GEMINI_KEY"      # AI assistant; without it Sprout uses built-in answers
# os.environ["SUPPORT_WHATSAPP"] = "9689XXXXXXX"         # WhatsApp support number, no + or spaces

from wsgi import application  # noqa: F401
```

Replace `PASTE_YOUR_SECRET_KEY_HERE` and `PASTE_A_SECOND_KEY_HERE` with two **different** long random keys, and `CHOOSE_ADMIN_PASSWORD` with the admin password. Then sign in on the website with username **`admin`** and that password. To make a key, run this in the PythonAnywhere Bash console and copy the result (run it twice for two keys):

```bash
python3 -c "import secrets; print(secrets.token_urlsafe(24))"
```

This file is on PythonAnywhere only, not on GitHub, so the key stays secret. Never put the key in the repository. Click **Save**.

## 4. Serve the static files directly (faster on the free plan)

In the **Static files** section add two entries:

| URL | Directory |
|---|---|
| `/js/` | `/home/ma7rizi/smart-plant-pot/static/js` |
| `/css/` | `/home/ma7rizi/smart-plant-pot/static/css` |

This lets PythonAnywhere send these files itself, so our single worker only handles the API.

## 5. Start it

1. Leave **Force HTTPS** switched **off**, so the pot can send readings over plain `http://`. People still open the site with `https://`, which installing the phone app and push alerts need.
2. Click the green **Reload** button at the top of the **Web** tab.
3. Open https://ma7rizi.pythonanywhere.com. You should see the sign-in screen. Sign in with username **`admin`** and your `ADMIN_PASSWORD`.

## 6. Point the pot at the online server

In `firmware/smart_pot/secrets.h` set:

```cpp
const char* SERVER_URL = "http://ma7rizi.pythonanywhere.com/api/readings";
const char* API_KEY    = "the same key as in the WSGI file";
```

Upload the firmware. If the pot's screen shows **BAD KEY**, the key in `secrets.h` doesn't match the one in the WSGI file. The pot now works on any Wi-Fi network with internet access, and the dashboard shows **Pot online · Wi-Fi**.

## Ask Sprout and support (optional settings)

### The AI assistant

Ask Sprout works without any key: it then answers with built-in replies made from the readings ("basic mode"). For real AI answers:

1. Open **https://aistudio.google.com**, sign in with a Google account, and click **Get API key**, then **Create API key**. The free tier is enough for a few users.
2. In the WSGI file add `os.environ["GEMINI_API_KEY"] = "the key"` and click **Reload**.
3. Sign in as admin: **Admin, System** shows "AI assistant: gemini · gemini-3.5-flash-lite".

To use Claude instead: get a key at **https://console.anthropic.com** (**API keys**), then set `AI_PROVIDER = "claude"` and `ANTHROPIC_API_KEY`. The default Claude model is `claude-haiku-5-5`.

**Can the free plan reach the AI?** Free accounts can only call sites on PythonAnywhere's allowlist (https://www.pythonanywhere.com/whitelist/). Checked on 28 November 2026:

| AI | Address the server calls | On the allowlist? |
|---|---|---|
| Gemini | `generativelanguage.googleapis.com` | Covered by the `.googleapis.com` entry |
| Claude | `api.anthropic.com` | Yes, listed by name |

If a call is ever refused (Admin, System, AI usage shows every answer as a fallback), ask PythonAnywhere to add the address: open https://help.pythonanywhere.com/pages/RequestingAllowlistAdditions/ and use the support form there with the API's documentation link and the domain. The assistant keeps working with built-in answers meanwhile.

The server waits at most 12 seconds for the AI (`AI_TIMEOUT`, never more than 15), because the free plan has one web worker. The daily summary is written in the background, so the dashboard never waits for it.

### WhatsApp support button

Set `SUPPORT_WHATSAPP` in the WSGI file to the support number in international format without `+` or spaces (for an Omani number: `968` followed by the 8 digits). The number is only kept here, never in the repository. Without it the button is hidden.

### Diary photos

Photos are saved in `~/smart-plant-pot/uploads/diary/` (the free plan has 512 MB in total). Each user can store 25 MB by default; change it with `DIARY_LIMIT_MB`. **Admin, System** shows how much space the database and the photos use.

## Testing the New-update branch

To try the upgrade on the live site before it is merged into `main`:

```bash
cd ~/smart-plant-pot
git fetch origin
git checkout New-update
git pull
```

Then click **Reload** on the **Web** tab. No new packages are needed. The database upgrades itself on the first start (new tables and columns are added; existing readings stay). Phones fetch the new files on their next visit (the app's cache version changed); if one still shows the old look, close the app completely and open it again.

To go back to `main`:

```bash
cd ~/smart-plant-pot
git checkout main
git pull
```

Then click **Reload**. The new tables stay in the database but the old version ignores them.

## Updating the website

After changes are merged into `main` on GitHub:

```bash
cd ~/smart-plant-pot
git pull
pip3.10 install --user -r requirements.txt
```

The `pip` line is only needed when `requirements.txt` changed (for example when push alerts added `pywebpush`). Then click **Reload** on the **Web** tab.

### Push alerts

Phones that turn on alerts get them even when the app is closed (Web Push). Nothing to set up: the server creates its signing keys the first time and keeps them in the database. The free plan allows the push services (Apple, Google, Mozilla, Microsoft). On iPhone, push works in the app added to the Home Screen (iOS 16.4 or newer).

## Keeping it running

Free web apps switch off after **3 months**. PythonAnywhere emails a reminder about a week before. On the **Web** tab, click **Run until 3 months from today**. You can click it any time, and it moves the date 3 months ahead.

## Settings in the WSGI file

| Setting | Needed | What it does |
|---|---|---|
| `API_KEY` | Yes | The pot must send this key with every reading |
| `SECRET_KEY` | Yes | Signs the login cookie. Changing it signs everyone out |
| `ADMIN_PASSWORD` | Yes | Password for the `admin` account. Change it here and click **Reload** |
| `VAPID_PRIVATE_KEY` | No | Push signing key. Made automatically if missing |
| `PUSH_CONTACT` | No | Contact address for push services. Defaults to the site's address |
| `AI_PROVIDER` | No | `gemini`, `claude` or `off`. Defaults to `gemini` when `GEMINI_API_KEY` is set, otherwise `off` |
| `GEMINI_API_KEY` | No | Gemini key from Google AI Studio. Without any AI key, Ask Sprout uses built-in answers |
| `ANTHROPIC_API_KEY` | No | Claude key from the Anthropic Console, used when `AI_PROVIDER` is `claude` |
| `AI_MODEL` | No | Model override. Defaults: `gemini-3.5-flash-lite` (Gemini), `claude-haiku-5-5` (Claude) |
| `AI_DAILY_LIMIT` | No | AI questions per user per day. Default `30` |
| `AI_TIMEOUT` | No | Seconds to wait for the AI. Default `12`, at most `15` |
| `SUPPORT_WHATSAPP` | No | WhatsApp support number, international format without `+` or spaces, e.g. `9689XXXXXXX`. Empty = no button |
| `DIARY_LIMIT_MB` | No | Diary photo space per user in MB. Default `25` |

Keep a private copy of your keys and password (for example in a password manager). They're only in this file and in the pot's `secrets.h`.

## If something goes wrong

On the **Web** tab, open the **Error log** link in the **Log files** section. The last lines show what failed.

| Problem | Fix |
|---|---|
| "Something went wrong" page | Check the error log. Usually a typo in the WSGI file or the path. |
| `ModuleNotFoundError: flask` | Run the `pip3.10 install --user -r requirements.txt` step again. |
| Pot shows BAD KEY | `API_KEY` in `secrets.h` must exactly match the one in the WSGI file. Click **Reload** after changing the WSGI file. |
| Pot stays offline | Check that `SERVER_URL` uses `http://` (not https) and the exact username, and that Force HTTPS is off. |
| `pip` shows "dependency conflicts" with `pyopenssl` or `weasyprint` | Only a warning: those are PythonAnywhere's own packages and the app doesn't use them. The install still worked. |
| Admin test alert says "isn't subscribed" | On the phone, tap **Alerts on** twice (off, then on) so it subscribes to push again. |
| Phone shows an old version | Close the app completely (swipe it away) and open it again. |
| Ask Sprout always shows "basic mode" | No AI key is set, or calls fail: check the key in the WSGI file and **Admin, System, AI usage**. See "Ask Sprout and support". |
| No WhatsApp button | `SUPPORT_WHATSAPP` is not set in the WSGI file (or not 8–15 digits). |
