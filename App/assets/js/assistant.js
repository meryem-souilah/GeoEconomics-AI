/* GeoAI Assistant — widget flottant, compréhension multilingue (français, anglais, arabe standard, darija en écriture arabe ou latine).
   Fonctionnement déterministe : détection de langue et d'intention par lexiques, réponses calculées à partir des tables du projet
   (data.js, flows.js, sim.js). Aucun modèle de langage, aucune donnée externe, aucun chiffre inventé. */
(function () {
  "use strict";
  const G = window.GE, { D, FL, P, PR, PI, F, esc } = G;
  const K = D.kpi;

  /* ================================================================ normalisation */
  const arn = s => s.replace(/[ً-ْٰـ]/g, "").replace(/[أإآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/[٠-٩]/g, d => "0123456789"["٠١٢٣٤٥٦٧٨٩".indexOf(d)]);
  const lat = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const prep = q => { const raw = arn(q.toLowerCase()); return { raw, s: " " + lat(raw).replace(/[-'’_]/g, " ").replace(/[^\p{L}\p{N}%]+/gu, " ").replace(/\s+/g, " ").trim() + " " }; };
  /* mot entier, avec préfixes arabes facultatifs (و، ب، ل، ف، ك، ال) */
  const W = list => new RegExp(`(?:^|[^\\p{L}\\p{N}])(?:[وبلفك]?(?:ال|ل)?)(?:${list.join("|")})(?=$|[^\\p{L}\\p{N}])`, "u");

  /* ================================================================ détection de la langue */
  const DJ_AR = W(["منين", "شنو", "اشنو", "واش", "ديال", "ديالو", "ديالنا", "كيستورد", "كنستوردو", "تيستورد", "كيصدر", "كيبيع", "كيجيب", "كنجيبو", "بزاف", "كاين", "كاينين", "فين", "علاش", "كيفاش", "شحال", "بغيت", "غادي", "ماشي", "اتاي", "دابا", "هاد", "هادشي", "شكون", "اللي", "حبس", "تحبس", "وقف", "بلاصه", "عوض", "كيعتمد", "معول", "لبلدان", "البلدان اللي", "المغريب", "واخا", "مزيان", "ليا", "عندنا", "كتجي", "تقطع"]);
  const DJ_LAT = W(["mnin", "mneen", "chno", "chnou", "chnu", "achno", "wach", "wash", "dyal", "dial", "bzaf", "bezzaf", "kayn", "kaynin", "fin", "kifach", "kifash", "3lach", "ch7al", "chhal", "bghit", "ghadi", "machi", "atay", "lmeghrib", "lmaghrib", "lmaghreb", "lmghrib", "daba", "had", "hadi", "chkoun", "chkon", "lblad", "lbladat", "kaystawrd", "kaystwrd", "kanstawrdo", "kayjib", "kanjibo", "kaysdr", "kaybi3", "hbes", "w9ef", "t9te3", "bdil", "bdal", "blast", "3la", "m3a", "fl", "dlmghrib", "salam", "slm", "labas", "t9dr", "kat3rf", "khatar", "marsa", "mrasi", "tanja", "sbanya", "chinwa", "lchinwa", "merikan", "fransa"]);
  const FR_W = W(["de", "du", "des", "le", "la", "les", "quels", "quel", "quelle", "quelles", "est", "et", "pays", "importe", "maroc", "fournisseurs", "fournit", "depend", "que", "qui", "pour", "avec", "dans", "une", "un", "son", "sa", "ses", "combien", "produits", "si", "se", "passe", "ce", "cette", "explique", "expliquer", "au", "aux", "en"]);
  const EN_W = W(["the", "which", "what", "who", "does", "do", "is", "are", "of", "to", "from", "morocco", "countries", "supply", "supplies", "import", "imports", "suppliers", "how", "much", "and", "with", "if", "main", "most", "its", "where", "this", "that", "these", "explain", "happens", "show", "tell", "whats", "dependent", "on", "in", "for", "stops"]);
  function detect(q) {
    const { raw, s } = prep(q);
    const ar = (raw.match(/[؀-ۿ]/g) || []).length, la = (raw.match(/[a-z]/g) || []).length;
    const djLat = DJ_LAT.test(s) || /[a-z][379][a-z]|(^|\s)[379][a-z]/.test(s);
    if (ar > la) return DJ_AR.test(s) || djLat ? "dj" : "ar";
    if (djLat) return "dj";
    if (ar > 0 && DJ_AR.test(s)) return "dj";
    const fr = (s.match(new RegExp(FR_W.source, "gu")) || []).length, en = (s.match(new RegExp(EN_W.source, "gu")) || []).length;
    if (/[éèêàçùôî]/.test(raw)) return "fr";
    return en > fr ? "en" : "fr";
  }

  /* ================================================================ pays : noms français et anglais (données du projet) + arabe et darija */
  const CX = {
    ESP: ["إسبانيا", "سبانيا", ["اسبانيا", "سبانيا", "صبانيا", "sbanya", "sbania", "spanya", "espanya"]], CHN: ["الصين", "الشينوا", ["الصين", "صين", "الشينوا", "شينوا", "chinwa", "chinoi", "ssin", "sin"]],
    FRA: ["فرنسا", "فرانسا", ["فرنسا", "فرانسا", "fransa", "franca"]], USA: ["الولايات المتحدة", "ميريكان", ["الولايات المتحده", "امريكا", "اميركا", "ميريكان", "مريكان", "merikan", "mirikan", "amrika", "usa", "us", "america", "united states", "etats unis"]],
    DEU: ["ألمانيا", "ألمانيا", ["المانيا", "ماليمانيا", "almanya", "lalmanya", "almania"]], TUR: ["تركيا", "تركيا", ["تركيا", "torkya", "turkya", "turkey", "turkiye", "türkiye"]],
    ITA: ["إيطاليا", "الطاليان", ["ايطاليا", "الطاليان", "طاليان", "italya", "taliane", "ttalyan"]], SAU: ["السعودية", "السعودية", ["السعوديه", "سعوديه", "sa3oudia", "saudia", "saudi", "saudi arabia"]],
    PRT: ["البرتغال", "البرطقيز", ["البرتغال", "برتغال", "البرطقيز", "portugal", "lbertghal", "bortgal"]], ROU: ["رومانيا", "رومانيا", ["رومانيا", "romania", "roumanie", "romanya"]],
    BRA: ["البرازيل", "البرازيل", ["البرازيل", "برازيل", "brazil", "bresil", "lbrazil"]], ARE: ["الإمارات", "الإمارات", ["الامارات", "امارات", "lemarat", "imarat", "uae", "emirates", "emirats"]],
    BEL: ["بلجيكا", "بلجيكا", ["بلجيكا", "beljika", "belgium"]], IND: ["الهند", "الهند", ["الهند", "هند", "lhind", "hind", "india"]], POL: ["بولندا", "بولونيا", ["بولندا", "بولونيا", "polanda", "poland"]],
    EGY: ["مصر", "مصر", ["مصر", "masr", "misr", "egypt"]], KAZ: ["كازاخستان", "كازاخستان", ["كازاخستان", "kazakhstan"]], GBR: ["المملكة المتحدة", "النجليز", ["المملكه المتحده", "بريطانيا", "انجلترا", "نجليز", "النجليز", "uk", "britain", "england", "angleterre", "nglayz"]],
    NLD: ["هولندا", "هولندا", ["هولندا", "holanda", "holland", "pays bas"]], CZE: ["التشيك", "التشيك", ["التشيك", "تشيك", "czech", "tcheque"]], KOR: ["كوريا الجنوبية", "كوريا", ["كوريا", "korea", "south korea", "coree", "korya"]],
    CAN: ["كندا", "كندا", ["كندا", "kanada", "canada"]], JPN: ["اليابان", "الجابون", ["اليابان", "يابان", "الجابون", "japan", "japon", "jabon"]], RUS: ["روسيا", "روسيا", ["روسيا", "russia", "russie", "rusya", "roussia"]],
    SVK: ["سلوفاكيا", "سلوفاكيا", ["سلوفاكيا", "slovakia"]], HUN: ["المجر", "هنغاريا", ["المجر", "هنغاريا", "hungary"]], BHR: ["البحرين", "البحرين", ["البحرين", "bahrain"]],
    SWE: ["السويد", "السويد", ["السويد", "sweden", "suede"]], OMN: ["عمان", "عمان", ["سلطنه عمان", "oman"]], AUT: ["النمسا", "النمسا", ["النمسا", "austria"]], CHE: ["سويسرا", "سويسرا", ["سويسرا", "switzerland", "swisra"]],
    ARG: ["الأرجنتين", "الأرجنتين", ["الارجنتين", "argentina", "argentine"]], VNM: ["فيتنام", "فيتنام", ["فيتنام", "vietnam", "viet nam"]], TUN: ["تونس", "تونس", ["تونس", "tounes", "tunisia"]],
    QAT: ["قطر", "قطر", ["قطر", "qatar"]], BGR: ["بلغاريا", "بلغاريا", ["بلغاريا", "bulgaria"]], IRL: ["إيرلندا", "إيرلندا", ["ايرلندا", "ireland"]], GRC: ["اليونان", "اليونان", ["اليونان", "greece", "grece"]],
    FIN: ["فنلندا", "فنلندا", ["فنلندا", "finland"]], SGP: ["سنغافورة", "سنغافورة", ["سنغافوره", "singapore"]], ZAF: ["جنوب أفريقيا", "جنوب إفريقيا", ["جنوب افريقيا", "جنوب افريقيا", "south africa"]],
    THA: ["تايلاند", "تايلاند", ["تايلاند", "thailand"]], MEX: ["المكسيك", "المكسيك", ["المكسيك", "mexico", "mexique"]], UKR: ["أوكرانيا", "أوكرانيا", ["اوكرانيا", "ukraine", "okranya"]],
    IDN: ["إندونيسيا", "إندونيسيا", ["اندونيسيا", "indonesia"]], DNK: ["الدنمارك", "الدنمارك", ["الدنمارك", "denmark"]], MYS: ["ماليزيا", "ماليزيا", ["ماليزيا", "malaysia"]], LBY: ["ليبيا", "ليبيا", ["ليبيا", "libya"]],
    NGA: ["نيجيريا", "نيجيريا", ["نيجيريا", "nigeria"]], LTU: ["ليتوانيا", "ليتوانيا", ["ليتوانيا"]], ISR: ["إسرائيل", "إسرائيل", ["اسرائيل"]], KWT: ["الكويت", "الكويت", ["الكويت", "kuwait"]],
    PER: ["البيرو", "البيرو", ["البيرو", "peru"]], SRB: ["صربيا", "صربيا", ["صربيا"]], JOR: ["الأردن", "الأردن", ["الاردن", "jordan"]], NOR: ["النرويج", "النرويج", ["النرويج", "norway"]],
    DZA: ["الجزائر", "دزاير", ["الجزائر", "جزائر", "دزاير", "dzayer", "dzair", "algeria"]], BGD: ["بنغلاديش", "بنغلاديش", ["بنغلاديش", "bangladesh"]], LKA: ["سريلانكا", "سريلانكا", ["سريلانكا", "sri lanka"]],
    RWA: ["رواندا", "رواندا", ["رواندا", "rwanda"]], KEN: ["كينيا", "كينيا", ["كينيا", "kenya"]], LVA: ["لاتفيا", "لاتفيا", ["لاتفيا", "latvia"]], COD: ["الكونغو الديمقراطية", "الكونغو", ["الكونغو", "congo"]],
    MRT: ["موريتانيا", "موريتانيا", ["موريتانيا", "mauritania", "mauritanie"]], SEN: ["السنغال", "السنغال", ["السنغال", "senegal"]], IRQ: ["العراق", "العراق", ["العراق", "iraq"]], PAK: ["باكستان", "باكستان", ["باكستان", "pakistan"]],
    AUS: ["أستراليا", "أستراليا", ["استراليا", "australia"]], CHL: ["الشيلي", "الشيلي", ["الشيلي", "chile", "chili"]], SVN: ["سلوفينيا", "سلوفينيا", ["سلوفينيا"]], HRV: ["كرواتيا", "كرواتيا", ["كرواتيا"]],
  };
  const EN_FIX = { KOR: "South Korea", RUS: "Russia", VNM: "Vietnam", TUR: "Türkiye", CZE: "Czechia", BOL: "Bolivia", IRN: "Iran", TZA: "Tanzania", COD: "DR Congo", SYR: "Syria", VEN: "Venezuela", MDA: "Moldova", LAO: "Laos", BACI_490: "Other Asia (BACI 490)" };
  const cname = (k, L) => L === "fr" ? G.name(k) : L === "en" ? (EN_FIX[k] || D.en[k] || G.name(k)) : (CX[k] ? CX[k][L === "dj" ? 1 : 0] : (EN_FIX[k] || D.en[k] || G.name(k)));
  /* index des alias pays → clé */
  const ALIAS = [];
  const addA = (a, k) => { a = prep(a).s.trim(); if (a.length >= 3 || (a.length >= 2 && /[a-z]/.test(a) && ["us", "uk"].includes(a))) ALIAS.push([a, k]); };
  D.partners.forEach(p => { if (p.k === "MAR") return; addA(p.n, p.k); if (D.en[p.k]) addA(D.en[p.k].split(",")[0], p.k); });
  Object.entries(CX).forEach(([k, v]) => v[2].concat(v[0], v[1]).forEach(a => addA(a, k)));
  ALIAS.sort((a, b) => b[0].length - a[0].length);
  const SKIP = new Set(["inde", "oman", "chine", "sin", "hind", "us", "uk"]); // alias courts : mot entier obligatoire (géré par W)
  function countries(s) {
    const out = [];
    ALIAS.forEach(([a, k]) => { if (out.includes(k)) return; const re = W([a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")]); if (re.test(s)) out.push(k); });
    return out.filter(k => k !== "MAR");
  }

  /* ================================================================ produits : concepts multilingues → préfixes SH (HS92) */
  const PRODS = [
    ["tea", ["0902"], { fr: "thé", en: "tea", ar: "الشاي", dj: "أتاي" }, /thé|(?:^|\s)(?:du|le|son|de|en) the(?:\s|$)|\btea\b|\batay\b|\batai\b|\btay\b|شاي|اتاي/],
    ["coffee", ["0901"], { fr: "café", en: "coffee", ar: "القهوة", dj: "القهوة" }, /café|\bcafe\b|coffee|قهو|9ahwa|qahwa|kahwa/],
    ["wheat", ["1001"], { fr: "blé", en: "wheat", ar: "القمح", dj: "القمح" }, /\bbl[ée]\b|wheat|قمح|زرع|9am7|qam7|gamh|zre3/],
    ["maize", ["1005"], { fr: "maïs", en: "maize", ar: "الذرة", dj: "الدرة" }, /ma[ïi]s\b|maize|\bcorn\b|ذره|دره|\bdra\b/],
    ["barley", ["1003"], { fr: "orge", en: "barley", ar: "الشعير", dj: "الشعير" }, /\borge\b|barley|شعير|cha3ir|ch3ir/],
    ["rice", ["1006"], { fr: "riz", en: "rice", ar: "الأرز", dj: "الروز" }, /\briz\b|\brice\b|ارز|(?:^|\s)رز|روز|\brouz\b|\bruz\b/],
    ["sugar", ["1701"], { fr: "sucre", en: "sugar", ar: "السكر", dj: "السكر" }, /sucre|sugar|سكر|sokkar|sukkar|sekkar|sokar/],
    ["soy", ["1201", "1507", "2304"], { fr: "soja et dérivés", en: "soybeans and derivatives", ar: "الصويا ومشتقاتها", dj: "الصوجا" }, /soja|\bsoy|صويا|صوجا|soya/],
    ["vegoil", ["1507", "1511", "1512", "1514", "1517"], { fr: "huiles végétales", en: "vegetable oils", ar: "الزيوت النباتية", dj: "الزيت" }, /huile|vegetable oil|زيت|زيوت|\bzit\b/],
    ["crude", ["2709"], { fr: "pétrole brut", en: "crude oil", ar: "النفط الخام", dj: "البترول الخام" }, /p[ée]trole brut|crude|نفط خام|بترول خام/],
    ["fuel", ["2710"], { fr: "produits pétroliers raffinés (gazole, essence…)", en: "refined petroleum products", ar: "المنتجات النفطية المكررة", dj: "المازوط والليصانص" }, /p[ée]trol|gazole|gasoil|diesel|carburant|essence|\bfuel|petroleum|بترول|نفط|مازوط|ليصانص|بنزين|gazoil|mazot|lisans|lisence/],
    ["gas", ["2711"], { fr: "gaz (butane, propane, GNL)", en: "petroleum gas (LPG, LNG)", ar: "الغاز", dj: "البوطا والغاز" }, /\bgaz\b|\bgas\b|butane|propane|غاز|بوطا|\bbota\b|lbota/],
    ["coal", ["2701"], { fr: "charbon", en: "coal", ar: "الفحم", dj: "الفاخر" }, /charbon|\bcoal\b|فحم|فاخر|fa7m|f7am|fakher/],
    ["cars", ["8703"], { fr: "voitures", en: "passenger cars", ar: "السيارات", dj: "الطوموبيلات" }, /voiture|automobile|v[ée]hicule|\bcars?\b|vehicle|سياره|سيارات|طوموبيل|tomobil|tonobil|siyar/],
    ["carparts", ["8708"], { fr: "pièces automobiles", en: "car parts", ar: "قطع غيار السيارات", dj: "البياسات ديال الطوموبيلات" }, /pi[èe]ces? auto|car parts|auto parts|قطع غيار|بياسات|pyasat|pi[èe]ces? de rechange/],
    ["aircraft", ["8802", "8803"], { fr: "avions et pièces", en: "aircraft and parts", ar: "الطائرات وقطعها", dj: "الطيارات" }, /avion|aircraft|airplane|plane|طائر|طياره|طيارات|tayara|tiyara/],
    ["phones", ["852520"], { fr: "téléphones et émetteurs radio", en: "phones and radio transmitters", ar: "الهواتف وأجهزة الإرسال", dj: "التيليفونات" }, /t[ée]l[ée]phone|smartphone|\bphones?\b|portable|هاتف|هواتف|تيليفون|تليفون|tilifon|telephone|portabl/],
    ["medicines", ["3004"], { fr: "médicaments", en: "medicines", ar: "الأدوية", dj: "الدوا" }, /m[ée]dicament|medicine|\bdrugs?\b|pharma|ادويه|دواء|(?:^|\s)دوا|\bdwa\b|dwaya/],
    ["fertilizer", ["31"], { fr: "engrais", en: "fertilisers", ar: "الأسمدة", dj: "الغبار ديال الفلاحة" }, /engrais|fertili[sz]er|اسمده|سماد|smad|ghbar/],
    ["sulphur", ["2503", "2802"], { fr: "soufre", en: "sulphur", ar: "الكبريت", dj: "الكبريت" }, /soufre|sul(?:ph|f)ur|كبريت|kabrit|kebrit|kbrit/],
    ["ammonia", ["2814"], { fr: "ammoniac", en: "ammonia", ar: "الأمونياك", dj: "الأمونياك" }, /ammonia|امونياك|امونيا/],
    ["phosphate", ["2510"], { fr: "phosphates naturels", en: "natural phosphates", ar: "الفوسفاط", dj: "الفوسفاط" }, /phosphate|فوسفاط|فوسفات|fosfat|fosfat/],
    ["phosacid", ["2809"], { fr: "acide phosphorique", en: "phosphoric acid", ar: "الحمض الفوسفوري", dj: "الحمض الفوسفوري" }, /phosphori|حمض فوسفور/],
    ["cotton", ["52"], { fr: "coton", en: "cotton", ar: "القطن", dj: "القطن" }, /coton|cotton|قطن|9ton|qoton/],
    ["fabrics", ["54", "55", "60"], { fr: "tissus synthétiques et de bonneterie", en: "synthetic and knitted fabrics", ar: "الأقمشة", dj: "الثوب" }, /tissu|textile|fabric|اقمشه|قماش|نسيج|(?:^|\s)ثوب|\btob\b|ttob/],
    ["plastics", ["39"], { fr: "matières plastiques", en: "plastics", ar: "البلاستيك", dj: "البلاستيك" }, /plasti|بلاستيك|plastik|mika|ميكا/],
    ["steel", ["72"], { fr: "fer et acier", en: "iron and steel", ar: "الحديد والصلب", dj: "الحديد" }, /\bacier\b|\bfer\b|steel|\biron\b|حديد|صلب|hdid|7did/],
    ["copper", ["74"], { fr: "cuivre", en: "copper", ar: "النحاس", dj: "النحاس" }, /cuivre|copper|نحاس|n7as|nhas/],
    ["aluminium", ["76"], { fr: "aluminium", en: "aluminium", ar: "الألومنيوم", dj: "الألومنيوم" }, /alumini?um|الومنيوم|المنيوم|aluminyom/],
    ["wood", ["44"], { fr: "bois", en: "wood", ar: "الخشب", dj: "الخشب" }, /\bbois\b|\bwood\b|خشب|khchb|khechb/],
    ["paper", ["48"], { fr: "papier et carton", en: "paper and paperboard", ar: "الورق", dj: "الكاغيط" }, /papier|\bpaper|carton|ورق|كاغيط|kaghet|kaghit/],
    ["milk", ["0401", "0402"], { fr: "lait", en: "milk", ar: "الحليب", dj: "الحليب" }, /\blait\b|\bmilk\b|حليب|7lib|hlib|7lib/],
    ["butter", ["0405"], { fr: "beurre", en: "butter", ar: "الزبدة", dj: "الزبدة" }, /beurre|butter|زبده|zebda|zobda/],
    ["meat", ["0201", "0202", "0203", "0207"], { fr: "viandes", en: "meat", ar: "اللحوم", dj: "اللحم" }, /viande|\bmeat|\bbeef|لحم|لحوم|l7am|lham/],
    ["banana", ["0803"], { fr: "bananes", en: "bananas", ar: "الموز", dj: "البنان" }, /banane|banana|موز|بنان|banan/],
    ["fish", ["03"], { fr: "poissons et crustacés", en: "fish and seafood", ar: "الأسماك", dj: "الحوت" }, /poisson|\bfish|سمك|اسماك|(?:^|\s)حوت|\b7out\b|\bhout\b/],
    ["tobacco", ["24"], { fr: "tabac", en: "tobacco", ar: "التبغ", dj: "الدخان" }, /tabac|tobacco|تبغ|دخان|doukhan|dokhan/],
    ["cumin", ["090930"], { fr: "cumin", en: "cumin", ar: "الكمون", dj: "الكامون" }, /cumin|كمون|كامون|kamoun|kamon/],
    ["spices", ["0904", "0905", "0906", "0907", "0908", "0909", "0910"], { fr: "épices", en: "spices", ar: "التوابل", dj: "العطرية" }, /[ée]pice|spice|توابل|عطريه|3tria/],
    ["cocoa", ["18"], { fr: "cacao et chocolat", en: "cocoa and chocolate", ar: "الكاكاو والشوكولاتة", dj: "الكاكاو والشكلاط" }, /cacao|chocolat|cocoa|كاكاو|شوكولا|شكلاط/],
    ["tyres", ["4011"], { fr: "pneus", en: "tyres", ar: "الإطارات", dj: "الروايض" }, /\bpneu|tyre|\btires?\b|اطارات|عجلات|روايض|rwayd/],
    ["cement", ["2523"], { fr: "ciment", en: "cement", ar: "الإسمنت", dj: "السيما" }, /ciment|cement|اسمنت|سيما|\bsima\b/],
    ["tomato", ["0702"], { fr: "tomates", en: "tomatoes", ar: "الطماطم", dj: "مطيشة" }, /tomate|tomato|طماطم|مطيشه|matecha|maticha/],
    ["citrus", ["0805"], { fr: "agrumes", en: "citrus fruit", ar: "الحوامض", dj: "الليمون" }, /agrume|orange|citrus|حوامض|برتقال|ليمون|limoun|l7wamed/],
  ];
  function concepts(q, s) { const raw = arn(q.toLowerCase()); return PRODS.filter(p => p[3].test(raw) || p[3].test(s)); }

  /* ================================================================ zones stratégiques */
  const ZN = { gibraltar: ["Détroit de Gibraltar", "Strait of Gibraltar", "مضيق جبل طارق", "البوغاز", /gibraltar|جبل طارق|بوغاز|boughaz/], suez: ["Canal de Suez", "Suez Canal", "قناة السويس", "قناة السويس", /suez|سويس|souiss/],
    bab_el_mandeb: ["Bab el-Mandeb", "Bab el-Mandeb", "باب المندب", "باب المندب", /mandeb|مندب/], hormuz: ["Détroit d'Ormuz", "Strait of Hormuz", "مضيق هرمز", "مضيق هرمز", /ormuz|hormuz|هرمز/],
    malacca: ["Détroit de Malacca", "Strait of Malacca", "مضيق ملقا", "مضيق ملقا", /malac|malak|ملقا/], panama: ["Canal de Panama", "Panama Canal", "قناة بنما", "قناة بنما", /panama|بنما/],
    bosphorus: ["Bosphore", "Bosphorus", "مضيق البوسفور", "البوسفور", /bosph|بوسفور/], english_channel: ["Manche", "English Channel", "بحر المانش", "المانش", /manche|english channel|المانش/] };
  const LIX = { fr: 0, en: 1, ar: 2, dj: 3 };

  /* ================================================================ intentions */
  const I = {
    imp: /import|fourniss|fournit|suppl|provien|origine|origin|يستورد|تستورد|نستورد|استيراد|وارد|مورد|كيجيب|كنجيبو|منين|kayst|kanst|kayjib|kanjib|mnin|mneen|stawrd|stwrd/,
    exp: /export|client|acheteur|ach[eè]t|buyer|\bbuys?\b|purchas|destination|\bvend|\bsell|\bsold|يصدر|تصدر|نصدر|تصدير|صادرات|كيبيع|كنبيعو|kaysd|kanseddr|kaybi3|kanbi3|tasdir|sadirat/,
    rup: /ruptur|coupur|arr[eê]t|interromp|\bstop|disrupt|cut off|cuts off|\bcrise|crisis|what if|que se pass|scenario|simul|shock|\bchoc|انقطاع|توقف|يوقف|وقف|ازمه|قطع|سيناريو|محاكاه|صدمه|حبس|تحبس|تقطع|hbes|hbs|w9ef|wqef|t9te3|t9ta3|ila w/,
    alt: /alternati|rempla|substitu|diversif|autres? fournisseur|other suppliers|replace|بديل|بدائل|تنويع|تعويض|عوض|بلاصه|\bbdil|\bbdal|\bblast|3wed|3awd/,
    crit: /critique|critical|vuln[eé]rab|risqu|\brisk|plus expos|most exposed|plus d[eé]pendant|most dependent|حرج|هشاش|خطر|مخاطر|khatar|khtar|khatira|mkhater/,
    dep: /d[eé]pend|reliance|\brely|تبعيه|اعتماد|يعتمد|كيعتمد|معول|y3tamd|tab3iya/,
    port: W(["port", "ports", "tanger", "tanger med", "tangier", "tanja", "detroit", "detroits", "strait", "straits", "knn", "ميناء", "موانئ", "الموانئ", "مرسي", "مرسى", "مراسي", "طنجه", "مضيق", "مضايق", "بوغاز", "marsa", "mrasi", "lmarsa", "lmrasi", "mina", "boughaz", "canal"]),
    tot: /total|combien|how much|valeur|commerce ext|foreign trade|overall|\bbalance|d[eé]ficit|شحال|(?:^|\s)كم(?:\s|$)|حجم|مجموع|اجمالي|الميزان|عجز|ch7al|chhal|principaux partenaires|premiers? partenaire|top partners|main partners|largest partners|biggest partners|اهم الشركاء|اكبر الشركاء|كبر الشركاء|شركاء/,
    suez: /suez|mer rouge|red sea|bab el|السويس|البحر الاحمر|باب المندب|lb7er l7mer|labhar lahmar|souiss/,
    greet: /^\s*(bonjour|bonsoir|salut|hello|hi|hey|salam|slm|ahlan|labas|السلام|سلام|مرحبا|اهلا|لاباس|merci|thanks|thank you|شكرا|baraka)\b/,
    help: /aide|help|que peux|what can you|qu'est ce que tu|ماذا يمكنك|ماذا تستطيع|شنو كتعرف|اش تقدر|شنو تقدر|chno t9dr|chno kat3rf|chno katdir|شكون نتا|qui es tu|who are you/,
    ctx: /ce produit|cet article|this product|this item|هذا المنتج|هاد المنتوج|هاد المنتج|هاد السلعه|had lmontouj|had lmontoj|had sl3a|ce pays|this country|هذا البلد|هاد البلاد|had lblad|ce sc[eé]nario|this scenario|هذا السيناريو|هاد السيناريو|had scenario|s[eé]lection|selected|المحدد|lli khtart|اللي ختاريت/,
    price: /\bprix|\bprice|tarif|\bcost|co[uû]t|سعر|اسعار|ثمن|thaman|taman|\bprice/,
    qty: /tonne|quantit|\bkg\b|kilo|كميه|(?:^|\s)طن|اطنان|\btons?\b/,
    serv: /service|touris|سياح|خدمات/,
    fcst: /pr[eé]vision|forecast|predict|prévoir|futur|future|مستقبل|توقع|التنبؤ|ghadi ykoun|غادي يكون/,
    domain: /maroc|morocco|المغرب|المغريب|lmghrib|lmeghrib|lmaghrib|lmaghreb|commerce|trade|تجاره|import|export|baci|\bhs\b|\bsh\b|produit|product|منتج|منتوج|سلعه|fournisseur|supplier|مورد|douane|customs|ديوانه|اقتصاد|economi|geoai|atlas/,
  };

  /* ================================================================ calculs (tables du projet uniquement) */
  function aggConcept(pre, flow) {
    const by = {}; let tot = 0; const hs = [];
    Object.entries(FL[flow]).forEach(([h, rows]) => { if (!pre.some(p => h.startsWith(p))) return; hs.push(h); rows.forEach(([k, v]) => { by[k] = (by[k] || 0) + v; tot += v; }); });
    const top = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v]) => [k, v, 100 * v / tot]);
    return { tot, top, hs, n: top.length };
  }
  function aggHs(hs, flow) { const rows = G.suppliers(hs, flow); return { tot: rows.reduce((s, r) => s + r[1], 0), top: rows, hs: [hs], n: rows.length }; }
  /* produit prioritaire représentatif d'un concept (le plus important en valeur) */
  const prioOf = hsList => hsList.map(h => PR[h]).filter(Boolean).sort((a, b) => b.v - a.v)[0] || null;

  /* mots de contenu non reconnus (ex. « importations de licornes ») : on ne répond pas par un total hors sujet */
  const STOP = new Set("le la les de des du d l un une et en au aux a à pour par sur dans avec quels quelles quel quelle combien maroc marocain marocaines importations importation importe importer exportations exportation exporte exporter importé importés exporté exportés produit produits pays fournisseurs fournisseur clients the of in on to a an and for with what which how much does do is are morocco moroccan imports import exports export imported exported products product countries suppliers supplier its his from by sont est etait etaient ont ete total totale valeur were was has have main top principaux principales grands grandes plus most biggest largest ses son sa leur leurs their there this that ce cette year annee 2024 quoi que qui ou where who total overall all tous toutes المغرب من في الى على ما ماذا كم هل واردات صادرات يستورد يصدر استيراد تصدير منتجات بلدان دول lmeghrib lmghrib lmaghrib dyal dial ديال شنو شحال واش".split(" "));
  function unknownWords(s) { return s.trim().split(" ").filter(w => w.length > 2 && !STOP.has(w) && !Object.values(I).some(re => re.test(" " + w + " "))).length > 0; }

  /* ================================================================ compréhension */
  function understand(q, ctx) {
    const { s } = prep(q), L = detect(q);
    const has = k => I[k].test(s);
    const years = (s.match(/\b(19|20)\d\d\b/g) || []).filter(y => y !== "2024");
    const hsCode = (s.match(/\b(\d{4}|\d{6})\b/g) || []).find(c => !/^(19|20)\d\d$/.test(c) || c.length === 6);
    let cps = concepts(q, s), cs = countries(s);
    const zone = Object.keys(ZN).find(z => ZN[z][4].test(arn(q.toLowerCase())) || ZN[z][4].test(s));
    const useCtx = has("ctx");
    const flow = has("exp") && !has("imp") ? "e" : "i";
    let prod = null;
    if (hsCode && (FL.i[hsCode] || FL.e[hsCode] || Object.keys(FL.i).some(h => h.startsWith(hsCode)))) prod = { hs: hsCode.length === 6 ? hsCode : null, pre: [hsCode], label: null };
    else if (cps.length) prod = { pre: cps[0][1], label: cps[0][2], id: cps[0][0] };
    const ctxUsed = [];
    const global = /maroc|morocco|المغرب|المغريب|lmghrib|lmeghrib|lmaghrib|lmaghreb/.test(s) && !useCtx;
    if (!prod && ctx.hs && !cs.length && !has("suez") && (useCtx || has("rup") || has("alt") || ((has("imp") || has("dep")) && !global && !has("tot") && !unknownWords(s)))) { prod = { hs: ctx.hs, pre: [ctx.hs], label: null }; ctxUsed.push("hs"); }
    if (!cs.length && ctx.partner && (useCtx || (!prod && (has("dep") || has("rup") || has("tot") === false && has("imp"))))) { cs = [ctx.partner]; ctxUsed.push("partner"); }
    let intent;
    const onSim = ctx.r === "simuler" && ctx.rule && !hsCode && !cps.length && !countries(s).length && (useCtx || has("rup") || /expli|explain|اشرح|شرح|fesser|فسر/.test(s));
    if (onSim && !years.length) { intent = "scen_ctx"; ctxUsed.length = 0; ctxUsed.push("rule"); }
    else if (years.length) intent = "unavail_year";
    else if (has("fcst")) intent = "unavail_fcst";
    else if (has("price")) intent = "unavail_price";
    else if (has("qty")) intent = "unavail_qty";
    else if (has("serv")) intent = "unavail_serv";
    else if ((has("greet") || has("help")) && !prod && !cs.length && !zone) intent = "help";
    else if (has("suez") && (has("rup") || !prod)) intent = "suez";
    else if (has("rup") && prod) intent = "prod_rup";
    else if (has("rup") && cs.length) intent = "part_rup";
    else if (has("rup") && ctx.rule) { intent = "scen_ctx"; ctxUsed.push("rule"); }
    else if (useCtx && !prod && !cs.length) intent = "noctx";
    else if (has("alt") && prod) intent = "prod_alt";
    else if (has("alt") && ctx.hs) { prod = { hs: ctx.hs, pre: [ctx.hs] }; ctxUsed.push("hs"); intent = "prod_alt"; }
    else if (zone) intent = "zone";
    else if (has("port")) intent = "ports";
    else if (has("crit") && !prod && !cs.length) intent = "crit";
    else if (prod && cs.length) intent = "prod_part";
    else if (prod) intent = flow === "e" ? "prod_exp" : "prod_sup";
    else if (cs.length) intent = "partner";
    else if (has("tot") || ((has("imp") || has("exp")) && !unknownWords(s))) intent = "total";
    else if (has("crit")) intent = "crit";
    else if (cps.length === 0 && (has("imp") || has("exp")) ) intent = "notfound";
    else if (has("domain") || has("rup") || has("alt") || has("dep") || has("port")) intent = "help";
    else intent = "out";
    return { L, intent, prod, cs, zone, flow, ctxUsed };
  }

  /* ================================================================ formats par langue */
  const nfE = (x, d) => x.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  function money(x, L) {
    if (L === "fr") return F.money(x);
    const a = Math.abs(x), [v, u] = a >= 1e9 ? [x / 1e9, 2] : a >= 1e6 ? [x / 1e6, 1] : [x / 1e3, 0], d = a >= 1e11 || (a >= 1e8 && a < 1e9) ? 0 : 1;
    if (L === "en") return (x < 0 ? "-$" : "$") + nfE(Math.abs(v), u ? d : 0) + ["k", "m", "bn"][u];
    return `<bdi>${nfE(v, u ? d : 0)}</bdi> ${["ألف دولار", "مليون دولار", "مليار دولار"][u]}`;
  }
  const pct = (x, L, d = 1) => L === "fr" ? F.pct(x, d) : (L === "en" ? nfE(x, d) + "%" : `<bdi>${nfE(x, d)}%</bdi>`);
  const num = (x, L) => L === "fr" ? F.n(x) : L === "en" ? nfE(x, 0) : `<bdi>${nfE(x, 0)}</bdi>`;
  const km = (x, L) => L === "fr" ? F.km(x) : L === "en" ? nfE(x, 0) + " km" : `<bdi>${nfE(x, 0)}</bdi> كلم`;
  const TAGS = { obs: ["Observé", "Observed", "معطى ملاحظ", "معطى ملاحظ"], calc: ["Calculé", "Computed", "نتيجة محسوبة", "نتيجة محسوبة"], hyp: ["Hypothèse", "Hypothesis", "افتراضي", "افتراضي"], reco: ["Recommandation", "Recommendation", "توصية", "توصية"] };
  const tg = (t, L) => `<span class="tag ${t}">${TAGS[t][LIX[L]]}</span>`;
  const hsLabel = (hs, L) => { const p = G.prod(hs, "i") || G.prod(hs, "e"); const d = p ? p.d.split(/[;:(]/)[0].trim() : ""; return L === "fr" ? `SH ${hs}${d ? " (" + esc(d) + ")" : ""}` : L === "en" ? `HS ${hs}${d ? " (" + esc(d) + ")" : ""}` : `<bdi>HS ${hs}</bdi>${d ? ` <bdi dir="ltr">(${esc(d)})</bdi>` : ""}`; };
  function pname(prod, L) {
    if (prod.label) return prod.label[L];
    if (prod.hs) return hsLabel(prod.hs, L);
    return { fr: `produits SH ${prod.pre[0]}`, en: `HS ${prod.pre[0]} products`, ar: `منتجات <bdi>HS ${prod.pre[0]}</bdi>`, dj: `السلع ديال <bdi>HS ${prod.pre[0]}</bdi>` }[L];
  }
  const deFr = t => (/^[aeiouyhâéèêîôû]/i.test(t.replace(/<[^>]+>/g, "")) ? "d’" : "de ") + t;
  const ul = rows => `<ul>${rows.map(r => `<li>${r}</li>`).join("")}</ul>`;

  /* ================================================================ textes */
  const OUT = {
    fr: "Je suis spécialisé dans l'analyse géoéconomique du Maroc. Je peux vous aider à explorer les échanges commerciaux, les dépendances et les alternatives d'approvisionnement.",
    en: "I specialise in the geoeconomic analysis of Morocco. I can help you explore trade flows, dependencies and alternative sources of supply.",
    ar: "أنا متخصص في التحليل الجيو-اقتصادي للمغرب. يمكنني مساعدتك في استكشاف المبادلات التجارية والتبعيات وبدائل التموين.",
    dj: "أنا متخصص فالتحليل الجيو-اقتصادي ديال المغرب. نقدر نعاونك تشوف التجارة الخارجية، التبعية والبدائل ديال التموين.",
  };
  const UNAV = {
    year: { fr: "Cette année n'est pas disponible : l'atlas couvre uniquement les échanges de 2024 (BACI).", en: "That year is not available: the atlas only covers 2024 trade (BACI).", ar: "هذه السنة غير متوفرة: يغطي الأطلس مبادلات سنة 2024 فقط (BACI).", dj: "هاد العام ماكاينش: الأطلس كيغطي غير التجارة ديال 2024 (BACI)." },
    fcst: { fr: "Je ne fais pas de prévision : le projet analyse les échanges observés en 2024 et des scénarios hypothétiques de rupture, pas l'avenir.", en: "I do not make forecasts: the project analyses observed 2024 trade and hypothetical disruption scenarios, not the future.", ar: "لا أقدم توقعات: يحلل المشروع مبادلات 2024 الملاحظة وسيناريوهات انقطاع افتراضية، وليس المستقبل.", dj: "ما كنديرش التوقعات: المشروع كيحلل التجارة ديال 2024 وسيناريوهات ديال الانقطاع، ماشي المستقبل." },
    price: { fr: "Les prix ne sont pas disponibles : l'atlas utilise les valeurs commerciales BACI en dollars, sans prix unitaires.", en: "Prices are not available: the atlas uses BACI trade values in US dollars, without unit prices.", ar: "الأسعار غير متوفرة: يعتمد الأطلس على القيم التجارية لـ BACI بالدولار، دون أسعار الوحدة.", dj: "الأثمنة ماكايناش: الأطلس خدام بالقيمة ديال التجارة فـ BACI بالدولار، بلا ثمن الوحدة." },
    qty: { fr: "Les quantités (tonnes) ne sont pas exploitées dans l'atlas : seules les valeurs en dollars sont analysées.", en: "Quantities (tonnes) are not used in the atlas: only US-dollar values are analysed.", ar: "الكميات (بالأطنان) غير مستعملة في الأطلس: تُحلل القيم بالدولار فقط.", dj: "الكميات (بالطن) ماشي مستعملة فالأطلس: كنحللو غير القيمة بالدولار." },
    serv: { fr: "Les services (tourisme, transport…) ne sont pas couverts : BACI ne recense que les échanges de biens.", en: "Services (tourism, transport…) are not covered: BACI only records trade in goods.", ar: "الخدمات (السياحة، النقل…) غير مشمولة: تسجل BACI تجارة السلع فقط.", dj: "الخدمات (السياحة، النقل…) ماداخلاش: BACI فيها غير التجارة ديال السلع." },
  };
  const NOTFOUND = { fr: "Je ne trouve pas ce produit dans les échanges du Maroc en 2024. Essayez un code SH (par exemple 1001) ou un autre nom de produit.", en: "I cannot find this product in Morocco's 2024 trade. Try an HS code (for example 1001) or another product name.", ar: "لم أجد هذا المنتج في مبادلات المغرب لسنة 2024. جرّب رمز النظام المنسق (مثلاً 1001) أو اسماً آخر.", dj: "ما لقيتش هاد السلعة فالتجارة ديال المغرب فـ2024. جرب الكود HS (بحال 1001) ولا سمية أخرى." };
  const CTXN = { fr: "D'après votre sélection actuelle.", en: "Based on your current selection.", ar: "بناءً على اختيارك الحالي.", dj: "على حساب داكشي اللي مختار دابا." };
  const LINK = { explorer: ["Ouvrir dans Explorer", "Open in Explorer", "فتح في المستكشف", "حل فـ Explorer"], simuler: ["Ouvrir la simulation", "Open the simulation", "فتح المحاكاة", "حل المحاكاة"], spatial: ["Ouvrir l'analyse spatiale", "Open spatial analysis", "فتح التحليل المكاني", "حل التحليل المكاني"] };

  function respond(q, ctx) {
    const U = understand(q, ctx), L = U.L, li = LIX[L];
    const out = (h, src, link) => ({ L, h: (U.ctxUsed.length ? `<p class="gai-ctx">${CTXN[L]}</p>` : "") + h, src, link: link ? [LINK[link[0]][li], link[0], link[1]] : null, intent: U.intent });
    const T = (fr, en, ar, dj) => [fr, en, ar, dj][li];

    switch (U.intent) {
      case "out": return out(`<p>${OUT[L]}</p>`, "");
      case "help": return out(T(
        `<p>Bonjour ! Je réponds à partir des données du projet GeoEconomics AI (BACI 2024, analyses Spark et Sedona). Vous pouvez me demander par exemple :</p>${ul(["les fournisseurs d'un produit (thé, blé, gazole…) ;", "la dépendance du Maroc à un pays ;", "l'effet d'une rupture ou d'une perturbation du corridor de Suez ;", "les alternatives d'approvisionnement ;", "les ports proches de Tanger Med."])}`,
        `<p>Hello! I answer from the GeoEconomics AI project data (BACI 2024, Spark and Sedona analyses). You can ask me, for example, about:</p>${ul(["the suppliers of a product (tea, wheat, diesel…);", "Morocco's dependence on a country;", "the impact of a supply disruption or of the Suez corridor;", "alternative sources of supply;", "ports near Tanger Med."])}`,
        `<p>مرحباً! أجيب انطلاقاً من بيانات مشروع GeoEconomics AI (BACI 2024، تحليلات Spark وSedona). يمكنك أن تسألني مثلاً عن:</p>${ul(["موردي منتج معيّن (الشاي، القمح، الغازوال…)؛", "تبعية المغرب لبلد ما؛", "أثر انقطاع التموين أو اضطراب ممر السويس؛", "بدائل التموين؛", "الموانئ القريبة من طنجة المتوسط."])}`,
        `<p>مرحبا! كنجاوب من المعطيات ديال المشروع GeoEconomics AI (BACI 2024، التحليلات ديال Spark وSedona). تقدر تسولني مثلاً على:</p>${ul(["منين كيجيب المغرب شي سلعة (أتاي، القمح، المازوط…)؛", "شحال المغرب معول على شي بلاد؛", "شنو يوقع إلا تحبس التموين ولا تقطع الطريق ديال السويس؛", "البدائل ديال التموين؛", "المراسي اللي قراب لطنجة المتوسط."])}`), "");
      case "unavail_year": case "unavail_fcst": case "unavail_price": case "unavail_qty": case "unavail_serv":
        return out(`<p>${UNAV[U.intent.slice(8)][L]}</p>`, "");
      case "notfound": return out(`<p>${NOTFOUND[L]}</p>`, "");
      case "noctx": return out(`<p>${T("Aucun produit ni pays n'est sélectionné pour le moment. Choisissez-en un dans Explorer, ou nommez-le dans votre question.", "No product or country is currently selected. Pick one in Explore, or name it in your question.", "لا يوجد أي منتج أو بلد محدد حالياً. اختر واحداً في المستكشف أو اذكره في سؤالك.", "حتى سلعة ولا بلاد ما مختارة دابا. ختار وحدة فـ Explorer ولا سميها فالسؤال ديالك.")}</p>`, "");
    }

    if (U.intent === "prod_sup" || U.intent === "prod_exp") {
      const fl = U.intent === "prod_exp" ? "e" : "i", A = U.prod.hs ? aggHs(U.prod.hs, fl) : aggConcept(U.prod.pre, fl);
      if (!A.tot) return out(`<p>${NOTFOUND[L]}</p>`, "");
      const pn = pname(U.prod, L), top = A.top.slice(0, 5), d = top[0];
      const list = ul(top.map(r => `${esc(cname(r[0], L)).replace(/&amp;/g, "&")} : ${money(r[1], L)} (${pct(r[2], L)})`.replace(" : ", L === "ar" || L === "dj" ? " : " : " : ")));
      const conc = d[2] >= 50;
      const pr = fl === "i" ? (U.prod.hs ? (PR[U.prod.hs] ? [PR[U.prod.hs]] : []) : A.hs.map(h => PR[h]).filter(Boolean)) : [];
      const nP = A.hs.length;
      const body = fl === "i" ? T(
        `<p>En 2024, le Maroc a importé <b>${money(A.tot, L)}</b> ${deFr(pn)}${nP > 1 ? ` (${nP} produits SH6)` : ""}, auprès de ${A.n} fournisseur${A.n > 1 ? "s" : ""}. ${tg("obs", L)}</p>${list}<p>${conc ? `L'approvisionnement est concentré : ${esc(cname(d[0], L))} fournit ${d[2] >= 90 ? "presque tout le volume importé" : "plus de la moitié de la valeur"}.` : "Aucun fournisseur ne dépasse la moitié de la valeur : l'approvisionnement est diversifié."}${pr.length ? ` ${pr.length} produit${pr.length > 1 ? "s" : ""} de ce groupe figure${pr.length > 1 ? "nt" : ""} parmi les 511 produits prioritaires.` : ""}</p>`,
        `<p>In 2024 Morocco imported <b>${money(A.tot, L)}</b> of ${pn}${nP > 1 ? ` (${nP} HS6 products)` : ""} from ${A.n} supplier${A.n > 1 ? "s" : ""}. ${tg("obs", L)}</p>${list}<p>${conc ? `Supply is concentrated: ${esc(cname(d[0], L))} provides ${d[2] >= 90 ? "almost all of it" : "more than half of the value"}.` : "No supplier accounts for more than half of the value: supply is diversified."}${pr.length ? ` ${pr.length} product${pr.length > 1 ? "s" : ""} in this group ${pr.length > 1 ? "are" : "is"} among the 511 priority products.` : ""}</p>`,
        `<p>في سنة 2024، استورد المغرب ما قيمته <b>${money(A.tot, L)}</b> من ${pn}${nP > 1 ? ` (<bdi>${nP}</bdi> منتجات بالنظام المنسق)` : ""}، من ${num(A.n, L)} مورداً. ${tg("obs", L)}</p>${list}<p>${conc ? `التموين مركّز: ${esc(cname(d[0], L))} ${d[2] >= 90 ? "يوفر تقريباً كل الواردات" : "يوفر أكثر من نصف القيمة"}.` : "لا يتجاوز أي مورد نصف القيمة: التموين متنوع."}${pr.length ? ` يندرج <bdi>${pr.length}</bdi> من هذه المنتجات ضمن المنتجات الأولوية الـ<bdi>511</bdi>.` : ""}</p>`,
        `<p>فـ2024، المغرب ستورد <b>${money(A.tot, L)}</b> ديال ${pn}${nP > 1 ? ` (<bdi>${nP}</bdi> ديال المنتوجات)` : ""}، من عند ${num(A.n, L)} ديال البلدان. ${tg("obs", L)}</p>${list}<p>${conc ? `التموين مجموع فبلاد وحدة: ${esc(cname(d[0], L))} ${d[2] >= 90 ? "كتجيب تقريباً كلشي" : "كتجيب كثر من النص"}.` : "حتى بلاد ما كتفوت النص: التموين متنوع."}${pr.length ? ` <bdi>${pr.length}</bdi> من هاد السلع داخلين فـ<bdi>511</bdi> ديال المنتوجات الأولوية.` : ""}</p>`)
        : T(`<p>En 2024, le Maroc a exporté <b>${money(A.tot, L)}</b> ${deFr(pn)} vers ${A.n} pays. ${tg("obs", L)}</p>${list}`,
          `<p>In 2024 Morocco exported <b>${money(A.tot, L)}</b> of ${pn} to ${A.n} countries. ${tg("obs", L)}</p>${list}`,
          `<p>في سنة 2024، صدّر المغرب ما قيمته <b>${money(A.tot, L)}</b> من ${pn} نحو ${num(A.n, L)} بلداً. ${tg("obs", L)}</p>${list}`,
          `<p>فـ2024، المغرب صدّر <b>${money(A.tot, L)}</b> ديال ${pn} لـ${num(A.n, L)} ديال البلدان. ${tg("obs", L)}</p>${list}`);
      const hsl = U.prod.hs || (pr[0] && pr[0].hs) || A.hs.sort((a, b) => ((G.prod(b, fl) || {}).v || 0) - ((G.prod(a, fl) || {}).v || 0))[0];
      return out(body, "partner_product_shares (notebook 07)", ["explorer", { hs: hsl, flow: fl === "e" ? "e" : null }]);
    }

    if (U.intent === "prod_part") {
      const k = U.cs[0], A = U.prod.hs ? aggHs(U.prod.hs, U.flow) : aggConcept(U.prod.pre, U.flow), r = A.top.find(x => x[0] === k), pn = pname(U.prod, L), cn = esc(cname(k, L));
      if (!r) return out(T(`<p>Aucun flux ${deFr(pn)} avec ${cn} n'est enregistré en 2024. ${tg("obs", L)}</p>`, `<p>No ${pn} trade with ${cn} is recorded in 2024. ${tg("obs", L)}</p>`, `<p>لا توجد أي مبادلات من ${pn} مع ${cn} مسجلة في 2024. ${tg("obs", L)}</p>`, `<p>ما كاين حتى تبادل ديال ${pn} مع ${cn} فـ2024. ${tg("obs", L)}</p>`), "partner_product_shares (notebook 07)");
      const rk = A.top.indexOf(r) + 1;
      return out(T(`<p>${cn} : <b>${money(r[1], L)}</b> ${deFr(pn)} en 2024, soit ${pct(r[2], L)} du total (rang ${rk} sur ${A.n}). ${tg("obs", L)}</p>`,
        `<p>${cn}: <b>${money(r[1], L)}</b> of ${pn} in 2024, i.e. ${pct(r[2], L)} of the total (rank ${rk} of ${A.n}). ${tg("obs", L)}</p>`,
        `<p>${cn}: <b>${money(r[1], L)}</b> من ${pn} في 2024، أي ${pct(r[2], L)} من المجموع (المرتبة <bdi>${rk}</bdi> من <bdi>${A.n}</bdi>). ${tg("obs", L)}</p>`,
        `<p>${cn}: <b>${money(r[1], L)}</b> ديال ${pn} فـ2024، يعني ${pct(r[2], L)} من المجموع (الرتبة <bdi>${rk}</bdi> من <bdi>${A.n}</bdi>). ${tg("obs", L)}</p>`), "partner_product_shares (notebook 07)", ["explorer", { hs: U.prod.hs || A.hs[0], partner: k, mode: "table" }]);
    }

    if (U.intent === "prod_rup" || U.intent === "prod_alt") {
      const hsl = U.prod.hs ? [U.prod.hs] : aggConcept(U.prod.pre, "i").hs, p = prioOf(hsl), pn = pname(U.prod, L);
      if (!p) return out(T(`<p>${pn} ne fait pas partie des 511 produits prioritaires : aucune simulation de rupture ni liste d'alternatives n'a été calculée pour ce produit.</p>`,
        `<p>${pn} is not among the 511 priority products: no disruption simulation or list of alternatives was computed for it.</p>`,
        `<p>${pn} ليس ضمن المنتجات الأولوية الـ<bdi>511</bdi>: لم تُحسب له أي محاكاة انقطاع أو قائمة بدائل.</p>`,
        `<p>${pn} ماشي من <bdi>511</bdi> ديال المنتوجات الأولوية: ما تحسبات ليه حتى محاكاة ولا لائحة ديال البدائل.</p>`), "product_risk_scores.csv");
      const sub = hsl.length > 1 ? T(`<p class="gai-ctx">Produit simulé : ${hsLabel(p.hs, L)}, le plus important du groupe.</p>`, `<p class="gai-ctx">Simulated product: ${hsLabel(p.hs, L)}, the largest in the group.</p>`, `<p class="gai-ctx">المنتج المحاكى: ${hsLabel(p.hs, L)}، الأكبر في المجموعة.</p>`, `<p class="gai-ctx">السلعة اللي تحاكات: ${hsLabel(p.hs, L)}، الكبيرة فالمجموعة.</p>`) : "";
      const dn = esc(cname(p.dk, L));
      if (U.intent === "prod_rup") {
        const [lost, sb, gap, cov] = p.s5;
        return out(sub + T(`<p>Scénario ${tg("hyp", L)} : rupture totale des livraisons du fournisseur dominant (${dn}), avec une capacité mobilisable α = 10 %.</p>${ul([`Approvisionnement touché : <b>${money(lost, L)}</b>`, `Substitution potentielle : ${money(sb, L)} (couverture ${pct(cov, L)})`, `Déficit résiduel : <b>${money(gap, L)}</b>`])}<p>Il s'agit d'un scénario hypothétique, pas d'une prévision.</p>`,
          `<p>Scenario ${tg("hyp", L)}: complete loss of deliveries from the dominant supplier (${dn}), with a mobilisable capacity α = 10%.</p>${ul([`Supply affected: <b>${money(lost, L)}</b>`, `Potential substitution: ${money(sb, L)} (coverage ${pct(cov, L)})`, `Residual shortfall: <b>${money(gap, L)}</b>`])}<p>This is a hypothetical scenario, not a forecast.</p>`,
          `<p>سيناريو ${tg("hyp", L)}: انقطاع كامل لإمدادات المورد المهيمن (${dn})، مع قدرة قابلة للتعبئة α = <bdi>10%</bdi>.</p>${ul([`التموين المتأثر: <b>${money(lost, L)}</b>`, `التعويض المحتمل: ${money(sb, L)} (تغطية ${pct(cov, L)})`, `العجز المتبقي: <b>${money(gap, L)}</b>`])}<p>هذا سيناريو افتراضي وليس توقعاً.</p>`,
          `<p>سيناريو ${tg("hyp", L)}: إلا حبسات ${dn} (المورد الكبير) كاع الإرساليات، مع قدرة ديال التعويض α = <bdi>10%</bdi>:</p>${ul([`التموين اللي غادي يتأثر: <b>${money(lost, L)}</b>`, `اللي يقدر يتعوض: ${money(sb, L)} (تغطية ${pct(cov, L)})`, `اللي غادي يبقى خاصنا: <b>${money(gap, L)}</b>`])}<p>هادا سيناريو افتراضي، ماشي توقع.</p>`), "crisis_product_results.csv (notebook 11)", ["simuler", { hs: p.hs, rule: "dominant" }]);
      }
      const al = (D.alts[p.hs] || []).slice(0, 3);
      if (!al.length) return out(sub + T("<p>Aucune alternative classée avec un score complet n'est disponible pour ce produit.</p>", "<p>No ranked alternative with a complete score is available for this product.</p>", "<p>لا يوجد بديل مصنف بنقطة كاملة لهذا المنتج.</p>", "<p>ما كاين حتى بديل مصنف بنقطة كاملة لهاد السلعة.</p>"), "alternative_supplier_shortlist.csv");
      const rows = al.map(a => T(`${a.rk}. ${esc(cname(a.k, L))} : exportations observées vers d'autres marchés ${money(a.tx, L)}, distance ${km(a.km, L)}`,
        `${a.rk}. ${esc(cname(a.k, L))}: observed exports to other markets ${money(a.tx, L)}, distance ${km(a.km, L)}`,
        `<bdi>${a.rk}</bdi>. ${esc(cname(a.k, L))}: صادرات ملاحظة نحو أسواق أخرى ${money(a.tx, L)}، المسافة ${km(a.km, L)}`,
        `<bdi>${a.rk}</bdi>. ${esc(cname(a.k, L))}: كيصدر لأسواق أخرى ${money(a.tx, L)}، البعد ${km(a.km, L)}`));
      return out(sub + T(`<p>Alternatives classées pour remplacer ${dn} ${tg("calc", L)} :</p>${ul(rows)}<p>Les exportations observées ne garantissent pas une capacité supplémentaire disponible pour le Maroc.</p>`,
        `<p>Ranked alternatives to replace ${dn} ${tg("calc", L)}:</p>${ul(rows)}<p>Observed exports do not guarantee extra capacity available to Morocco.</p>`,
        `<p>البدائل المصنفة لتعويض ${dn} ${tg("calc", L)}:</p>${ul(rows)}<p>الصادرات الملاحظة لا تضمن توفر قدرة إضافية للمغرب.</p>`,
        `<p>البدائل المصنفة باش نعوضو ${dn} ${tg("calc", L)}:</p>${ul(rows)}<p>الصادرات اللي كاينة ما كتضمنش بلي غادي تكون قدرة زايدة للمغرب.</p>`), "alternative_supplier_shortlist.csv (notebook 08)", ["simuler", { hs: p.hs, rule: "dominant", step: 3 }]);
    }

    if (U.intent === "partner" || U.intent === "part_rup") {
      const k = U.cs[0], p = P[k]; const cn = esc(cname(k, L));
      if (!p) return out(T(`<p>Aucun échange avec ${cn} n'est enregistré en 2024.</p>`, `<p>No trade with ${cn} is recorded in 2024.</p>`, `<p>لا توجد مبادلات مسجلة مع ${cn} في 2024.</p>`, `<p>ما كاين حتى تبادل مع ${cn} فـ2024.</p>`), "case_trade_partners.csv");
      if (U.intent === "part_rup") {
        const sc = { ESP: "S1_spain", CHN: "S2_china", USA: "S3_usa" }[k], s = sc && D.scen.find(x => x.id === sc);
        if (s) return out(T(`<p>Scénario ${tg("hyp", L)} : arrêt total des livraisons de ${cn} sur les produits prioritaires (α = 10 %).</p>${ul([`${s.affected} produits touchés, <b>${money(s.lost, L)}</b> d'approvisionnement perdu`, `Substitution potentielle : ${money(s.sub, L)} (couverture ${pct(s.cov, L)})`, `Déficit résiduel : <b>${money(s.gap, L)}</b>`])}`,
          `<p>Scenario ${tg("hyp", L)}: complete halt of deliveries from ${cn} on priority products (α = 10%).</p>${ul([`${s.affected} products affected, <b>${money(s.lost, L)}</b> of supply lost`, `Potential substitution: ${money(s.sub, L)} (coverage ${pct(s.cov, L)})`, `Residual shortfall: <b>${money(s.gap, L)}</b>`])}`,
          `<p>سيناريو ${tg("hyp", L)}: توقف كامل لإمدادات ${cn} من المنتجات الأولوية (α = <bdi>10%</bdi>).</p>${ul([`<bdi>${s.affected}</bdi> منتجاً متأثراً، و<b>${money(s.lost, L)}</b> من التموين المفقود`, `التعويض المحتمل: ${money(s.sub, L)} (تغطية ${pct(s.cov, L)})`, `العجز المتبقي: <b>${money(s.gap, L)}</b>`])}`,
          `<p>سيناريو ${tg("hyp", L)}: إلا ${cn} حبسات كاع الإرساليات ديال السلع الأولوية (α = <bdi>10%</bdi>):</p>${ul([`<bdi>${s.affected}</bdi> ديال السلع غادي تتأثر، و<b>${money(s.lost, L)}</b> ديال التموين غادي يضيع`, `اللي يقدر يتعوض: ${money(s.sub, L)} (تغطية ${pct(s.cov, L)})`, `اللي غادي يبقى خاصنا: <b>${money(s.gap, L)}</b>`])}`), "crisis_scenario_summary.csv (notebook 11)", ["simuler", { scope: "portfolio", rule: "c:" + k, d: "1.0", a: 0.1 }]);
        if (p.dom && p.cov != null) return out(T(`<p>Dans le choc systémique S5 ${tg("hyp", L)}, la perte des produits dont ${cn} est le fournisseur dominant (${p.dom} produits, ${money(p.expo, L)}) serait substituable à ${pct(p.cov, L)} ; déficit résiduel ${money(p.gap, L)}.</p>`,
          `<p>In systemic shock S5 ${tg("hyp", L)}, losing the products for which ${cn} is the dominant supplier (${p.dom} products, ${money(p.expo, L)}) would be ${pct(p.cov, L)} substitutable; residual shortfall ${money(p.gap, L)}.</p>`,
          `<p>في الصدمة الشاملة S5 ${tg("hyp", L)}، يمكن تعويض ${pct(p.cov, L)} من خسارة المنتجات التي يهيمن عليها ${cn} (<bdi>${p.dom}</bdi> منتجاً، ${money(p.expo, L)})؛ العجز المتبقي ${money(p.gap, L)}.</p>`,
          `<p>فالصدمة الشاملة S5 ${tg("hyp", L)}، إلا ضاعو السلع اللي ${cn} هي المورد الكبير ديالها (<bdi>${p.dom}</bdi> سلعة، ${money(p.expo, L)})، نقدرو نعوضو ${pct(p.cov, L)}؛ ويبقى خاصنا ${money(p.gap, L)}.</p>`), "supplier_recommendations.csv (notebook 12)", ["explorer", { partner: k }]);
      }
      return out(T(`<p><b>${cn}</b> ${tg("obs", L)}</p>${ul([`Importations du Maroc : <b>${money(p.imp, L)}</b> (${pct(p.sh, L)} du total)`, `Exportations du Maroc : ${money(p.exp, L)} (${pct(p.esh, L)})`, p.dom ? `Fournisseur dominant de ${p.dom} des 511 produits prioritaires, pour ${money(p.expo, L)} d'exposition ${tg("calc", L)}` : "Fournisseur dominant d'aucun produit prioritaire"])}`,
        `<p><b>${cn}</b> ${tg("obs", L)}</p>${ul([`Moroccan imports: <b>${money(p.imp, L)}</b> (${pct(p.sh, L)} of the total)`, `Moroccan exports: ${money(p.exp, L)} (${pct(p.esh, L)})`, p.dom ? `Dominant supplier of ${p.dom} of the 511 priority products, ${money(p.expo, L)} of exposure ${tg("calc", L)}` : "Not the dominant supplier of any priority product"])}`,
        `<p><b>${cn}</b> ${tg("obs", L)}</p>${ul([`واردات المغرب: <b>${money(p.imp, L)}</b> (${pct(p.sh, L)} من المجموع)`, `صادرات المغرب: ${money(p.exp, L)} (${pct(p.esh, L)})`, p.dom ? `المورد المهيمن لـ<bdi>${p.dom}</bdi> من المنتجات الأولوية الـ<bdi>511</bdi>، بتعرض قدره ${money(p.expo, L)} ${tg("calc", L)}` : "ليس المورد المهيمن لأي منتج أولوي"])}`,
        `<p><b>${cn}</b> ${tg("obs", L)}</p>${ul([`المغرب ستورد منها: <b>${money(p.imp, L)}</b> (${pct(p.sh, L)} من المجموع)`, `المغرب صدّر ليها: ${money(p.exp, L)} (${pct(p.esh, L)})`, p.dom ? `هي المورد الكبير ديال <bdi>${p.dom}</bdi> من <bdi>511</bdi> ديال السلع الأولوية، بـ${money(p.expo, L)} ${tg("calc", L)}` : "ماشي المورد الكبير ديال حتى سلعة أولوية"])}`), "case_trade_partners.csv, supplier_recommendations.csv", ["explorer", { partner: k }]);
    }

    if (U.intent === "suez") {
      const s = D.scen.find(x => x.id === "S4_red_sea");
      return out(T(`<p>Scénario ${tg("hyp", L)} : perte de 50 % des livraisons des fournisseurs situés au-delà du corridor mer Rouge–Suez (α = 10 %).</p>${ul([`${s.affected} produits prioritaires touchés, <b>${money(s.lost, L)}</b> perdus`, `Substitution potentielle : ${money(s.sub, L)} (couverture ${pct(s.cov, L)})`, `Déficit résiduel : <b>${money(s.gap, L)}</b>`])}`,
        `<p>Scenario ${tg("hyp", L)}: loss of 50% of deliveries from suppliers beyond the Red Sea–Suez corridor (α = 10%).</p>${ul([`${s.affected} priority products affected, <b>${money(s.lost, L)}</b> lost`, `Potential substitution: ${money(s.sub, L)} (coverage ${pct(s.cov, L)})`, `Residual shortfall: <b>${money(s.gap, L)}</b>`])}`,
        `<p>سيناريو ${tg("hyp", L)}: فقدان <bdi>50%</bdi> من إمدادات الموردين الواقعين خلف ممر البحر الأحمر–السويس (α = <bdi>10%</bdi>).</p>${ul([`<bdi>${s.affected}</bdi> منتجاً أولوياً متأثراً، و<b>${money(s.lost, L)}</b> مفقودة`, `التعويض المحتمل: ${money(s.sub, L)} (تغطية ${pct(s.cov, L)})`, `العجز المتبقي: <b>${money(s.gap, L)}</b>`])}`,
        `<p>سيناريو ${tg("hyp", L)}: إلا ضاع <bdi>50%</bdi> من الإرساليات ديال البلدان اللي ورا البحر الأحمر والسويس (α = <bdi>10%</bdi>):</p>${ul([`<bdi>${s.affected}</bdi> ديال السلع الأولوية غادي تتأثر، و<b>${money(s.lost, L)}</b> غادي تضيع`, `اللي يقدر يتعوض: ${money(s.sub, L)} (تغطية ${pct(s.cov, L)})`, `اللي غادي يبقى خاصنا: <b>${money(s.gap, L)}</b>`])}`), "crisis_scenario_summary.csv (notebook 11)", ["simuler", { scope: "portfolio", rule: "suez", d: "0.5", a: 0.1 }]);
    }

    if (U.intent === "scen_ctx") {
      const S = window.SIM, key = `${ctx.rule}|${ctx.d || (ctx.rule === "suez" ? "0.5" : "1.0")}|${+(ctx.a || 0.1)}`, g = S && S.grid[key];
      if (!g) return out(T("<p>Ouvrez l'espace Simuler pour que je puisse lire le scénario sélectionné.</p>", "<p>Open the Simulate space so I can read the selected scenario.</p>", "<p>افتح فضاء المحاكاة لأتمكن من قراءة السيناريو المختار.</p>", "<p>حل الفضاء ديال المحاكاة باش نقرا السيناريو اللي مختار.</p>"), "");
      const rk = ctx.rule, rn = rk === "dominant" ? T("perte du fournisseur dominant", "loss of the dominant supplier", "فقدان المورد المهيمن", "ضياع المورد الكبير") : rk === "suez" ? T("perturbation du corridor mer Rouge–Suez", "Red Sea–Suez corridor disruption", "اضطراب ممر البحر الأحمر–السويس", "مشكل فالطريق ديال البحر الأحمر والسويس") : T("rupture des livraisons de ", "halt of deliveries from ", "توقف إمدادات ", "حبس الإرساليات ديال ") + esc(cname(rk.slice(2), L));
      const r = ctx.scope !== "portfolio" && ctx.hs ? g.p[ctx.hs] : null, lost = r ? r[0] : g.lost, sb = r ? r[1] : g.sub, gap = lost - sb, cov = lost ? 100 * sb / lost : 0;
      return out(T(`<p>Scénario sélectionné : ${rn}${r ? ", " + hsLabel(ctx.hs, L) : ", portefeuille des 511 produits"} ${tg("hyp", L)} (d = ${pct(100 * key.split("|")[1], L, 0)}, α = ${pct(100 * key.split("|")[2], L, 0)}) :</p>`, `<p>Selected scenario: ${rn}${r ? ", " + hsLabel(ctx.hs, L) : ", portfolio of 511 products"} ${tg("hyp", L)} (d = ${pct(100 * key.split("|")[1], L, 0)}, α = ${pct(100 * key.split("|")[2], L, 0)}):</p>`, `<p>السيناريو المختار: ${rn}${r ? "، " + hsLabel(ctx.hs, L) : "، محفظة المنتجات الأولوية"} ${tg("hyp", L)} (d = ${pct(100 * key.split("|")[1], L, 0)}، α = ${pct(100 * key.split("|")[2], L, 0)}):</p>`, `<p>السيناريو اللي مختار: ${rn}${r ? "، " + hsLabel(ctx.hs, L) : "، كاع السلع الأولوية"} ${tg("hyp", L)} (d = ${pct(100 * key.split("|")[1], L, 0)}، α = ${pct(100 * key.split("|")[2], L, 0)}):</p>`)
        + ul(T([`Touché : <b>${money(lost, L)}</b>`, `Substituable : ${money(sb, L)} (${pct(cov, L)})`, `Déficit : <b>${money(gap, L)}</b>`], [`Affected: <b>${money(lost, L)}</b>`, `Substitutable: ${money(sb, L)} (${pct(cov, L)})`, `Shortfall: <b>${money(gap, L)}</b>`], [`المتأثر: <b>${money(lost, L)}</b>`, `القابل للتعويض: ${money(sb, L)} (${pct(cov, L)})`, `العجز: <b>${money(gap, L)}</b>`], [`المتأثر: <b>${money(lost, L)}</b>`, `اللي يتعوض: ${money(sb, L)} (${pct(cov, L)})`, `الخصاص: <b>${money(gap, L)}</b>`])), "sim.js (moteur du notebook 11)");
    }

    if (U.intent === "crit") {
      const rows = D.prio.slice(0, 5).map(p => T(`${hsLabel(p.hs, L)} : ${esc(cname(p.dk, L))} ${pct(p.cr1, L)}, score ${F.n(p.sc, 1)}`, `${hsLabel(p.hs, L)}: ${esc(cname(p.dk, L))} ${pct(p.cr1, L)}, score ${nfE(p.sc, 1)}`, `${hsLabel(p.hs, L)}: ${esc(cname(p.dk, L))} ${pct(p.cr1, L)}، النقطة <bdi>${nfE(p.sc, 1)}</bdi>`, `${hsLabel(p.hs, L)}: ${esc(cname(p.dk, L))} ${pct(p.cr1, L)}، النقطة <bdi>${nfE(p.sc, 1)}</bdi>`));
      return out(T(`<p>Produits au score de criticité le plus élevé ${tg("calc", L)} :</p>${ul(rows)}<p>${K.crit_n} produits sont classés critiques, pour ${money(K.crit_expo, L)} d'exposition.</p>`,
        `<p>Products with the highest criticality score ${tg("calc", L)}:</p>${ul(rows)}<p>${K.crit_n} products are classified as critical, with ${money(K.crit_expo, L)} of exposure.</p>`,
        `<p>المنتجات ذات أعلى درجة حرجية ${tg("calc", L)}:</p>${ul(rows)}<p>صُنّف <bdi>${K.crit_n}</bdi> منتجاً حرجاً، بتعرض قدره ${money(K.crit_expo, L)}.</p>`,
        `<p>السلع اللي فيها أكبر خطر ${tg("calc", L)}:</p>${ul(rows)}<p><bdi>${K.crit_n}</bdi> ديال السلع مصنفين حرجين، بـ${money(K.crit_expo, L)}.</p>`), "product_risk_scores.csv (notebook 12)", ["explorer", { mode: "table", prio: 1 }]);
    }

    if (U.intent === "zone") {
      const z = D.zones.find(x => x.id === U.zone), zn = ZN[U.zone][li], ids = D.spatial.zp[U.zone] || [];
      const terr = {}; ids.forEach(i => { const k = window.GEO.ports[i][3]; if (k) terr[k] = (terr[k] || 0) + 1; });
      const tl = Object.entries(terr).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${esc(cname(k, L))} (${num(v, L)})`).join(L === "ar" || L === "dj" ? "، " : ", ");
      return out(T(`<p>${zn} : <b>${ids.length} ports</b> dans la fenêtre de requête Sedona (Range Query) ${tg("calc", L)}. Principaux territoires : ${tl}.</p>`,
        `<p>${zn}: <b>${ids.length} ports</b> inside the Sedona query window (Range Query) ${tg("calc", L)}. Main territories: ${tl}.</p>`,
        `<p>${zn}: <b><bdi>${ids.length}</bdi> ميناءً</b> داخل نافذة استعلام Sedona ${tg("calc", L)}. أهم الأقاليم: ${tl}.</p>`,
        `<p>${zn}: <b><bdi>${ids.length}</bdi> ديال المراسي</b> وسط النافذة ديال Sedona ${tg("calc", L)}. أهم البلدان: ${tl}.</p>`), "range_query_strategic_zone_ports.csv (notebook 09)", ["spatial", { a: "zones", zone: z.id }]);
    }

    if (U.intent === "ports") {
      const r = D.spatial.radius, k0 = D.spatial.knn[0];
      const rows = r.map(x => T(`${x.n} ports étrangers à moins de ${km(x.r, L)} (${x.terr} territoires)`, `${x.n} foreign ports within ${km(x.r, L)} (${x.terr} territories)`, `<bdi>${x.n}</bdi> ميناءً أجنبياً على أقل من ${km(x.r, L)} (<bdi>${x.terr}</bdi> أقاليم)`, `<bdi>${x.n}</bdi> ديال المراسي البرانية فأقل من ${km(x.r, L)} (<bdi>${x.terr}</bdi> ديال البلدان)`));
      return out(T(`<p>Autour de Tanger Med (requête de distance Sedona) ${tg("calc", L)} :</p>${ul(rows)}<p>Port le plus proche : ${esc(k0.n)}, à ${km(k0.km, L)}. Distances à vol d'oiseau, pas de navigation.</p>`,
        `<p>Around Tanger Med (Sedona distance query) ${tg("calc", L)}:</p>${ul(rows)}<p>Nearest port: ${esc(k0.n)}, ${km(k0.km, L)} away. Straight-line distances, not sailing distances.</p>`,
        `<p>حول ميناء طنجة المتوسط (استعلام المسافة في Sedona) ${tg("calc", L)}:</p>${ul(rows)}<p>أقرب ميناء: <bdi>${esc(k0.n)}</bdi> على بعد ${km(k0.km, L)}. المسافات مستقيمة وليست مسافات ملاحة.</p>`,
        `<p>حدا طنجة المتوسط (Sedona) ${tg("calc", L)}:</p>${ul(rows)}<p>أقرب مرسى: <bdi>${esc(k0.n)}</bdi> على ${km(k0.km, L)}. المسافة نيشان، ماشي ديال البحر.</p>`), "distance_query_radius_counts.csv, knn_reference_port.csv (notebook 09)", ["spatial", { a: "radius", r: 1000 }]);
    }

    /* total */
    const tp = D.partners.filter(p => p.k !== "MAR").slice(0, 3).map(p => `${esc(cname(p.k, L))} (${pct(p.sh, L)})`).join(L === "ar" || L === "dj" ? "، " : ", ");
    return out(T(`<p>Commerce extérieur du Maroc en 2024 ${tg("obs", L)} :</p>${ul([`Importations : <b>${money(K.imp, L)}</b> (${F.n(K.hs6)} produits, ${K.suppliers} fournisseurs)`, `Exportations : <b>${money(K.exp, L)}</b>`, `Solde : ${money(K.bal, L)}`, `Premiers fournisseurs : ${tp}`])}`,
      `<p>Morocco's foreign trade in 2024 ${tg("obs", L)}:</p>${ul([`Imports: <b>${money(K.imp, L)}</b> (${nfE(K.hs6, 0)} products, ${K.suppliers} suppliers)`, `Exports: <b>${money(K.exp, L)}</b>`, `Balance: ${money(K.bal, L)}`, `Main suppliers: ${tp}`])}`,
      `<p>التجارة الخارجية للمغرب سنة 2024 ${tg("obs", L)}:</p>${ul([`الواردات: <b>${money(K.imp, L)}</b> (<bdi>${nfE(K.hs6, 0)}</bdi> منتجاً، <bdi>${K.suppliers}</bdi> مورداً)`, `الصادرات: <b>${money(K.exp, L)}</b>`, `الميزان: ${money(K.bal, L)}`, `أهم الموردين: ${tp}`])}`,
      `<p>التجارة الخارجية ديال المغرب فـ2024 ${tg("obs", L)}:</p>${ul([`الواردات: <b>${money(K.imp, L)}</b> (<bdi>${nfE(K.hs6, 0)}</bdi> سلعة، <bdi>${K.suppliers}</bdi> بلاد)`, `الصادرات: <b>${money(K.exp, L)}</b>`, `الميزان: ${money(K.bal, L)}`, `أكبر الموردين: ${tp}`])}`), "case_trade_partners.csv (notebook 06)", ["explorer", {}]);
  }

  /* ================================================================ widget */
  const ICON = `<svg viewBox="0 0 32 32" aria-hidden="true"><path d="M16 4.5a11.5 11.5 0 0 1 10.2 16.8l1.6 5.2-5.3-1.5A11.5 11.5 0 1 1 16 4.5z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><ellipse cx="16" cy="16" rx="4.4" ry="9" fill="none" stroke="currentColor" stroke-width="1.3"/><path d="M7.2 13h17.6M7.2 19h17.6" stroke="currentColor" stroke-width="1.3"/><circle cx="24.6" cy="7.6" r="2.6" fill="#7EE0C3"/></svg>`;
  const SS = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* stockage indisponible */ } } };
  let hist = SS.get("gai-hist") || [], root, panel, log, open = false;

  function ctxNow() {
    const { r, params: p } = G.parse();
    return { r, hs: p.hs && (G.PI[p.hs] || G.PE[p.hs]) ? p.hs : null, partner: p.partner && P[p.partner] ? p.partner : null, rule: r === "simuler" ? (p.rule || (p.hs ? "dominant" : null)) : null, d: p.d, a: p.a, scope: p.scope, zone: p.zone };
  }
  function ctxLabel(c) {
    if (c.r === "simuler" && c.rule) return `Scénario : ${c.rule === "dominant" ? "fournisseur dominant" : c.rule === "suez" ? "corridor mer Rouge–Suez" : "rupture " + G.name(c.rule.slice(2))}${c.hs && c.scope !== "portfolio" ? " · SH " + c.hs : ""}`;
    if (c.hs) { const p = G.prod(c.hs, "i") || G.prod(c.hs, "e"); return `Produit : SH ${c.hs}${p ? " · " + p.d.split(/[;:(]/)[0].trim().slice(0, 34) : ""}`; }
    if (c.partner) return `Pays : ${G.name(c.partner)}`;
    return "";
  }
  /* suggestions contextuelles, dans la langue de la dernière question (français par défaut) */
  const SUG = {
    hs: { fr: ["Qui fournit ce produit ?", "Que se passe-t-il en cas de rupture de ce produit ?", "Quelles alternatives pour ce produit ?"], en: ["Who supplies this product?", "What happens if supply of this product is cut off?", "What are the alternatives for this product?"],
      ar: ["من يورد هذا المنتج؟", "ماذا يحدث في حال انقطاع هذا المنتج؟", "ما هي بدائل هذا المنتج؟"], dj: ["منين كنجيبو هاد المنتوج؟", "شنو يوقع إلا تحبس هاد المنتوج؟", "شنو هوما البدائل ديال هاد المنتوج؟"] },
    partner: { fr: k => [`Quelle est la dépendance du Maroc à ${G.name(k)} ?`, `Que se passe-t-il si ${G.name(k)} arrête ses livraisons ?`], en: k => [`How dependent is Morocco on ${cname(k, "en")}?`, `What happens if ${cname(k, "en")} stops its deliveries?`],
      ar: k => [`ما مدى تبعية المغرب لـ${cname(k, "ar")}؟`, `ماذا يحدث إذا أوقفت ${cname(k, "ar")} إمداداتها؟`], dj: k => [`شحال المغرب معول على ${cname(k, "dj")}؟`, `شنو يوقع إلا ${cname(k, "dj")} حبسات الإرساليات؟`] },
    rule: { fr: "Explique ce scénario de rupture", en: "Explain this disruption scenario", ar: "اشرح سيناريو الانقطاع هذا", dj: "فسر ليا هاد السيناريو" },
    gen: { fr: ["De quels pays le Maroc importe-t-il son thé ?", "Quels sont les produits les plus critiques ?", "Que se passe-t-il en cas de crise en mer Rouge ?"], en: ["Which countries supply Morocco with tea?", "Which products are the most critical?", "What happens if the Suez corridor is disrupted?"],
      ar: ["من أي دول يستورد المغرب الشاي؟", "ما هي المنتجات الأكثر حرجاً؟", "ماذا يحدث إذا تعطل ممر السويس؟"], dj: ["المغرب منين كيستورد أتاي؟", "شنو هوما السلع اللي فيها خطر كبير؟", "شنو يوقع إلا تقطعات الطريق ديال السويس؟"] },
  };
  function suggestions(c) {
    const lastU = [...hist].reverse().find(m => m.role === "u"), L = lastU ? detect(lastU.t) : "fr", s = [];
    if (c.hs) s.push(...SUG.hs[L]);
    else if (c.partner) s.push(...SUG.partner[L](c.partner));
    else if (c.rule) s.push(SUG.rule[L]);
    s.push(...SUG.gen[L]);
    if (!lastU) s.push("Which countries supply Morocco with tea?", "المغرب منين كيستورد أتاي؟");
    return s.slice(0, 5);
  }
  function msgHtml(m, i) {
    if (m.role === "u") return `<div class="gai-msg u" dir="auto">${esc(m.t)}</div>`;
    const rtl = m.L === "ar" || m.L === "dj";
    return `<div class="gai-msg a" dir="${rtl ? "rtl" : "ltr"}" lang="${rtl ? "ar" : m.L}">${m.h}${m.link ? `<button type="button" class="btn ghost sm gai-go" data-i="${i}">${esc(m.link[0])}</button>` : ""}${m.src ? `<span class="gai-src" dir="ltr">${m.L === "fr" ? "Source" : m.L === "en" ? "Source" : "المصدر"} : ${esc(m.src)}</span>` : ""}</div>`;
  }
  function render() {
    const c = ctxNow(), lab = ctxLabel(c);
    panel.querySelector(".gai-ctxbar").innerHTML = lab ? `<span>${esc(lab)}</span>` : "";
    panel.querySelector(".gai-ctxbar").hidden = !lab;
    log.innerHTML = `<div class="gai-msg a">Bonjour ! Je suis votre assistant GeoAI. Posez votre question en français, en anglais, en arabe ou en darija.</div>`
      + hist.map(msgHtml).join("") + `<div class="gai-sug${hist.length ? " row" : ""}">${suggestions(c).slice(0, hist.length ? 3 : 5).map(s => `<button type="button" dir="auto">${esc(s)}</button>`).join("")}</div>`;
    log.querySelectorAll(".gai-sug button").forEach(b => b.onclick = () => ask(b.textContent));
    log.querySelectorAll(".gai-go").forEach(b => b.onclick = () => { const m = hist[+b.dataset.i]; G.go(m.link[1], m.link[2]); if (innerWidth < 700) toggle(false); });
    const last = [...log.querySelectorAll(".gai-msg")].pop();
    log.scrollTop = hist.length && last ? last.offsetTop - log.offsetTop - 8 : 0;
  }
  let busy = false;
  function ask(q) {
    if (busy || !q.trim()) return;
    busy = true;
    hist.push({ role: "u", t: q.trim() });
    render();
    log.insertAdjacentHTML("beforeend", `<div class="gai-typing" aria-label="Analyse en cours"><i></i><i></i><i></i></div>`);
    log.scrollTop = log.scrollHeight;
    setTimeout(() => {
      let a;
      try { a = respond(q, ctxNow()); } catch (e) { a = { L: detect(q), h: `<p>${{ fr: "Une erreur est survenue lors de la lecture des données.", en: "An error occurred while reading the data.", ar: "حدث خطأ أثناء قراءة البيانات.", dj: "وقع مشكل فالقراية ديال المعطيات." }[detect(q)]}</p>`, src: "" }; }
      hist.push({ role: "a", L: a.L, h: a.h, src: a.src, link: a.link });
      hist = hist.slice(-40); SS.set("gai-hist", hist);
      busy = false; render();
    }, 420);
  }
  function toggle(v) {
    open = v ?? !open; panel.hidden = !open; root.classList.toggle("open", open);
    root.querySelector(".gai-launch").setAttribute("aria-expanded", open);
    hideHello(true);
    if (open) { render(); setTimeout(() => panel.querySelector("input").focus(), 30); }
  }
  function hideHello(persist) { const h = root.querySelector(".gai-hello"); if (h) h.hidden = true; if (persist) SS.set("gai-hello", 1); }
  function build() {
    root = document.createElement("div"); root.className = "gai"; root.innerHTML = `
      <div class="gai-hello" role="status" hidden><button type="button" class="gai-hello-t">Bonjour ! Je suis votre assistant GeoAI. Comment puis-je vous aider ?</button><button type="button" class="gai-x" aria-label="Fermer le message">×</button></div>
      <section class="gai-panel" role="dialog" aria-label="GeoAI Assistant" hidden>
        <header><span class="gai-logo">${ICON}</span><div><h3>GeoAI Assistant</h3><p>Données du projet · FR · EN · <span lang="ar">العربية · الدارجة</span></p></div><button type="button" class="gai-x" aria-label="Fermer l'assistant">×</button></header>
        <div class="gai-ctxbar" hidden></div>
        <div class="gai-log" aria-live="polite"></div>
        <form><input type="text" dir="auto" placeholder="Votre question…" aria-label="Votre question" autocomplete="off"><button class="btn sm" type="submit" aria-label="Envoyer"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M2 8h11M9 3.5 13.5 8 9 12.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></button></form>
        <p class="gai-foot">Assistant déterministe : il interprète la question par règles et lexiques, sans modèle de langage.</p>
      </section>
      <button type="button" class="gai-launch" aria-label="Ouvrir GeoAI Assistant" aria-expanded="false">${ICON}</button>`;
    document.body.appendChild(root);
    panel = root.querySelector(".gai-panel"); log = root.querySelector(".gai-log");
    root.querySelector(".gai-launch").onclick = () => toggle();
    root.querySelector(".gai-hello-t").onclick = () => toggle(true);
    root.querySelector(".gai-hello .gai-x").onclick = () => hideHello(true);
    panel.querySelector("header .gai-x").onclick = () => toggle(false);
    panel.querySelector("form").onsubmit = e => { e.preventDefault(); const i = panel.querySelector("input"); const q = i.value; i.value = ""; ask(q); };
    document.addEventListener("keydown", e => { if (e.key === "Escape" && open) toggle(false); });
    addEventListener("hashchange", () => { if (open) render(); });
    /* bulle d'accueil discrète : visible 10 s au premier chargement de la session, refermable, jamais réaffichée ensuite */
    if (!SS.get("gai-hello")) setTimeout(() => { if (open) return; root.querySelector(".gai-hello").hidden = false; setTimeout(() => hideHello(true), 10000); }, 1200);
  }
  build();
  window.GE.Assistant = { toggle, ask, respond: (q, c) => respond(q, c || ctxNow()), detect };
})();
