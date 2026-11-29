// Texts of the Explore pages (lab, quiz, challenge, compare, accessories, story, plants for Oman,
// glossary, defense Q&A, My pots, big screen) in English and Arabic. Numbered lists are written
// as arrays and turned into keys such as quiz.3.q or gl.7.d.
(function () {
  const EN = {
    'nav.explore': 'Explore',
    'title.explore': 'Explore', 'title.lab': 'What if? lab', 'title.quiz': 'Plant quiz', 'title.story': 'How we built Sprout',
    'title.oman': 'Plants for Oman', 'title.glossary': 'Glossary', 'title.defense': 'Project defense', 'title.pots': 'My pots', 'title.tv': 'Big screen',
    'ex.title': 'Explore', 'ex.sub': 'Play, learn and use extra tools. Everything here uses the same rules as the pot.',
    'ex.play': 'Play', 'ex.learn': 'Learn', 'ex.tools': 'Tools',
    'exc.lab': 'What if? lab', 'exc.labT': 'Move the sliders and see which face the pot would show.',
    'exc.quiz': 'Plant quiz', 'exc.quizT': '10 questions about plants and the pot. Get all 10 for a badge.',
    'exc.challenge': 'Weekly challenge', 'exc.challengeT': 'A new goal every Monday, on your dashboard.',
    'exc.compare': 'This week vs last', 'exc.compareT': 'Real averages from the pot, side by side. On the History page.',
    'exc.story': 'How we built Sprout', 'exc.storyT': 'The project step by step, with the wiring table.',
    'exc.oman': 'Plants for Oman', 'exc.omanT': 'Plants that cope with heat, and summer care tips.',
    'exc.glossary': 'Glossary', 'exc.glossaryT': 'ESP32, lux, API and other words, explained simply.',
    'exc.defense': 'Project defense', 'exc.defenseT': 'Questions a judge may ask, with short answers.',
    'exc.library': 'Plant library', 'exc.libraryT': 'Care ranges for each plant profile.',
    'exc.pots': 'My pots', 'exc.potsT': 'Every pot that has sent readings to this site.',
    'exc.tv': 'Big screen', 'exc.tvT': 'A full-screen view for a TV or an exhibition stand.',
    'exc.report': 'Plant report', 'exc.reportT': 'A 7-day or 30-day report to print or save as PDF.',
    'exc.setup': 'Connect the pot', 'exc.setupT': 'Step-by-step setup and a live connection check.',

    'lab.title': 'What if? lab', 'lab.sub': 'Pick any numbers and see what the pot and the website would say. Nothing here is saved as a reading.',
    'lab.useNow': 'Use the current reading', 'lab.random': 'Random', 'lab.note': 'The lab runs the same rules as the real pot (rules.py). It is a simulation for learning only.',

    'quiz.title': 'Plant quiz', 'quiz.sub': 'Ten questions about plants, the sensors and how Sprout works.',
    'quiz.progress': 'Question {i} of {n} · score {s}', 'quiz.next': 'Next question', 'quiz.finish': 'See my result',
    'quiz.result': 'You got {s} out of {n}', 'quiz.perfect': 'Perfect! You earned the Quiz master badge.', 'quiz.good': 'Great work, you know your plant well.',
    'quiz.tryAgainT': 'Read the glossary and try again.', 'quiz.best': 'Your best score: {b} / 10', 'quiz.again': 'Play again',

    'ch.title': 'Weekly challenge', 'ch.ends': 'Ends {d}', 'ch.progress': '{p} of {g}', 'ch.done': 'Done! Challenges completed: {w}',
    'ch.no_thirst': 'Keep the plant from getting thirsty for {n} days in a row', 'ch.diary': 'Write {n} diary entries this week',
    'ch.ask': 'Ask Sprout {n} questions this week', 'ch.care': 'Do {n} care tasks this week',

    'cmp.title': 'This week vs last week', 'cmp.range': '{a} to {b}', 'cmp.empty': 'Not enough real readings yet to compare weeks.',
    'cmp.last': 'last week {v}', 'cmp.noLast': 'no data last week',
    'cmp.score': 'Average health', 'cmp.healthy': 'Time healthy', 'cmp.soil_min': 'Driest soil', 'cmp.temp': 'Average temperature', 'cmp.waterings': 'Waterings',

    'acc.title': "Minty's accessories", 'acc.sub': 'Earn badges to unlock things for Minty to wear.',
    'acc.locked': 'Needs {n} badges', 'acc.ready': 'Tap to wear', 'acc.wearing': 'Wearing now',
    'acc.none': 'Nothing', 'acc.cap': 'Cap', 'acc.glasses': 'Sunglasses', 'acc.flower': 'Flower', 'acc.massar': 'Omani massar', 'acc.grad': 'Graduation cap',

    'badge.quiz_master': 'Quiz master', 'badge.quiz_masterT': 'Got 10 out of 10 in the plant quiz.',
    'badge.challenger': 'Challenger', 'badge.challengerT': 'Completed a weekly challenge.',

    'story.eyebrow': 'Our project', 'story.title': 'How we built Sprout', 'story.lead': 'From an idea to a pot that talks to a website, in nine steps.',
    'story.wiring': 'Wiring table (ESP32)', 'wire.part': 'Part', 'wire.pin': 'ESP32 pin',
    'wire.soil': 'Soil moisture sensor (AOUT)', 'wire.dht': 'DHT22 temperature and humidity', 'wire.bh': 'BH1750 light sensor', 'wire.oled': 'OLED screen 128×64',

    'oman.title': 'Plants for Oman', 'oman.sub': 'Plants that cope with heat and dry air, and how to care for them in summer.', 'oman.tipsTitle': 'Summer care tips',

    'gl.title': 'Glossary', 'gl.sub': 'The words used in this project, explained simply.', 'gl.search': 'Search the glossary',

    'def.title': 'Project defense', 'def.sub': 'Questions a judge or teacher may ask, with short answers.', 'def.openAll': 'Open or close all',

    'pots.title': 'My pots', 'pots.sub': 'Every pot that has sent real readings to this site.', 'pots.main': 'Main pot',
    'pots.seen': 'last seen {a} ago', 'pots.count': '{n} readings · last {ts}',

    'tv.full': 'Full screen', 'tv.exit': 'Exit',
    'share.btn': 'Share the website', 'share.cardT': 'Send the link to friends or your teacher.',
    'share.text': 'Meet Smart Plant Pot: a pot that tells you how the plant feels.', 'share.copied': 'Link copied', 'share.copy': 'Copy this link:',
  };
  const AR = {
    'nav.explore': 'استكشف',
    'title.explore': 'استكشف', 'title.lab': 'مختبر ماذا لو؟', 'title.quiz': 'اختبار النبتة', 'title.story': 'كيف بنينا Sprout',
    'title.oman': 'نباتات لعُمان', 'title.glossary': 'قاموس المصطلحات', 'title.defense': 'الدفاع عن المشروع', 'title.pots': 'أصائصي', 'title.tv': 'الشاشة الكبيرة',
    'ex.title': 'استكشف', 'ex.sub': 'العب وتعلّم واستخدم أدوات إضافية. كل شيء هنا يعمل بنفس قواعد الأصيص.',
    'ex.play': 'العب', 'ex.learn': 'تعلّم', 'ex.tools': 'أدوات',
    'exc.lab': 'مختبر ماذا لو؟', 'exc.labT': 'حرّك المؤشرات وشاهد أي وجه سيعرضه الأصيص.',
    'exc.quiz': 'اختبار النبتة', 'exc.quizT': '10 أسئلة عن النباتات والأصيص. أجب عن الكل صحيحًا لتحصل على وسام.',
    'exc.challenge': 'تحدي الأسبوع', 'exc.challengeT': 'هدف جديد كل يوم اثنين، في لوحة التحكم.',
    'exc.compare': 'هذا الأسبوع مقابل الماضي', 'exc.compareT': 'متوسطات حقيقية من الأصيص جنبًا إلى جنب. في صفحة السجل.',
    'exc.story': 'كيف بنينا Sprout', 'exc.storyT': 'المشروع خطوة بخطوة، مع جدول التوصيل.',
    'exc.oman': 'نباتات لعُمان', 'exc.omanT': 'نباتات تتحمل الحر، ونصائح للعناية في الصيف.',
    'exc.glossary': 'قاموس المصطلحات', 'exc.glossaryT': 'ESP32 واللوكس وAPI وكلمات أخرى بشرح بسيط.',
    'exc.defense': 'الدفاع عن المشروع', 'exc.defenseT': 'أسئلة قد تطرحها لجنة التحكيم، مع إجابات قصيرة.',
    'exc.library': 'مكتبة النباتات', 'exc.libraryT': 'نطاقات العناية لكل نوع نبتة.',
    'exc.pots': 'أصائصي', 'exc.potsT': 'كل أصيص أرسل قراءات إلى هذا الموقع.',
    'exc.tv': 'الشاشة الكبيرة', 'exc.tvT': 'عرض بملء الشاشة للتلفاز أو منصة المعرض.',
    'exc.report': 'تقرير النبتة', 'exc.reportT': 'تقرير 7 أيام أو 30 يومًا للطباعة أو الحفظ PDF.',
    'exc.setup': 'ربط الأصيص', 'exc.setupT': 'إعداد خطوة بخطوة وفحص مباشر للاتصال.',

    'lab.title': 'مختبر ماذا لو؟', 'lab.sub': 'اختر أي أرقام وشاهد ماذا سيقول الأصيص والموقع. لا يُحفظ شيء هنا كقراءة.',
    'lab.useNow': 'استخدم القراءة الحالية', 'lab.random': 'عشوائي', 'lab.note': 'المختبر يطبّق نفس قواعد الأصيص الحقيقي (rules.py). إنه محاكاة للتعلّم فقط.',

    'quiz.title': 'اختبار النبتة', 'quiz.sub': 'عشرة أسئلة عن النباتات والحساسات وطريقة عمل Sprout.',
    'quiz.progress': 'السؤال {i} من {n} · النتيجة {s}', 'quiz.next': 'السؤال التالي', 'quiz.finish': 'اعرض نتيجتي',
    'quiz.result': 'حصلت على {s} من {n}', 'quiz.perfect': 'ممتاز! حصلت على وسام سيد الاختبار.', 'quiz.good': 'عمل رائع، أنت تعرف نبتتك جيدًا.',
    'quiz.tryAgainT': 'اقرأ قاموس المصطلحات وحاول مرة أخرى.', 'quiz.best': 'أفضل نتيجة لك: {b} / 10', 'quiz.again': 'العب مرة أخرى',

    'ch.title': 'تحدي الأسبوع', 'ch.ends': 'ينتهي {d}', 'ch.progress': '{p} من {g}', 'ch.done': 'أنجزته! التحديات المكتملة: {w}',
    'ch.no_thirst': 'لا تدع النبتة تعطش {n} أيام متتالية', 'ch.diary': 'اكتب {n} تدوينات في اليوميات هذا الأسبوع',
    'ch.ask': 'اسأل Sprout {n} أسئلة هذا الأسبوع', 'ch.care': 'أنجز {n} مهام عناية هذا الأسبوع',

    'cmp.title': 'هذا الأسبوع مقابل الأسبوع الماضي', 'cmp.range': 'من {a} إلى {b}', 'cmp.empty': 'لا توجد قراءات حقيقية كافية بعد للمقارنة بين الأسبوعين.',
    'cmp.last': 'الأسبوع الماضي {v}', 'cmp.noLast': 'لا بيانات للأسبوع الماضي',
    'cmp.score': 'متوسط الصحة', 'cmp.healthy': 'وقت الصحة الجيدة', 'cmp.soil_min': 'أجفّ تربة', 'cmp.temp': 'متوسط الحرارة', 'cmp.waterings': 'مرات السقي',

    'acc.title': 'إكسسوارات نعناع', 'acc.sub': 'اجمع الأوسمة لتفتح أشياء يلبسها نعناع.',
    'acc.locked': 'يحتاج {n} أوسمة', 'acc.ready': 'اضغط للبسه', 'acc.wearing': 'يلبسه الآن',
    'acc.none': 'بدون', 'acc.cap': 'قبعة', 'acc.glasses': 'نظارة شمسية', 'acc.flower': 'وردة', 'acc.massar': 'مصر عُماني', 'acc.grad': 'قبعة التخرج',

    'badge.quiz_master': 'سيد الاختبار', 'badge.quiz_masterT': 'حصل على 10 من 10 في اختبار النبتة.',
    'badge.challenger': 'المتحدّي', 'badge.challengerT': 'أكمل تحدي أسبوع.',

    'story.eyebrow': 'مشروعنا', 'story.title': 'كيف بنينا Sprout', 'story.lead': 'من فكرة إلى أصيص يتحدث مع موقع إلكتروني، في تسع خطوات.',
    'story.wiring': 'جدول التوصيل (ESP32)', 'wire.part': 'القطعة', 'wire.pin': 'منفذ ESP32',
    'wire.soil': 'حساس رطوبة التربة (AOUT)', 'wire.dht': 'DHT22 للحرارة والرطوبة', 'wire.bh': 'حساس الضوء BH1750', 'wire.oled': 'شاشة OLED بدقة 128×64',

    'oman.title': 'نباتات لعُمان', 'oman.sub': 'نباتات تتحمل الحر والجو الجاف، وكيف تعتني بها في الصيف.', 'oman.tipsTitle': 'نصائح العناية في الصيف',

    'gl.title': 'قاموس المصطلحات', 'gl.sub': 'الكلمات المستخدمة في هذا المشروع بشرح بسيط.', 'gl.search': 'ابحث في القاموس',

    'def.title': 'الدفاع عن المشروع', 'def.sub': 'أسئلة قد يطرحها المحكّم أو المعلم، مع إجابات قصيرة.', 'def.openAll': 'افتح أو أغلق الكل',

    'pots.title': 'أصائصي', 'pots.sub': 'كل أصيص أرسل قراءات حقيقية إلى هذا الموقع.', 'pots.main': 'الأصيص الرئيسي',
    'pots.seen': 'آخر ظهور قبل {a}', 'pots.count': '{n} قراءة · آخرها {ts}',

    'tv.full': 'ملء الشاشة', 'tv.exit': 'خروج',
    'share.btn': 'شارك الموقع', 'share.cardT': 'أرسل الرابط لأصدقائك أو لمعلمك.',
    'share.text': 'تعرّف على الأصيص الذكي: أصيص يخبرك بشعور النبتة.', 'share.copied': 'تم نسخ الرابط', 'share.copy': 'انسخ هذا الرابط:',
  };

  // Numbered lists: [prefix, fields, English rows, Arabic rows]
  const LISTS = [
    ['quiz', ['q', 'a', 'why'], [
      ['When does the pot show the THIRSTY face?', 'Soil over 85%|Soil under 25%|Temperature under 15 °C', 'The pot looks thirsty when soil moisture drops under 25%.'],
      ['Which sensor measures light?', 'BH1750|DHT22|The soil probe', 'The BH1750 measures light in lux.'],
      ['Which face does the pot show above 30 °C?', 'COLD|SLEEPY|HOT', 'Over 30 °C the pot shows HOT.'],
      ['What does the ESP32 do in Sprout?', 'It waters the plant|It reads the sensors and sends readings over Wi-Fi|It makes electricity', 'The ESP32 is the brain: it reads the sensors, shows the face and sends the readings.'],
      ['What does OVERWATERED mean?', 'Too much light|Too cold|The soil is too wet (over 85%)', 'Over 85% soil moisture the roots can rot, so the pot warns you.'],
      ['Which Wi-Fi band does the ESP32 use?', '2.4 GHz|5 GHz|6 GHz', 'The ESP32 only connects to 2.4 GHz networks.'],
      ["Who decides the plant's state in Sprout?", 'The AI assistant|Fixed rules (rules.py) on real readings|The user', 'Fixed rules decide the state. The AI only explains, it never decides.'],
      ['When is the best time to water in an Omani summer?', 'At noon|At 3 pm|Early morning or evening', 'Water early or late, when less water evaporates and the roots stay cool.'],
      ['Under 10 lux, which face does the pot show?', 'SLEEPY|THIRSTY|HAPPY', 'In the dark the pot shows SLEEPY.'],
      ['Which file on the pot holds the Wi-Fi password and the API key?', 'index.html|secrets.h|README.md', 'secrets.h stays on the pot and is never uploaded to GitHub.'],
    ], [
      ['متى يعرض الأصيص وجه العطش THIRSTY؟', 'التربة أكثر من 85%|التربة أقل من 25%|الحرارة أقل من 15 °م', 'يظهر العطش عندما تقل رطوبة التربة عن 25%.'],
      ['أي حساس يقيس الضوء؟', 'BH1750|DHT22|مجس التربة', 'حساس BH1750 يقيس الضوء بوحدة اللوكس.'],
      ['أي وجه يعرضه الأصيص فوق 30 °م؟', 'COLD|SLEEPY|HOT', 'فوق 30 °م يعرض الأصيص وجه الحر HOT.'],
      ['ما وظيفة ESP32 في Sprout؟', 'يسقي النبتة|يقرأ الحساسات ويرسل القراءات عبر الواي فاي|يولّد الكهرباء', 'ESP32 هو العقل: يقرأ الحساسات ويعرض الوجه ويرسل القراءات.'],
      ['ماذا يعني OVERWATERED؟', 'ضوء زائد|برد شديد|التربة مبللة جدًا (أكثر من 85%)', 'فوق 85% قد تتعفن الجذور، لذلك ينبهك الأصيص.'],
      ['أي نطاق واي فاي يستخدمه ESP32؟', '2.4 GHz|5 GHz|6 GHz', 'ESP32 يتصل فقط بشبكات 2.4 GHz.'],
      ['من يحدد حالة النبتة في Sprout؟', 'المساعد الذكي|قواعد ثابتة (rules.py) على قراءات حقيقية|المستخدم', 'القواعد الثابتة تحدد الحالة. الذكاء الاصطناعي يشرح فقط ولا يقرر.'],
      ['ما أفضل وقت للسقي في صيف عُمان؟', 'الظهر|الساعة 3 عصرًا|الصباح الباكر أو المساء', 'اسقِ مبكرًا أو متأخرًا حين يقل تبخر الماء وتبقى الجذور باردة.'],
      ['تحت 10 لوكس، أي وجه يعرضه الأصيص؟', 'SLEEPY|THIRSTY|HAPPY', 'في الظلام يعرض الأصيص وجه النوم SLEEPY.'],
      ['أي ملف في الأصيص يحفظ كلمة سر الواي فاي ومفتاح API؟', 'index.html|secrets.h|README.md', 'ملف secrets.h يبقى في الأصيص ولا يُرفع إلى GitHub أبدًا.'],
    ]],
    ['story', ['t', 'd'], [
      ['The idea', 'Plants die quietly. We wanted a pot that tells you how the plant feels, with a face anyone can understand.'],
      ['The hardware', 'An ESP32 board, a soil moisture sensor, a DHT22 for temperature and humidity, a BH1750 for light and a small OLED screen.'],
      ['Wiring', 'The sensors share the I2C bus (SDA D21, SCL D22). The soil sensor goes to an analog pin, D32. The table below has every pin.'],
      ["The pot's face", 'The OLED shows one of six faces: HAPPY, THIRSTY, OVERWATERED, HOT, COLD or SLEEPY, plus the numbers on the bottom line.'],
      ['The rules', 'Fixed thresholds pick the face: soil under 25% is thirsty, over 85% is overwatered, over 30 °C is hot, under 15 °C is cold, under 10 lux is sleepy.'],
      ['The server', 'Every few seconds the pot sends a reading to the server with a secret API key. The server checks it and stores it in a SQLite database.'],
      ['The website', 'The website shows the live state, history charts, a diary, badges, alerts and Minty, in Arabic and English.'],
      ['Testing', 'Automatic tests check the rules, the API and the translations, so a change never breaks what already works.'],
      ['The result', 'A pot that talks: you see your real plant on your phone and get a message before it gets thirsty.'],
    ], [
      ['الفكرة', 'النباتات تموت بصمت. أردنا أصيصًا يخبرك بشعور النبتة، بوجه يفهمه أي شخص.'],
      ['القطع', 'لوحة ESP32، وحساس رطوبة تربة، وDHT22 للحرارة والرطوبة، وBH1750 للضوء، وشاشة OLED صغيرة.'],
      ['التوصيل', 'الحساسات تتشارك ناقل I2C (SDA على D21 وSCL على D22). وحساس التربة على منفذ تناظري D32. الجدول بالأسفل فيه كل المنافذ.'],
      ['وجه الأصيص', 'تعرض الشاشة أحد ستة وجوه: HAPPY أو THIRSTY أو OVERWATERED أو HOT أو COLD أو SLEEPY، مع الأرقام في السطر السفلي.'],
      ['القواعد', 'حدود ثابتة تختار الوجه: التربة أقل من 25% عطش، وأكثر من 85% غرق، وفوق 30 °م حر، وتحت 15 °م برد، وتحت 10 لوكس نوم.'],
      ['الخادم', 'كل بضع ثوانٍ يرسل الأصيص قراءة إلى الخادم مع مفتاح API سري. يتحقق الخادم منها ويحفظها في قاعدة بيانات SQLite.'],
      ['الموقع', 'يعرض الموقع الحالة المباشرة ورسوم السجل واليوميات والأوسمة والتنبيهات ونعناع، بالعربية والإنجليزية.'],
      ['الاختبار', 'اختبارات تلقائية تفحص القواعد والـ API والترجمات، حتى لا يكسر أي تعديل ما يعمل.'],
      ['النتيجة', 'أصيص يتكلم: ترى نبتتك الحقيقية على جوالك وتصلك رسالة قبل أن تعطش.'],
    ]],
    ['gl', ['t', 'd'], [
      ['ESP32', 'A small, cheap computer board with Wi-Fi. It is the brain of the pot.'],
      ['Sensor', 'A part that measures something from the world, like moisture, heat or light, and turns it into a number.'],
      ['DHT22', 'A sensor that measures air temperature and humidity.'],
      ['BH1750', 'A sensor that measures how much light falls on it, in lux.'],
      ['Lux', 'The unit of light. A dark room is under 10 lux; direct sun is over 50,000 lux.'],
      ['Soil moisture', 'How wet the soil is, from 0% (dry) to 100% (soaked).'],
      ['Humidity', 'How much water vapour is in the air, as a percentage.'],
      ['OLED', 'A small screen where each pixel makes its own light. The pot shows its face on it.'],
      ['I2C', 'Two wires (SDA and SCL) that let several sensors talk to the ESP32 at once.'],
      ['Wi-Fi 2.4 GHz', 'The type of wireless network the ESP32 can join.'],
      ['Server', 'A computer on the internet that receives the readings and runs the website.'],
      ['API', 'A set of addresses a program uses to talk to the server, for example POST /api/readings.'],
      ['API key', 'A secret password the pot sends with each reading, so only our pot can add readings.'],
      ['JSON', 'A simple text format for data, like {"soil": 40, "temp": 25}.'],
      ['Database (SQLite)', 'A file that stores every reading and event in tables, so the history is kept.'],
      ['Threshold', 'A limit that changes the result, for example soil under 25% means thirsty.'],
    ], [
      ['ESP32', 'لوحة حاسوب صغيرة ورخيصة فيها واي فاي. هي عقل الأصيص.'],
      ['الحساس', 'قطعة تقيس شيئًا من العالم مثل الرطوبة أو الحرارة أو الضوء وتحوله إلى رقم.'],
      ['DHT22', 'حساس يقيس حرارة الهواء ورطوبته.'],
      ['BH1750', 'حساس يقيس كمية الضوء الساقط عليه بوحدة اللوكس.'],
      ['اللوكس', 'وحدة قياس الضوء. الغرفة المظلمة أقل من 10 لوكس، والشمس المباشرة أكثر من 50,000 لوكس.'],
      ['رطوبة التربة', 'مدى بلل التربة، من 0% (جافة) إلى 100% (مشبعة).'],
      ['رطوبة الهواء', 'كمية بخار الماء في الهواء كنسبة مئوية.'],
      ['OLED', 'شاشة صغيرة كل نقطة فيها تضيء بنفسها. يعرض الأصيص وجهه عليها.'],
      ['I2C', 'سلكان (SDA وSCL) يسمحان لعدة حساسات بالتحدث مع ESP32 معًا.'],
      ['واي فاي 2.4 GHz', 'نوع الشبكة اللاسلكية التي يستطيع ESP32 الاتصال بها.'],
      ['الخادم', 'حاسوب على الإنترنت يستقبل القراءات ويشغّل الموقع.'],
      ['API', 'عناوين يستخدمها برنامج للتحدث مع الخادم، مثل POST /api/readings.'],
      ['مفتاح API', 'كلمة سر يرسلها الأصيص مع كل قراءة، حتى لا يضيف القراءات إلا أصيصنا.'],
      ['JSON', 'صيغة نصية بسيطة للبيانات، مثل {"soil": 40, "temp": 25}.'],
      ['قاعدة البيانات (SQLite)', 'ملف يحفظ كل قراءة وحدث في جداول، فيبقى السجل محفوظًا.'],
      ['الحد (العتبة)', 'قيمة تغيّر النتيجة، مثلًا التربة أقل من 25% تعني عطش.'],
    ]],
    ['def', ['q', 'a'], [
      ['What problem does Sprout solve?', 'People forget to water or water too much. Sprout measures the plant and tells you in time, with a face and a phone alert.'],
      ['Why did you choose the ESP32?', 'It is cheap, has Wi-Fi built in and enough pins for all our sensors.'],
      ["How does the pot decide its face?", 'Fixed thresholds in the firmware and the same rules on the server: soil, temperature and light are compared with set limits.'],
      ['Does the AI decide if the plant is healthy?', 'No. Fixed rules decide. The AI only explains the result in simple words and answers questions.'],
      ['Are the readings on the website real?', 'Yes. The website only shows readings that the pot sent. If the pot is offline it says so and shows no made-up numbers.'],
      ['How do you stop someone sending fake readings?', 'Every reading needs a secret API key. Without it the server refuses the reading.'],
      ['Where is the data stored?', 'In a SQLite database on the server, in tables for readings, events and users.'],
      ['What happens if the Wi-Fi goes down?', 'The pot keeps showing its face on the OLED. The website marks it offline and sends an alert after 30 minutes.'],
      ['How accurate are the sensors?', 'The DHT22 is about ±0.5 °C. The soil sensor is calibrated between dry and wet readings, so it gives a percentage.'],
      ['How much did it cost?', 'The parts are cheap and easy to find; the website runs on a free hosting plan.'],
      ['How did you test it?', 'With automatic tests for the rules and the API, and by trying dry soil, wet soil, heat and darkness on the real pot.'],
      ['What would you add next?', 'An automatic water pump, a battery with solar charging and support for several pots in one account.'],
    ], [
      ['ما المشكلة التي يحلها Sprout؟', 'الناس ينسون السقي أو يسقون أكثر من اللازم. Sprout يقيس حال النبتة ويخبرك في الوقت المناسب، بوجه وتنبيه على الجوال.'],
      ['لماذا اخترتم ESP32؟', 'لأنه رخيص وفيه واي فاي مدمج ومنافذ كافية لكل الحساسات.'],
      ['كيف يحدد الأصيص وجهه؟', 'بحدود ثابتة في البرنامج، ونفس القواعد في الخادم: تُقارن التربة والحرارة والضوء بحدود محددة.'],
      ['هل الذكاء الاصطناعي يقرر صحة النبتة؟', 'لا. القواعد الثابتة هي التي تقرر. الذكاء الاصطناعي يشرح النتيجة بكلمات بسيطة ويجيب على الأسئلة فقط.'],
      ['هل القراءات في الموقع حقيقية؟', 'نعم. الموقع يعرض فقط القراءات التي أرسلها الأصيص. إذا كان الأصيص غير متصل يقول ذلك ولا يعرض أرقامًا وهمية.'],
      ['كيف تمنعون إرسال قراءات مزيفة؟', 'كل قراءة تحتاج مفتاح API سري. بدونه يرفض الخادم القراءة.'],
      ['أين تُحفظ البيانات؟', 'في قاعدة بيانات SQLite على الخادم، في جداول للقراءات والأحداث والمستخدمين.'],
      ['ماذا يحدث إذا انقطع الواي فاي؟', 'يستمر الأصيص في عرض وجهه على الشاشة. ويظهره الموقع غير متصل ويرسل تنبيهًا بعد 30 دقيقة.'],
      ['ما دقة الحساسات؟', 'DHT22 دقته تقريبًا ±0.5 °م. وحساس التربة معاير بين قراءة الجفاف والبلل ليعطي نسبة مئوية.'],
      ['كم كانت التكلفة؟', 'القطع رخيصة وسهلة الإيجاد، والموقع يعمل على استضافة مجانية.'],
      ['كيف اختبرتم المشروع؟', 'باختبارات تلقائية للقواعد والـ API، وبتجربة التربة الجافة والمبللة والحرارة والظلام على الأصيص الحقيقي.'],
      ['ماذا ستضيفون لاحقًا؟', 'مضخة سقي تلقائية، وبطارية بشحن شمسي، ودعم عدة أصائص في حساب واحد.'],
    ]],
  ];
  const OMAN_TIPS = [
    ['Water early in the morning or after sunset, never at noon.', 'Keep pots out of direct afternoon sun from May to September.', 'Clay pots stay cooler than plastic ones in the heat.',
      'Put mulch or small stones on the soil to keep moisture in.', 'Air conditioning dries the air: group plants together or put a tray of water and pebbles near them.'],
    ['اسقِ في الصباح الباكر أو بعد المغرب، لا وقت الظهر.', 'أبعد الأصائص عن شمس العصر المباشرة من مايو إلى سبتمبر.', 'الأصائص الفخارية أبرد من البلاستيكية في الحر.',
      'ضع غطاء من نشارة أو حصى صغير على التربة ليحفظ الرطوبة.', 'المكيف يجفف الهواء: اجمع النباتات معًا أو ضع صينية ماء وحصى قربها.'],
  ];
  const OMAN_PLANTS = [
    [['Aloe vera', 'Aloe vera', 'Stores water in its leaves. Water every 2 to 3 weeks; it loves bright light.'],
      ['Snake plant', 'Dracaena trifasciata', 'Very hardy indoors. Handles heat, dry air and low light. Let the soil dry between waterings.'],
      ['Mint', 'Mentha', 'Grows fast and likes moist soil. Keep it in morning sun and shade in the afternoon.'],
      ['Basil (rayhan)', 'Ocimum basilicum', 'Loves warmth and sun. Water when the top of the soil is dry and pick the tips often.'],
      ['Arabian jasmine', 'Jasminum sambac', 'A fragrant favourite in Oman. Likes sun and regular water in summer.'],
      ['Henna', 'Lawsonia inermis', 'A traditional Omani plant that handles strong heat. Needs full sun and little water once grown.'],
      ['Bougainvillea', 'Bougainvillea', 'Flowers best in full sun and dry soil. Too much water means fewer flowers.'],
      ['Pothos', 'Epipremnum aureum', 'An easy indoor climber. Grows in indirect light; water when the soil is half dry.']],
    [['الصبار (الألوفيرا)', 'Aloe vera', 'يخزن الماء في أوراقه. اسقه كل أسبوعين إلى ثلاثة، ويحب الضوء الساطع.'],
      ['نبتة الثعبان (جلد النمر)', 'Dracaena trifasciata', 'قوية جدًا داخل البيت. تتحمل الحر والجفاف والضوء القليل. اترك التربة تجف بين السقيات.'],
      ['النعناع', 'Mentha', 'ينمو بسرعة ويحب التربة الرطبة. ضعه في شمس الصباح وظل العصر.'],
      ['الريحان', 'Ocimum basilicum', 'يحب الدفء والشمس. اسقه عندما يجف سطح التربة، واقطف الأطراف كثيرًا.'],
      ['الياسمين العربي (الفل)', 'Jasminum sambac', 'نبتة عطرية محبوبة في عُمان. تحب الشمس والسقي المنتظم في الصيف.'],
      ['الحناء', 'Lawsonia inermis', 'نبتة عُمانية تقليدية تتحمل الحر الشديد. تحتاج شمسًا كاملة وماءً قليلًا بعد أن تكبر.'],
      ['الجهنمية', 'Bougainvillea', 'تزهر أكثر في الشمس الكاملة والتربة الجافة. الماء الزائد يقلل الأزهار.'],
      ['البوتس', 'Epipremnum aureum', 'متسلقة سهلة داخل البيت. تنمو في الضوء غير المباشر، واسقها عندما تجف نصف التربة.']],
  ];

  LISTS.forEach(([p, fields, en, ar]) => [[EN, en], [AR, ar]].forEach(([D, rows]) =>
    rows.forEach((row, i) => fields.forEach((f, j) => { D[`${p}.${i + 1}.${f}`] = row[j]; }))));
  OMAN_TIPS.forEach((rows, l) => rows.forEach((s, i) => { (l ? AR : EN)['oman.tip.' + (i + 1)] = s; }));
  OMAN_PLANTS.forEach((rows, l) => rows.forEach(([n, lat, d], i) => Object.assign(l ? AR : EN, { [`oman.p.${i + 1}.n`]: n, [`oman.p.${i + 1}.l`]: lat, [`oman.p.${i + 1}.d`]: d })));
  window.I18N.add(EN, AR);
})();
