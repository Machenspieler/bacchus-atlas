/* ============================================================
   Bacchus's Atlas — darkheart-names.js
   Given names for the Darkheart NPC generator, by ancestry and by gender (PD-113).
   Pure data and one lookup: no window, no document, no randomness.

   The names are original to this project. fantasynamegenerators.com's per-ancestry pages were
   used only as a reference for how each ancestry should SOUND (stone-heavy Firbolg, bubbling Ribbet,
   ornate Faerie, Latinate Infernis…); no list was copied. Each name is "English|Russian"; the Russian
   is a transliteration in the project's style (docs/translation-glossary.md).

   Gender is the ancestry portrait's apparent gender (js/darkheart-npc.js ANCESTRIES.gender):
     'm' draws from `m`, 'f' from `f`, 'n' (a portrait that reads as neither) from both.
   `surname: true` ancestries also get one of the shared surnames from the generator; the rest are
   known by a given name alone.
   ============================================================ */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.DarkheartNames = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var split = function (s) { var p = s.split('|'); return { en: p[0], ru: p[1] }; };
  var list = function (str) { return str.split(', ').map(split); };

  var RAW = {
    human: {
      surname: true,
      m: 'Aldric|Альдрик, Corwin|Корвин, Edrik|Эдрик, Garrick|Гаррик, Joren|Йорен, Orrin|Оррин, Ulric|Ульрик, Tomas|Томас, Bram|Брам, Darian|Дариан, Hale|Хейл, Rowan|Роуэн',
      f: 'Brisa|Бриза, Dessa|Десса, Fenna|Фенна, Ilsa|Илса, Nessa|Несса, Tamsin|Тамсин, Vesna|Весна, Yara|Яра, Maren|Марен, Elowen|Элоуэн, Sabine|Сабина, Linnea|Линнея',
    },
    elf: {
      m: 'Aelar|Аэлар, Caelith|Каэлит, Erevan|Эреван, Ilvarn|Илварн, Thalor|Талор, Faeron|Фаэрон, Sylvar|Сильвар, Lorien|Лориэн, Taeril|Таэрил, Vaelen|Ваэлен',
      f: 'Aelindra|Аэлиндра, Ilyana|Илиана, Sylwen|Сильвен, Thalia|Талия, Elaria|Элария, Naevys|Невис, Liriel|Лириэль, Maelis|Маэлис, Caelynn|Каэлин, Valeth|Валет',
    },
    dwarf: {
      m: 'Brannor|Браннор, Dorgrim|Доргрим, Thorak|Торак, Baldur|Бальдур, Grumli|Грумли, Harkan|Харкан, Moric|Морик, Rurik|Рурик, Orsvald|Орсвальд, Kargar|Каргар',
      f: 'Brunhild|Брунхильда, Dagna|Дагна, Helga|Хельга, Gerda|Герда, Ingrith|Ингрид, Magda|Магда, Thrudi|Труди, Vigdis|Вигдис, Hilda|Хильда, Bera|Бера',
    },
    halfling: {
      surname: true,
      m: 'Pip|Пип, Merrin|Мерин, Bilby|Билби, Corby|Корби, Perrin|Перрин, Tobin|Тобин, Wilkin|Вилкин, Hobb|Хобб, Lyle|Лайл, Odo|Одо',
      f: 'Poppy|Поппи, Rosie|Рози, Marigold|Мариголд, Tansy|Тэнси, Willa|Вилла, Bessie|Бесси, Clover|Клевер, Nell|Нелл, Lilibet|Лилибет, Daisy|Дэйзи',
    },
    gnome: {
      surname: true,
      m: 'Fizzwick|Физвик, Bimble|Бимбл, Zook|Зук, Quibb|Квибб, Dabble|Дэббл, Nackle|Накл, Rimble|Римбл, Gimlet|Гимлет, Tobble|Тоббл, Wizzle|Визл',
      f: 'Nissa|Нисса, Pipsy|Пипси, Zinnia|Зиния, Tilly|Тилли, Brindle|Бриндл, Odalie|Одали, Wimsy|Вимси, Trixie|Трикси, Quillie|Квилли, Lottie|Лотти',
    },
    goblin: {
      m: 'Grix|Грикс, Snik|Сник, Zug|Заг, Krek|Крек, Nib|Ниб, Vrik|Врик, Gobb|Гобб, Skritch|Скритч, Mogg|Могг, Tazz|Тазз',
      f: 'Zizi|Зизи, Nikka|Никка, Vexa|Векса, Krisha|Криша, Zinka|Зинка, Mizzy|Мизи, Ruzka|Рузка, Skeela|Скила, Tikka|Тикка, Yeena|Йина',
    },
    orc: {
      m: 'Grask|Граск, Durgol|Дургол, Thokk|Тхокк, Urzog|Урзог, Bagrum|Багрум, Korgan|Корган, Mazgul|Мазгул, Ruk|Рук, Gorbash|Горбаш, Hroth|Хрот',
      f: 'Shuuri|Шури, Ulga|Улга, Baghra|Багра, Murga|Мурга, Yazra|Язра, Zulka|Зулка, Draka|Драка, Vorga|Ворга, Nazra|Назра, Kaelga|Каэльга',
    },
    faun: {
      surname: true,
      m: 'Silenos|Силен, Corydon|Коридон, Lycas|Ликас, Daphnis|Дафнис, Aegon|Эгон, Thyrsis|Тирсис, Meliton|Мелитон, Evander|Эвандр, Tityros|Титир, Pelias|Пелий',
      f: 'Lyra|Лира, Nyssa|Ниса, Erato|Эрато, Dione|Диона, Syrinx|Сиринкс, Chloe|Хлоя, Melia|Мелия, Ariadne|Ариадна, Phoebe|Феба, Zephyra|Зефира',
    },
    faerie: {
      m: 'Aeden|Эйден, Briar|Брайар, Fennel|Феннел, Lorcan|Лоркан, Puck|Пак, Rowanel|Рованель, Tamlin|Тэмлин, Elderon|Эльдерон, Wispin|Виспин, Thistle|Тисл',
      f: 'Bluebell|Блюбелл, Primrose|Примроуз, Hazel|Хейзел, Ivyna|Айвина, Seraphine|Серафина, Aurelie|Орели, Linnet|Линнет, Dewlyn|Дьюлин, Sorrel|Сорел, Nym|Ним',
    },
    firbolg: {
      m: 'Barun|Барун, Dorak|Дорак, Gnarus|Гнарус, Korun|Корун, Murdak|Мурдак, Tyrak|Тирак, Vaarun|Ваарун, Bjorik|Бьорик, Rathun|Ратун, Hunar|Хунар',
      f: 'Branna|Бранна, Dhira|Дира, Ennia|Эния, Noora|Нура, Sylra|Сильра, Mirha|Мирха, Tanna|Танна, Orla|Орла, Vyra|Вира, Haldis|Халдис',
    },
    fungril: {
      m: 'Morel|Морель, Bolet|Болет, Truffin|Траффин, Agar|Агар, Sporn|Спорн, Chanter|Шантер, Russ|Русс, Amanit|Аманит, Gillo|Гилло, Puffin|Паффин',
      f: 'Chanterelle|Шантерель, Morella|Морелла, Spora|Спора, Lichena|Лихена, Mycena|Мисена, Hypha|Гифа, Pearla|Перла, Velvet|Вельвет, Truffa|Труффа, Amanita|Аманита',
    },
    galapa: {
      m: 'Hovo|Хово, Marnu|Марну, Ulo|Уло, Nuvo|Нуво, Dolu|Долу, Yemo|Йемо, Barro|Барро, Zumo|Зумо, Hunu|Хуну, Lalo|Лало',
      f: 'Hamma|Хамма, Mara|Мара, Yuna|Юна, Nolu|Нолу, Vala|Вала, Hula|Хула, Zena|Зена, Ouma|Ума, Dahla|Дала, Olla|Олла',
    },
    giant: {
      m: 'Aldaan|Алдаан, Brogan|Броган, Dakhan|Дахан, Garrath|Гаррат, Hagen|Хаген, Korak|Корак, Thaldor|Талдор, Vandek|Вандек, Orgad|Оргад, Maag|Маг',
      f: 'Aevalla|Эвалла, Brynja|Бриния, Halla|Халла, Ingrun|Ингрун, Kelda|Кельда, Sigrun|Сигрун, Valka|Валка, Thora|Тора, Ulrika|Ульрика, Yrsa|Ирса',
    },
    infernis: {
      m: 'Damian|Дамиан, Cassius|Кассий, Malachar|Малахар, Valerian|Валериан, Azrael|Азраэль, Lucan|Лукан, Sebastien|Себастьен, Dorian|Дориан, Mordecai|Мордекай, Ignatius|Игнатий',
      f: 'Lilitha|Лилита, Calista|Калиста, Zephyrine|Зефирина, Isolde|Изольда, Mirelle|Мирель, Vesper|Веспер, Carmilla|Кармилла, Belladonna|Белладонна, Ravenna|Равенна, Selene|Селена',
    },
    katari: {
      m: 'Rraku|Рраку, Zahir|Захир, Kasai|Касай, Tarq|Тарк, Sefu|Сефу, Mkali|Мкали, Karrow|Каррау, Qasim|Касим, Riku|Рику, Faro|Фаро',
      f: 'Amara|Амара, Zuri|Зури, Nala|Нала, Safiya|Сафия, Kiya|Кия, Layla|Лейла, Tamar|Тамар, Zahra|Захра, Imani|Имани, Sheba|Шеба',
    },
    ribbet: {
      m: 'Grok|Грок, Gribbit|Гриббит, Glub|Глаб, Hoppo|Хоппо, Zoog|Зуг, Mirk|Мирк, Rigo|Риго, Krum|Крум, Bogo|Бого, Plomp|Пломп',
      f: 'Rilla|Рилла, Ribbi|Рибби, Mirri|Мирри, Zuzu|Зузу, Croa|Кроа, Lilla|Лилла, Veeva|Вива, Glimma|Глимма, Reeka|Рика, Quaka|Квака',
    },
    simiah: {
      m: 'Bako|Бако, Jojo|Джоджо, Kiko|Кико, Miko|Мико, Ruzo|Рузо, Thabo|Табо, Zhan|Жан, Lumo|Луму, Nando|Нандо, Tuko|Туко',
      f: 'Mimi|Мими, Lani|Лани, Nuka|Нука, Suri|Сури, Tala|Тала, Zhiva|Жива, Mbali|Мбали, Hana|Хана, Rua|Руа, Kela|Кела',
    },
    aetheris: {
      m: 'Auriel|Ауриэль, Caelum|Целум, Ezeriel|Эзериэль, Solan|Солан, Raziel|Разиэль, Lucien|Люсьен, Zephyr|Зефир, Orias|Ориас, Halcyon|Халкион, Tarian|Тариан',
      f: 'Seraphe|Серафа, Celestine|Селестина, Aurelia|Аурелия, Elara|Элара, Lumina|Люмина, Ariel|Ариэль, Solenne|Соленн, Iselle|Изель, Astra|Астра, Eos|Эос',
    },
    earthkin: {
      m: 'Slate|Слейт, Flint|Флинт, Basalt|Базальт, Garnet|Гарнет, Brock|Брок, Cobalt|Кобальт, Onyx|Оникс, Gorm|Горм, Tor|Тор, Jasper|Джаспер',
      f: 'Jade|Джейд, Opal|Опал, Agate|Агата, Beryl|Берил, Citrine|Цитрин, Ruby|Руби, Amethyst|Аметиста, Mica|Мика, Sienna|Сиена, Coral|Корал',
    },
    emberkin: {
      m: 'Cinder|Синдер, Ash|Эш, Kindle|Киндл, Blaze|Блейз, Ignis|Игнис, Pyre|Пайр, Soot|Сут, Brand|Бранд, Torch|Торч, Ashen|Эшен',
      f: 'Ember|Эмбер, Flare|Флэр, Scarlet|Скарлет, Cinda|Синда, Ashlyn|Эшлин, Vesta|Веста, Pyra|Пайра, Ignia|Игния, Kindra|Киндра, Sunna|Санна',
    },
    skykin: {
      m: 'Gale|Гейл, Stratus|Стратус, Cirrus|Цирр, Boreas|Борей, Auster|Остер, Storm|Сторм, Nimbus|Нимбус, Tempest|Темпест, Zephyros|Зефирос, Altus|Альтус',
      f: 'Aura|Аура, Cirra|Цирра, Aria|Ария, Alize|Ализа, Skye|Скай, Nephele|Нефела, Gusta|Густа, Nimbe|Нимба, Aeria|Эрия, Vela|Вела',
    },
    tidekin: {
      m: 'Marin|Марин, Triton|Тритон, Nerio|Нерио, Pelagos|Пелагос, Kai|Кай, Brine|Брайн, Delphin|Дельфин, Oceanus|Океан, Ondrin|Ондрин, Lorne|Лорн',
      f: 'Nerissa|Нерисса, Thetis|Фетида, Coralie|Корали, Maris|Марис, Naiah|Наиа, Ondine|Ундина, Sirena|Сирена, Nerine|Нерина, Selkie|Селки, Marella|Марелла',
    },
    clank: {
      m: 'Axiom|Аксиом, Gizmo|Гизмо, Vector|Вектор, Sprocket|Спрокет, Rivet|Ривет, Bolt|Болт, Torque|Торк, Relay|Релей, Pixel|Пиксель, Dynamo|Динамо',
      f: 'Ada|Ада, Dial|Диал, Hexa|Гекса, Iota|Йота, Lumen|Люмен, Nova|Нова, Servo|Серво, Vega|Вега, Zeta|Зета, Alloy|Аллой',
    },
    drakona: {
      m: 'Drakos|Дракос, Kharzon|Харзон, Tharok|Тарок, Vyrrax|Вирракс, Zarhak|Зархак, Ignarth|Игнарт, Korvath|Корват, Baelor|Бейлор, Rhazan|Разан, Sythar|Ситар',
      f: 'Alyssra|Алисра, Draya|Драйя, Ishara|Ишара, Kaelyth|Кейлит, Nyrissa|Нирисса, Syrah|Сира, Tharra|Тарра, Vaelra|Вейлра, Orasyl|Орасил, Ssaria|Сария',
    },
  };

  var TABLE = {};
  Object.keys(RAW).forEach(function (id) {
    TABLE[id] = { surname: RAW[id].surname === true, m: list(RAW[id].m), f: list(RAW[id].f) };
  });

  /** The given names for an ancestry and gender ('m' | 'f' | 'n'); [] for an unknown ancestry. */
  function givenNames(ancestryId, gender) {
    if (!Object.prototype.hasOwnProperty.call(TABLE, ancestryId)) return [];
    var t = TABLE[ancestryId];
    return gender === 'm' ? t.m : gender === 'f' ? t.f : t.m.concat(t.f);
  }

  /** Whether this ancestry also takes a shared surname. */
  function takesSurname(ancestryId) { return Object.prototype.hasOwnProperty.call(TABLE, ancestryId) && TABLE[ancestryId].surname; }

  return { givenNames: givenNames, takesSurname: takesSurname, ANCESTRY_IDS: Object.keys(TABLE) };
});
