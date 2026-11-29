"""Arabic copies of the texts that rules.py and the server write in English.

rules.py stays the single source of the plant's state; this module only
translates its output (headline, advice, notifications) so the dashboard,
push alerts and the assistant can speak the user's language.
"""

import re

import rules

LANGS = ("en", "ar")

PLANT_AR = {"mint": "النعناع", "basil": "الريحان", "rosemary": "إكليل الجبل",
            "peace_lily": "زنبق السلام", "pot": "النعناع"}
BLURB_AR = {
    "mint": "يحب التربة الرطبة والضوء الساطع غير المباشر.",
    "basil": "يحب الدفء والشمس، ويكره البرد.",
    "rosemary": "يفضّل التربة الجافة والكثير من الشمس المباشرة.",
    "peace_lily": "نبتة ظل تحب التربة الرطبة والهواء الرطب.",
    "pot": "يستخدم قواعد شاشة الأصيص نفسها، فيظهر الوجه نفسه دائماً.",
}
LABELS_AR = {"soil": "رطوبة التربة", "temp": "الحرارة", "light": "الضوء", "humidity": "رطوبة الهواء"}
STATE_AR = {"healthy": "بصحة جيدة", "normal": "عادي", "unhealthy": "غير صحي", "sleeping": "يستريح"}
FACE_AR = {"SLEEPY": "نعسان", "THIRSTY": "عطشان", "OVERWATERED": "غارق بالماء", "HOT": "حرّان",
           "COLD": "بردان", "HAPPY": "سعيد"}

HEADLINES_AR = {
    "happy": "{name} في أحسن حال", "neutral": "{name} بخير", "sad": "{name} ليس سعيداً",
    "thirsty": "{name} يحتاج إلى الماء", "drowning": "{name} فيه ماء زائد", "hot": "{name} يشعر بحرّ شديد",
    "cold": "{name} يشعر بالبرد", "dark": "{name} يحتاج إلى ضوء أكثر", "dazzled": "{name} يحترق من الشمس",
    "sleeping": "{name} يستريح",
}

# (sensor, direction) -> {level: (title, advice)}, same keys as rules.ADVICE
ADVICE_AR = {
    ("soil", "low"): {
        "warn": ("اسقني قريباً", "التربة بدأت تجف. اسقِ {name} خلال اليوم القادم."),
        "bad": ("اسقني الآن", "رطوبة التربة منخفضة جداً. اسقِ ببطء حتى تتبلل التربة بالتساوي."),
    },
    ("soil", "high"): {
        "warn": ("أوقف السقي قليلاً", "التربة أرطب مما يحب {name}. تخطَّ السقية القادمة."),
        "bad": ("ماء كثير جداً", "التربة مشبعة بالماء وقد تتعفن الجذور. أوقف السقي ودع الأصيص يصرّف الماء."),
    },
    ("temp", "low"): {
        "warn": ("الجو بارد قليلاً", "أبعد الأصيص عن النوافذ الباردة وفتحات المكيّف."),
        "bad": ("بارد جداً", "البرد قد يضر الأوراق. انقل الأصيص إلى مكان أدفأ الآن."),
    },
    ("temp", "high"): {
        "warn": ("الجو يزداد حرارة", "أبعد الأصيص عن الحرارة المباشرة وافحص التربة أكثر."),
        "bad": ("حار جداً", "إجهاد حراري. انقل الأصيص إلى مكان أبرد وظليل وأبقِ التربة رطبة."),
    },
    ("light", "low"): {
        "warn": ("أحتاج ضوءاً أكثر", "قرّب الأصيص من النافذة."),
        "bad": ("مظلم جداً", "لا يستطيع {name} النمو في هذا الضوء. انقله إلى مكان مضيء أو استخدم مصباح نمو."),
    },
    ("light", "high"): {
        "warn": ("ضوء قوي جداً", "الضوء القوي يجفف التربة بسرعة. ظلّل النبتة وقت الظهيرة."),
        "bad": ("خطر حروق الشمس", "الضوء قوي بما يكفي لحرق الأوراق. أبعد الأصيص عن الشمس المباشرة."),
    },
    ("humidity", "low"): {"warn": ("هواء جاف", "رشّ الأوراق بالماء أو ضع الأصيص مع نباتات أخرى.")},
    ("humidity", "high"): {"warn": ("هواء رطب", "وفّر تهوية للنبتة لمنع العفن.")},
}

SUBLINES_AR = {
    "It is night, so the light sensor is ignored until morning.": "إنه الليل، لذلك لا يُحتسب الضوء حتى الصباح.",
    "Soil, light, temperature and air are all in the ideal range.": "التربة والضوء والحرارة والهواء كلها في المدى المثالي.",
    "Soil, light and temperature are all within the pot's healthy range.": "التربة والضوء والحرارة كلها ضمن المدى الصحي للأصيص.",
}

# Reverse index: English advice title -> (sensor, dir, level), used to translate stored notifications.
_TITLE_KEY = {title: (s, d, lv) for (s, d), levels in rules.ADVICE.items() for lv, (title, _) in levels.items()}


def plant_label(profile_id, lang, custom=None):
    """The name the plant is called by: the user's own name for it, otherwise the profile's."""
    if custom:
        return custom
    if lang == "ar":
        return PLANT_AR.get(profile_id, rules.PROFILES[profile_id]["name"])
    return rules.PROFILES[profile_id]["name"].split(" (")[0]


def localize_eval(ev, profile_id, lang, custom_name=None):
    """Headline, subline and advice of an evaluation in the user's language, with the plant's own name."""
    if not ev:
        return None
    name = plant_label(profile_id, lang, custom_name)
    recs = []
    for r in ev["recommendations"]:
        d = ev["levels"][r["sensor"]]["dir"]
        if lang == "ar":
            title, text = ADVICE_AR[(r["sensor"], d)][r["severity"]]
        else:
            title, text = rules.ADVICE[(r["sensor"], d)][r["severity"]]
        recs.append({**r, "title": title, "text": text.format(name=name)})
    if lang == "ar":
        headline = HEADLINES_AR[ev["mood"]].format(name=name)
        if recs:
            subline = recs[0]["text"]
        elif ev["subline"].startswith("It is dark"):
            subline = f"المكان مظلم، لذلك {name} نائم."
        else:
            subline = SUBLINES_AR.get(ev["subline"], ev["subline"])
    else:
        headline = rules.HEADLINES[ev["mood"]][0].format(name=name)
        subline = recs[0]["text"] if recs else ev["subline"]
        profile_name = plant_label(profile_id, "en")
        subline = subline.replace(profile_name, name) if custom_name else subline
    return {"headline": headline, "subline": subline, "recommendations": recs, "name": name}


_WATERED = re.compile(r"Soil moisture rose from (\d+)% to (\d+)%\.")
_NUMS = re.compile(r"\d+")

# Sensor fault texts (same keys as practical.FAULTS), in Arabic
FAULTS_AR = {
    "The soil sensor reads 0% all the time.": "حساس التربة يقرأ 0% طوال الوقت. تأكد أنه داخل التربة وأن أسلاكه الثلاثة متصلة.",
    "The soil sensor reads 100% all the time.": "حساس التربة يقرأ 100% طوال الوقت. افحص أسلاكه، أو هل هو موضوع في الماء.",
    "The temperature has not changed at all": "الحرارة لم تتغير إطلاقاً منذ أكثر من ساعة. ربما حساس DHT22 مفصول.",
    "The temperature reading is impossible.": "قراءة الحرارة غير ممكنة. افحص توصيل DHT22 (طرف البيانات D4).",
    "Air humidity has not changed at all": "رطوبة الهواء لم تتغير إطلاقاً منذ أكثر من ساعة. ربما حساس DHT22 مفصول.",
    "The light sensor reads 0 lux": "حساس الضوء يقرأ 0 لوكس في وسط النهار. افحص توصيل BH1750 (SDA D21 و SCL D22).",
}


def _fault_ar(msg):
    return "مشكلة في حساس", next((v for k, v in FAULTS_AR.items() if msg.startswith(k)), msg)


def _offline_ar(msg):
    n = _NUMS.findall(msg)
    return "الأصيص غير متصل", f"لم تصل أي قراءة منذ {n[0] if n else '30'} دقيقة. افحص كهرباء الأصيص وشبكة Wi-Fi."


def _forecast_ar(msg):
    n = _NUMS.findall(msg)
    soil, hours = (n + ["?", "?"])[:2]
    return "اسقني قريباً (توقّع)", f"التربة {soil}% وتجف؛ اسقِ خلال {hours} ساعات تقريباً."


OTHER_AR = {"Sensor problem": _fault_ar, "Pot offline": _offline_ar, "Water soon (forecast)": _forecast_ar}
_GROWING = re.compile(r"Now growing (.+)")


def localize_event(title, message, lang, name=None):
    """A stored notification (always saved in English) in the user's language."""
    if lang != "ar":
        return title, message
    if title in _TITLE_KEY:
        s, d, lv = _TITLE_KEY[title]
        t, text = ADVICE_AR[(s, d)][lv]
        return t, text.format(name=name or "النبتة")
    if title == "Watered" and (message or "").startswith("Watered by hand"):
        who = (message or "")[len("Watered by hand ("):-2]
        return "تم السقي يدوياً", f"سقاها {who} يدوياً."
    if title in OTHER_AR:
        return OTHER_AR[title](message or "")
    if title == "Watered":
        m = _WATERED.match(message or "")
        return "تم السقي", (f"ارتفعت رطوبة التربة من {m.group(1)}% إلى {m.group(2)}%." if m else "شكراً على السقي!")
    for s, label in rules.LABELS.items():
        if title == f"{label} back to ideal":
            return f"عادت {LABELS_AR[s]} إلى المثالي", f"{name or 'النبتة'} مرتاح من جديد."
    if title == "Care reminder":
        names = {"Fertilise": "التسميد", "Rotate the pot": "تدوير الأصيص", "Clean the leaves": "تنظيف الأوراق", "Repot": "تغيير الأصيص"}
        tasks = (message or "").removeprefix("Due now: ").rstrip(".").split(", ")
        return "تذكير بالعناية", "حان وقت: " + "، ".join(names.get(x, x) for x in tasks) + "."
    m = _GROWING.match(title or "")
    if m:
        pid = next((p for p, v in rules.PROFILES.items() if v["name"] == m.group(1)), None)
        if pid:
            return f"الآن نزرع {PLANT_AR[pid]}", BLURB_AR[pid]
    return title, message
