"""Assistant de questions-réponses ancré dans les résultats de GeoEconomics AI.

- Quatre langues : français, anglais, arabe et darija (darija écrite en lettres arabes ou latines,
  réponse en lettres arabes). La langue de la réponse est celle de la question.
- Périmètre strict : il ne répond qu'aux questions liées au sujet du projet (dépendance commerciale du
  Maroc, produits importés, fournisseurs, scénarios de crise, classement des risques, méthode).
  Toute autre question reçoit un refus poli qui rappelle ce qu'il sait faire.
- Réponses structurées : constat, données justificatives, interprétation, recommandations, sources et limites.
- Aucune valeur inventée : réponses construites par gabarit à partir des CSV des phases 07 à 12.
  `ungrounded_numbers()` vérifie que chaque nombre cité figure dans les faits renvoyés.
"""
from __future__ import annotations

import json
import re
import unicodedata
from pathlib import Path

import pandas as pd

LANGS = ("fr", "en", "ar", "dr")
LANG_NAME = {"fr": "français", "en": "English", "ar": "العربية", "dr": "الدارجة"}
RTL = {"ar", "dr"}
ARABIC = re.compile(r"[؀-ۿ]")


# ------------------------------------------------------------------------------------------------ normalisation
def _norm(s) -> str:
    """Minuscules, sans accents ni diacritiques arabes ; variantes d'alif, ya et ta marbuta unifiées."""
    s = unicodedata.normalize("NFKD", str(s))
    s = "".join(c for c in s if unicodedata.category(c) != "Mn").lower()
    return (s.replace("أ", "ا").replace("إ", "ا").replace("آ", "ا").replace("ى", "ي").replace("ة", "ه")
             .replace("ـ", "").replace("’", "'"))


def _hs(s: pd.Series) -> pd.Series:
    return s.astype(str).str.replace(r"\.0$", "", regex=True).str.zfill(6)


def has(n: str, terms) -> str | None:
    """Premier terme trouvé dans le texte normalisé `n`.
    Terme en lettres arabes : recherche de sous-chaîne (préfixes و/ال/ب… acceptés).
    Terme latin : mot entier ; terminé par « * » : préfixe de mot."""
    for t in terms:
        t = _norm(t)
        if ARABIC.search(t):
            if t in n:
                return t
            continue
        pre = t.endswith("*")
        t = t.rstrip("*")
        if re.search(r"(?<![a-z0-9])" + re.escape(t) + ("" if pre else r"(?![a-z0-9])"), n):
            return t
    return None


def th(x, d=0):
    return f"{x:,.{d}f}".replace(",", " ")


def pct(x, d=1):
    return f"{x:.{d}f} %"


def musd(x, lang):
    v = th(x / 1e6, 1)
    return {"fr": f"{v} M$", "en": f"{v} M USD"}.get(lang, f"{v} مليون دولار")


def mdusd(x, lang):
    v = th(x / 1e9, 2)
    return {"fr": f"{v} Md$", "en": f"{v} bn USD"}.get(lang, f"{v} مليار دولار")


# ------------------------------------------------------------------------------------------------ lexiques
DR_AR_MARKERS = {"واش", "شنو", "شنا", "اش", "علاش", "علاه", "كيفاش", "ديال", "ديالنا", "ديالو", "ديالها", "بزاف", "دابا", "غادي",
                 "شحال", "فين", "كاين", "كاينه", "ماشي", "والو", "هادشي", "هاد", "ايلا", "بغيت", "عافاك", "شكون", "الشينوا",
                 "سبانيا", "ميريكان", "مريكان", "صيفط", "كيصيفط", "كنشريو", "وقفات", "طوموبيل", "واخا", "مزيان", "كاع", "حيت", "نتا"}
DR_LAT_MARKERS = {"wach", "wash", "chno", "chnou", "chnu", "achno", "ach", "3lach", "alach", "kifach", "kifash", "dyal", "dial", "bzaf",
                  "bzzaf", "daba", "ghadi", "chhal", "ch7al", "kayn", "kayna", "kayen", "machi", "walo", "hadchi", "bghit", "3afak",
                  "chkoun", "chkon", "lmghrib", "lmaghrib", "mgharba", "sbanya", "chinwa", "mirikan", "merikan", "sokkar", "atay",
                  "wqef", "w9ef", "w9fat", "wqfat", "t9ta3", "tqta3", "wakha", "mzyan", "kolchi", "ga3", "3la", "ila", "salam"}
EN_WORDS = {"the", "what", "which", "who", "how", "if", "is", "are", "about", "most", "does", "would", "happen", "happens", "and",
            "of", "for", "riskiest", "risky", "supplier", "suppliers", "to", "morocco", "crisis", "stops", "stop", "role", "show",
            "me", "tell", "give", "list", "where", "why", "imports", "risk", "method", "products", "product", "sea", "red",
            "cut", "off", "an", "a", "in", "on", "with", "can", "you", "hello", "thanks", "please", "do", "replace"}
FR_WORDS = {"le", "la", "les", "des", "du", "de", "quel", "quels", "quelle", "quelles", "est", "que", "qui", "quoi", "pour", "et",
            "si", "sur", "produits", "produit", "plus", "crise", "maroc", "pays", "se", "passe", "fournisseur", "fournisseurs",
            "comment", "risque", "risques", "livraisons", "en", "au", "aux", "une", "un", "mer", "rouge", "sucre", "bonjour",
            "merci", "methode", "classement", "dependance", "il", "elle", "ses", "coupe", "coupait", "arrete"}

FR_ALIASES = {
    "espagne": "ESP", "chine": "CHN", "etats-unis": "USA", "etats unis": "USA", "usa": "USA", "france": "FRA",
    "allemagne": "DEU", "italie": "ITA", "pays-bas": "NLD", "pays bas": "NLD", "hollande": "NLD", "belgique": "BEL",
    "portugal": "PRT", "royaume-uni": "GBR", "royaume uni": "GBR", "turquie": "TUR", "bresil": "BRA", "inde": "IND",
    "japon": "JPN", "coree du sud": "KOR", "russie": "RUS", "arabie saoudite": "SAU", "emirats arabes unis": "ARE",
    "egypte": "EGY", "suisse": "CHE", "autriche": "AUT", "pologne": "POL", "suede": "SWE", "canada": "CAN",
    "mexique": "MEX", "argentine": "ARG", "kazakhstan": "KAZ", "ukraine": "UKR", "roumanie": "ROU", "grece": "GRC",
    "tunisie": "TUN", "algerie": "DZA", "indonesie": "IDN", "malaisie": "MYS", "thailande": "THA", "vietnam": "VNM",
    "viet nam": "VNM", "afrique du sud": "ZAF", "australie": "AUS", "irlande": "IRL", "republique tcheque": "CZE",
    "tchequie": "CZE", "hongrie": "HUN", "luxembourg": "LUX", "danemark": "DNK", "finlande": "FIN", "norvege": "NOR",
    "singapour": "SGP", "qatar": "QAT", "united states": "USA", "america": "USA",
}
EN_ALIASES = {"turkey": "TUR", "south korea": "KOR", "korea": "KOR", "russia": "RUS", "uae": "ARE", "uk": "GBR",
              "britain": "GBR", "great britain": "GBR", "czech republic": "CZE", "vietnam": "VNM", "iran": "IRN", "syria": "SYR",
              "bolivia": "BOL", "venezuela": "VEN", "tanzania": "TZA", "moldova": "MDA", "laos": "LAO", "congo": "COD"}
DR_LAT_ALIASES = {"sbanya": "ESP", "spanya": "ESP", "sbanyol": "ESP", "chinwa": "CHN", "mirikan": "USA", "merikan": "USA",
                  "amrika": "USA", "fransa": "FRA", "lalman": "DEU", "almanya": "DEU", "taliyan": "ITA", "italya": "ITA",
                  "hollanda": "NLD", "ngliz": "GBR", "torkya": "TUR", "turkia": "TUR", "lhind": "IND", "dzayer": "DZA",
                  "jazayer": "DZA", "tounes": "TUN", "swisra": "CHE", "rossia": "RUS", "sa3oudia": "SAU", "saoudia": "SAU",
                  "imarat": "ARE", "masr": "EGY", "brazil": "BRA"}
AR_NAMES = {  # premier nom = nom affiché dans les réponses en arabe et en darija
    "ESP": ["إسبانيا", "سبانيا", "الصبليون"], "CHN": ["الصين", "الشينوا"], "USA": ["الولايات المتحدة", "أمريكا", "ميريكان", "مريكان"],
    "FRA": ["فرنسا", "فرانسا"], "DEU": ["ألمانيا", "لالمان"], "ITA": ["إيطاليا", "الطاليان"], "NLD": ["هولندا"], "BEL": ["بلجيكا", "بلجيك"],
    "PRT": ["البرتغال", "البرطقيز"], "GBR": ["المملكة المتحدة", "بريطانيا", "النجليز"], "TUR": ["تركيا"], "BRA": ["البرازيل"],
    "IND": ["الهند"], "JPN": ["اليابان"], "KOR": ["كوريا الجنوبية"], "RUS": ["روسيا"], "SAU": ["السعودية"], "ARE": ["الإمارات"],
    "EGY": ["مصر"], "CHE": ["سويسرا"], "CAN": ["كندا"], "MEX": ["المكسيك"], "ARG": ["الأرجنتين"], "KAZ": ["كازاخستان"],
    "UKR": ["أوكرانيا"], "ROU": ["رومانيا"], "GRC": ["اليونان"], "TUN": ["تونس"], "DZA": ["الجزائر", "دزاير"], "IDN": ["إندونيسيا"],
    "MYS": ["ماليزيا"], "THA": ["تايلاند"], "VNM": ["فيتنام"], "ZAF": ["جنوب أفريقيا"], "AUS": ["أستراليا"], "IRL": ["إيرلندا"],
    "POL": ["بولندا"], "SWE": ["السويد"], "QAT": ["قطر"], "SGP": ["سنغافورة"], "AUT": ["النمسا"], "COD": ["الكونغو الديمقراطية"],
}

PRODUCT_ALIASES = {  # mot de la question -> racine cherchée dans la description BACI (anglais)
    # français
    "sucre*": "sugar", "soufre": "sulphur", "ble": "wheat", "petrole": "petroleum", "gaz": "gas", "voiture*": "vehicles",
    "automobile*": "vehicles", "avion*": "aircraft", "engrais": "fertili", "coton": "cotton", "huile*": "oil", "acier": "steel",
    "cuivre": "copper", "charbon": "coal", "medicament*": "medicament", "tissu*": "fabric", "moto*": "motorcycle", "fer": "iron",
    "bois": "wood", "papier": "paper", "epice*": "spices", "curcuma": "turmeric", "cafe": "coffee", "riz": "rice", "lait": "milk",
    "viande*": "meat", "poisson*": "fish", "plastique*": "plastic", "caoutchouc": "rubber", "pneu*": "tyres",
    # arabe
    "سكر": "sugar", "شاي": "tea", "اتاي": "tea", "كبريت": "sulphur", "قمح": "wheat", "ذره": "maize", "بترول": "petroleum",
    "نفط": "petroleum", "غاز": "gas", "سيارات": "vehicles", "سياره": "vehicles", "طائرات": "aircraft", "طائره": "aircraft",
    "اسمده": "fertili", "سماد": "fertili", "قطن": "cotton", "زيت": "oil", "فولاذ": "steel", "نحاس": "copper", "فحم": "coal",
    "دواء": "medicament", "ادويه": "medicament", "قماش": "fabric", "اثواب": "fabric", "حديد": "iron", "خشب": "wood", "ورق": "paper",
    "كوبالت": "cobalt", "توابل": "spices", "كمون": "cumin", "كركم": "turmeric", "قهوه": "coffee", "ارز": "rice", "حليب": "milk",
    "لحم": "meat", "سمك": "fish", "بلاستيك": "plastic", "مطاط": "rubber", "دراجات ناريه": "motorcycle",
    # darija
    "زرع": "wheat", "طوموبيل": "vehicles", "طونوبيل": "vehicles", "طيارات": "aircraft", "دوا": "medicament", "ثوب": "fabric",
    "حوت": "fish", "موطور": "motorcycle", "sokkar": "sugar", "sukkar": "sugar", "sekkar": "sugar", "atay": "tea", "zre3": "wheat",
    "zra3": "wheat", "tomobil*": "vehicles", "tonobil*": "vehicles", "tiyara": "aircraft", "tayarat": "aircraft", "dwa": "medicament",
    "toub": "fabric", "9ahwa": "coffee", "qahwa": "coffee", "7out": "fish", "hout": "fish", "motor*": "motorcycle", "l7did": "iron",
    "zit": "oil", "9ten": "cotton", "qten": "cotton", "smad": "fertili",
}
DOMAIN = ["produit*", "product*", "import*", "export*", "fournisseur*", "supplier*", "dependan*", "depend*", "risque*", "risk*",
          "maroc*", "morocc*", "commerce", "trade", "achat*", "purchas*", "pays", "countr*", "alternative*", "substitu*", "crise*",
          "crisis", "port*", "tanger", "hs6", "sel3a", "sl3a", "lmghrib", "khatar", "nstawrdo", "kanstawrdo",
          "منتج", "سلعه", "سلع", "استيراد", "واردات", "مستورد", "مورد", "تبعيه", "اعتماد", "خطر", "المغرب", "تجاره", "ميناء", "مرسى", "كنشريو", "كنستوردو"]
OFF_TOPIC = ["prix", "price*", "prevision*", "forecast*", "predi*", "futur*", "demain", "tomorrow", "capitale", "capital", "population",
             "meteo", "weather", "president*", "football", "foot", "match", "recette*", "recipe*", "blague*", "joke*", "poeme*", "poem*",
             "film*", "movie*", "musique", "music", "sante", "health", "amour", "love", "politique", "politic*", "election*", "religion*",
             "bitcoin", "crypto*", "programm*", "python", "javascript", "taman", "ghda", "koura", "nokta", "tbakh",
             "سعر", "اسعار", "ثمن", "توقع", "تنبو", "مستقبل", "غدا", "غدوه", "عاصمه", "سكان", "طقس", "الجو", "رئيس", "كره القدم",
             "كوره", "ماتش", "وصفه", "طبخ", "نكته", "قصيده", "فيلم", "موسيقى", "سياسه", "انتخابات", "بيتكوين"]
GREET = ["bonjour", "bonsoir", "salut", "coucou", "hello", "hi", "hey", "salam*", "slm", "ahlan", "labas", "مرحبا", "السلام", "سلام", "اهلا", "لاباس", "صباح الخير"]
THANKS = ["merci", "thanks", "thank*", "choukran", "chokran", "شكرا", "بارك الله"]
HELP = ["que peux*", "que sais*", "aide", "help", "what can you", "who are you", "qui es*", "chno katdir", "chno t9der",
        "ماذا يمكنك", "من انت", "شنو كتعرف", "شنو تقدر", "شكون نتا"]
CRISIS = ["crise*", "crisis", "scenario*", "rupture*", "perturb*", "blocage", "bloqu*", "coup*", "arret*", "stop*", "cesse*",
          "ferme", "cut*", "disrupt*", "shock*", "choc*", "block*", "close*", "halt*", "azma", "krisa", "w9ef", "wqef", "w9fat",
          "wqfat", "t9ta3", "tqta3", "7bes", "hbes", "ازمه", "انقطاع", "انقطع", "توقف", "وقف", "حصار", "اغلاق", "سيناريو", "صدمه", "اضطراب", "قطع", "تقطع"]
SCEN_WORDS = {
    "S1_spain": ["espagne", "spain", "spanish", "sbanya", "spanya", "اسبانيا", "سبانيا", "الصبليون"],
    "S2_china": ["chine*", "china", "chinwa", "الصين", "الشينوا", "شينوا"],
    "S3_usa": ["etats-unis", "etats unis", "usa", "united states", "america*", "americain*", "amerique", "mirikan", "merikan",
               "امريكا", "الولايات المتحده", "ميريكان", "مريكان"],
    "S4_red_sea": ["mer rouge", "suez", "red sea", "bab el mandeb", "b7er l7mer", "lb7r l7mer", "البحر الاحمر", "السويس", "باب المندب"],
    "S5_systemic_dominant": ["systemique", "systemic", "tous les fournisseurs", "all suppliers", "all dominant", "s5", "choc systemique",
                             "ga3 lmouridin", "نظامي", "شامله", "جميع الموردين", "كل الموردين", "كاع الموردين"],
}
TOP = ["plus risque*", "plus vulnerable*", "classement", "prioritaire*", "top", "riskiest", "most risky", "most at risk",
       "highest risk", "ranking", "kter khatar", "ktar khatar", "akhtar", "kbar khatar", "الاكثر خطور", "اخطر", "ترتيب", "اهم المنتجات",
       "كثر خطر", "اكبر خطر", "كبر خطر"]


def sep(lang, strong=False):
    """Séparateur de liste : virgule/point-virgule arabes pour l'arabe et la darija."""
    if lang in RTL:
        return "؛ " if strong else "، "
    return "; " if strong else ", "
METHOD = ["methode*", "methodolog*", "hypothese*", "ponderation*", "method*", "assumption*", "weights", "منهج", "فرضي", "اوزان", "الطريقه"]
METHOD_RE = re.compile(r"(comment|how|kifach|kifash|كيف|كيفاش).*(score|calcul|compute|7sab|t7seb|حساب|تحسب|يحسب|النقطه)")
STOP = {"quel", "quels", "quelle", "quelles", "pour", "produit", "produits", "fournisseur", "fournisseurs", "alternatives",
        "alternative", "maroc", "dependance", "risque", "risques", "importations", "importation", "sont", "avec", "dans", "comment",
        "faire", "quoi", "cette", "tout", "tous", "plus", "pays", "crise", "role", "what", "which", "about", "tell", "show", "give",
        "product", "products", "supplier", "suppliers", "morocco", "moroccan", "import", "imports", "risk", "risky", "with", "from",
        "that", "this", "does", "would", "there", "their", "have", "more", "most", "please", "country", "crisis", "scenario",
        "wach", "chno", "dyal", "dial", "kifach", "bzaf", "daba", "ghadi", "chhal", "kayn", "machi", "walo", "hadchi", "bghit",
        "3afak", "lmghrib", "khatar", "fiha", "where", "come", "comes", "viennent", "vient", "achete", "buy", "buys"}

# ------------------------------------------------------------------------------------------------ textes
CLASS = {"fr": {"critique": "critique", "élevé": "élevé", "modéré": "modéré", "faible": "faible"},
         "en": {"critique": "Critical", "élevé": "High", "modéré": "Moderate", "faible": "Low"},
         "ar": {"critique": "حرج", "élevé": "مرتفع", "modéré": "متوسط", "faible": "منخفض"},
         "dr": {"critique": "خطير بزاف", "élevé": "عالي", "modéré": "متوسط", "faible": "ضعيف"}}
ACTIONS = {
    "A1": {"fr": "Diversifier vers les alternatives classées", "en": "Diversify towards the ranked alternative suppliers",
           "ar": "التنويع نحو الموردين البدلاء المصنفين", "dr": "نوّعو مع الموردين البدلاء اللي مصنفين"},
    "A2": {"fr": "Réduire la concentration", "en": "Reduce supplier concentration", "ar": "تقليص التركز على مورد واحد",
           "dr": "نقصو من الاعتماد على مورد واحد"},
    "A3": {"fr": "Sécuriser : stock de sécurité ou contrats pluriannuels", "en": "Secure supply: safety stock or multi-year contracts",
           "ar": "تأمين التموين: مخزون احتياطي أو عقود متعددة السنوات", "dr": "أمّنو السلعة: ستوك احتياطي ولا كونطرات طويلة"},
    "A4": {"fr": "Surveiller le corridor mer Rouge–Suez", "en": "Monitor the Red Sea–Suez corridor", "ar": "مراقبة ممر البحر الأحمر–السويس",
           "dr": "راقبو طريق البحر الأحمر–السويس"},
    "A5": {"fr": "Vérifier l'origine réelle (réexportation possible)", "en": "Check the real origin (possible re-export)",
           "ar": "التحقق من المنشأ الحقيقي (إعادة تصدير محتملة)", "dr": "تأكدو من البلاد الأصلية (يقدر يكون إعادة تصدير)"},
    "A6": {"fr": "Prévoir une logistique non maritime", "en": "Plan non-maritime logistics", "ar": "التخطيط لنقل غير بحري",
           "dr": "وجدو نقل ماشي بحري (بالبر ولا بالطيارة)"},
    "A7": {"fr": "Valider le choix avant engagement", "en": "Validate the choice before committing", "ar": "التحقق من الاختيار قبل الالتزام",
           "dr": "تأكدو من الاختيار قبل ما تلتازمو"},
}
SCEN = {
    "S1_spain": {"fr": "rupture des livraisons espagnoles", "en": "Spanish supplies cut off", "ar": "انقطاع الواردات من إسبانيا",
                 "dr": "سبانيا وقفات الصادرات للمغرب"},
    "S2_china": {"fr": "rupture des livraisons chinoises", "en": "Chinese supplies cut off", "ar": "انقطاع الواردات من الصين",
                 "dr": "الشينوا وقفات الصادرات للمغرب"},
    "S3_usa": {"fr": "rupture des livraisons américaines", "en": "US supplies cut off", "ar": "انقطاع الواردات من الولايات المتحدة",
               "dr": "ميريكان وقفات الصادرات للمغرب"},
    "S4_red_sea": {"fr": "perturbation du corridor mer Rouge–Suez (la moitié des flux perdue)",
                   "en": "Red Sea–Suez corridor disruption (half of the flows lost)",
                   "ar": "اضطراب ممر البحر الأحمر–السويس (فقدان نصف التدفقات)", "dr": "مشكل فطريق البحر الأحمر–السويس (النص ديال السلعة ماكيوصلش)"},
    "S5_systemic_dominant": {"fr": "perte du fournisseur dominant de chaque produit", "en": "loss of every product's dominant supplier",
                             "ar": "فقدان المورد الرئيسي لكل منتج", "dr": "كل منتج كيضيع ليه المورد الرئيسي ديالو"},
}
IND = {"concentration": {"fr": "part du 1er fournisseur", "en": "share of the top supplier", "ar": "حصة المورد الأول", "dr": "النسبة ديال المورد الأول"},
       "hhi": {"fr": "concentration (HHI)", "en": "concentration (HHI)", "ar": "التركّز (HHI)", "dr": "التركّز (HHI)"},
       "economic_weight": {"fr": "poids économique", "en": "economic weight", "ar": "الوزن الاقتصادي", "dr": "الوزن الاقتصادي"},
       "crisis_gap": {"fr": "manque en cas de crise", "en": "shortfall in a crisis", "ar": "النقص في حالة أزمة", "dr": "شحال يخصنا فالأزمة"},
       "corridor": {"fr": "dépendance mer Rouge–Suez", "en": "Red Sea–Suez exposure", "ar": "الاعتماد على البحر الأحمر–السويس", "dr": "الاعتماد على البحر الأحمر–السويس"},
       "alternative_fragility": {"fr": "fragilité des alternatives", "en": "fragility of alternatives", "ar": "هشاشة البدائل", "dr": "ضعف البدائل"}}


HEAD = {"fr": ["Constat", "Données justificatives", "Interprétation", "Recommandations", "Sources et limites"],
        "en": ["Finding", "Supporting data", "Interpretation", "Recommendations", "Sources and limits"],
        "ar": ["الخلاصة", "البيانات الداعمة", "التفسير", "التوصيات", "المصادر والحدود"],
        "dr": ["الخلاصة", "الأرقام", "شنو كيعني هادشي", "شنو خاصنا نديرو", "المصادر والحدود"]}

T = {
    "scope": {
        "fr": "Je réponds uniquement aux questions sur la dépendance commerciale du Maroc étudiée dans ce projet : un produit importé "
              "(code HS6 ou nom, ex. « sucre »), un pays fournisseur, la comparaison de deux pays, un scénario de crise (Espagne, Chine, "
              "États-Unis, mer Rouge–Suez, choc systémique), le classement des risques ou la méthode. Vous pouvez écrire en français, "
              "en anglais, en arabe ou en darija.",
        "en": "I only answer questions about Morocco's trade dependency studied in this project: an imported product (HS6 code or name, "
              "e.g. \"sugar\"), a supplier country, a comparison of two countries, a crisis scenario (Spain, China, United States, "
              "Red Sea–Suez, systemic shock), the risk ranking or the method. You can write in English, French, Arabic or Darija.",
        "ar": "أجيب فقط عن الأسئلة المتعلقة بالتبعية التجارية للمغرب التي يدرسها هذا المشروع: منتج مستورد (رمز HS6 أو اسمه، مثل «السكر»)، "
              "بلد مورد، مقارنة بلدين، سيناريو أزمة (إسبانيا، الصين، الولايات المتحدة، البحر الأحمر–السويس، صدمة شاملة)، ترتيب المخاطر أو المنهجية. "
              "يمكنك الكتابة بالعربية أو الدارجة أو الفرنسية أو الإنجليزية.",
        "dr": "كنجاوب غير على الأسئلة اللي عندها علاقة بالاعتماد التجاري ديال المغرب فهاد المشروع: منتج كنستوردوه (الكود HS6 ولا السمية، "
              "بحال «السكر»)، بلاد كتصيفط لينا، مقارنة بين جوج بلدان، سيناريو ديال أزمة (سبانيا، الشينوا، ميريكان، البحر الأحمر–السويس، "
              "أزمة شاملة)، ترتيب المخاطر ولا الطريقة. تقدر تكتب بالدارجة، بالعربية، بالفرنسية ولا بالإنجليزية.",
    },
    "off": {"fr": "Cette question ne concerne pas le sujet du projet, je ne peux donc pas y répondre.",
            "en": "This question is outside the scope of the project, so I cannot answer it.",
            "ar": "هذا السؤال خارج موضوع المشروع، لذلك لا يمكنني الإجابة عنه.",
            "dr": "هاد السؤال ماعندو علاقة بالموضوع ديال المشروع، داكشي علاش مانقدرش نجاوب عليه."},
    "notfound": {"fr": "Je n'ai pas trouvé cet élément dans les résultats du projet.", "en": "I could not find this in the project results.",
                 "ar": "لم أجد هذا العنصر في نتائج المشروع.", "dr": "مالقيتش هاد الشي فالنتائج ديال المشروع."},
    "greet": {"fr": "Bonjour. Je suis l'assistant d'analyse de GeoEconomics AI.", "en": "Hello. I am the GeoEconomics AI research assistant.",
              "ar": "مرحباً. أنا مساعد التحليل في GeoEconomics AI.", "dr": "السلام. أنا المساعد ديال التحليل ف GeoEconomics AI."},
    "thanks": {"fr": "Avec plaisir.", "en": "You're welcome.", "ar": "على الرحب والسعة.", "dr": "مرحبا بيك."},
    "badcode": {"fr": "Le code {code} ne fait pas partie des {n} produits prioritaires analysés.",
                "en": "Code {code} is not one of the {n} priority products analysed.",
                "ar": "الرمز {code} ليس من بين {n} منتجاً ذا أولوية تم تحليلها.",
                "dr": "الكود {code} ماشي من {n} ديال المنتجات المهمة اللي درسنا."},
    "many": {"fr": "{cnt} produits correspondent à « {w} » ; le plus risqué est présenté.", "en": "{cnt} products match \"{w}\"; the riskiest is shown.",
             "ar": "{cnt} منتجات تطابق «{w}»؛ نعرض أخطرها.", "dr": "كاينين {cnt} ديال المنتجات فيهم «{w}»؛ هادا هو أخطر واحد."},
    # ------------------------------------------------------------- produit
    "p_title": {"fr": "{hs6} — {desc}", "en": "{hs6} — {desc}", "ar": "{hs6} — {desc}", "dr": "{hs6} — {desc}"},
    "p_find": {"fr": "Risque {cls} : rang {rank} sur {n}, score {score}/100. Fournisseur dominant : {partner}, avec {cr1} des achats.",
               "en": "{cls} risk: rank {rank} of {n}, score {score}/100. {cr1} of purchases come from {partner}.",
               "ar": "مستوى الخطر {cls}: الرتبة {rank} من {n}، النقطة {score}/100. {cr1} من المشتريات تأتي من {partner}.",
               "dr": "الخطر {cls}: الرتبة {rank} من {n}، النقطة {score}/100. {cr1} من المشتريات جاية من {partner}."},
    "p_data": {
        "fr": "- Importations 2024 : {total} ({nsup} fournisseurs)\n- Fournisseur dominant : {partner}, {cr1} ; HHI {hhi}\n"
              "- Perte du fournisseur dominant (α = 10 %) : {cov} compensable, déficit {gap}\n"
              "- Achats auprès de fournisseurs au-delà du corridor mer Rouge–Suez : {corr}\n- Meilleures alternatives (score /100) : {alts}",
        "en": "- 2024 imports: {total} ({nsup} suppliers)\n- Dominant supplier: {partner}, {cr1}; HHI {hhi}\n"
              "- Loss of the dominant supplier (α = 10 %): {cov} offset, shortfall {gap}\n"
              "- Purchases from suppliers beyond the Red Sea–Suez corridor: {corr}\n- Best alternatives (score /100): {alts}",
        "ar": "- واردات 2024: {total} ({nsup} مورداً)\n- المورد الرئيسي: {partner}، {cr1}؛ HHI {hhi}\n"
              "- فقدان المورد الرئيسي (α = 10 %): تعويض {cov}، نقص {gap}\n"
              "- المشتريات من موردين خلف ممر البحر الأحمر–السويس: {corr}\n- أفضل البدائل (النقطة من 100): {alts}",
        "dr": "- واردات 2024: {total} ({nsup} ديال الموردين)\n- المورد الرئيسي: {partner}، {cr1}؛ HHI {hhi}\n"
              "- إلا ضاع المورد الرئيسي (α = 10 %): نعوضو {cov}، ويخصنا {gap}\n"
              "- المشتريات من موردين ورا طريق البحر الأحمر–السويس: {corr}\n- أحسن البدائل (النقطة من 100): {alts}"},
    "p_lim": {"fr": "Sources : {src}. Limites : BACI 2024 (une seule année) ; couverture simulée sous l'hypothèse α = 10 % ; score et classes relatifs aux {n} produits prioritaires.",
              "en": "Sources: {src}. Limits: BACI 2024 (a single year); coverage simulated under α = 10 %; score and classes are relative to the {n} priority products.",
              "ar": "المصادر: {src}. الحدود: بيانات BACI لسنة 2024 فقط؛ التغطية محاكاة بافتراض α = 10 %؛ النقطة والفئات نسبية مقارنة بـ {n} منتجاً ذا أولوية.",
              "dr": "المصادر: {src}. الحدود: BACI ديال 2024 بوحدها؛ التغطية محسوبة بفرضية α = 10 %؛ النقطة والفئات نسبية مقارنة مع {n} ديال المنتجات المهمة."},
    # ------------------------------------------------------------- scénario
    "s_title": {"fr": "Scénario : {name}", "en": "Scenario: {name}", "ar": "السيناريو: {name}", "dr": "السيناريو: {name}"},
    "s_find": {"fr": "Dans ce scénario simulé, {cov} des importations perdues ({lost}) seraient compensables ; le déficit résiduel atteint {gap}.",
               "en": "In this simulated scenario, {cov} of lost imports ({lost}) could be offset; the residual shortfall reaches {gap}.",
               "ar": "في هذا السيناريو المحاكى، يمكن تعويض {cov} من الواردات المفقودة ({lost})؛ ويبلغ النقص المتبقي {gap}.",
               "dr": "فهاد السيناريو المحاكى، نقدرو نعوضو {cov} من الواردات اللي ضاعت ({lost})؛ والنقص اللي بقى هو {gap}."},
    "s_data": {
        "fr": "- Produits touchés : {a}\n- Importations perdues : {lost}\n- Substitution estimée : {subs}\n- Déficit résiduel : {gap}\n"
              "- HHI pondéré : {hb} avant, {ha} après substitution\n- Principaux pays mobilisables : {top_subs}\n- Plus forts déficits : {top_gaps}",
        "en": "- Products affected: {a}\n- Imports lost: {lost}\n- Estimated substitution: {subs}\n- Residual shortfall: {gap}\n"
              "- Weighted HHI: {hb} before, {ha} after substitution\n- Main countries that could be mobilised: {top_subs}\n- Largest shortfalls: {top_gaps}",
        "ar": "- المنتجات المعنية: {a}\n- الواردات المفقودة: {lost}\n- التعويض المقدر: {subs}\n- النقص المتبقي: {gap}\n"
              "- مؤشر HHI المرجح: {hb} قبل، {ha} بعد التعويض\n- أهم الدول التي يمكن تعبئتها: {top_subs}\n- أكبر النواقص: {top_gaps}",
        "dr": "- المنتجات اللي تأثرات: {a}\n- الواردات اللي ضاعت: {lost}\n- شحال نقدرو نعوضو: {subs}\n- النقص اللي بقى: {gap}\n"
              "- HHI: {hb} قبل، {ha} من بعد التعويض\n- البلدان اللي نقدرو نعتامدو عليهم: {top_subs}\n- فين كاين أكبر نقص: {top_gaps}"},
    "s_rec": {"fr": "Sécuriser en priorité les produits au plus fort déficit ({codes}) par des stocks de sécurité ou des contrats pluriannuels, et pré-qualifier les principaux pays mobilisables ({names}).",
              "en": "Secure first the products with the largest shortfall ({codes}) through safety stocks or multi-year contracts, and pre-qualify the main countries that could be mobilised ({names}).",
              "ar": "تأمين المنتجات ذات النقص الأكبر أولاً ({codes}) عبر مخزون احتياطي أو عقود متعددة السنوات، والتأهيل المسبق لأهم الدول البديلة ({names}).",
              "dr": "نأمّنو الأول المنتجات اللي فيهم أكبر نقص ({codes}) بستوك احتياطي ولا كونطرات طويلة، ونوجدو من دابا البلدان البديلة ({names})."},
    "s_lim": {"fr": "Sources : {src}. Limites : simulation statique (hypothèses H1–H8, phase 11) ; capacités indépendantes par produit, sans concurrence des autres importateurs ni effet prix. Ce n'est pas une prévision.",
              "en": "Sources: {src}. Limits: static simulation (assumptions H1–H8, phase 11); independent capacities per product, no competition from other importers and no price effect. This is not a forecast.",
              "ar": "المصادر: {src}. الحدود: محاكاة ثابتة (الفرضيات H1–H8، المرحلة 11)؛ قدرات مستقلة لكل منتج، دون منافسة المستوردين الآخرين ودون أثر للأسعار. هذا ليس توقعاً.",
              "dr": "المصادر: {src}. الحدود: محاكاة ثابتة (الفرضيات H1–H8، المرحلة 11)؛ كل منتج بوحدو، بلا منافسة ديال مستوردين آخرين وبلا أثر ديال الأثمنة. هادا ماشي توقع."},
    # ------------------------------------------------------------- pays
    "c_title": {"fr": "{nm} ({k})", "en": "{nm} ({k})", "ar": "{nm} ({k})", "dr": "{nm} ({k})"},
    "c_role_dom": {"fr": "fournisseur dominant de {a} produit(s) prioritaire(s)", "en": "dominant supplier of {a} priority product(s)",
                   "ar": "مورد رئيسي لـ {a} منتج(ات) ذات أولوية", "dr": "مورد رئيسي ديال {a} منتج مهم"},
    "c_role_cand": {"fr": "fournisseur alternatif retenu pour {g} produit(s)", "en": "alternative supplier shortlisted for {g} product(s)",
                    "ar": "مورد بديل مرشح لـ {g} منتج(ات)", "dr": "مورد بديل مرشح ل {g} منتج"},
    "c_role_part": {"fr": "partenaire commercial ({n} des importations marocaines)", "en": "trade partner ({n} of Moroccan imports)",
                    "ar": "شريك تجاري ({n} من واردات المغرب)", "dr": "شريك تجاري ({n} من واردات المغرب)"},
    "c_find": {"fr": "{nm} : {roles}.", "en": "{nm}: {roles}.", "ar": "{nm}: {roles}.", "dr": "{nm}: {roles}."},
    "dominant": {
        "fr": "- Fournisseur dominant : {a} produit(s), achats {b}, {e} en risque critique ; en cas de défaillance (α = 10 %) : {c} compensable, déficit {d} ; produits les plus exposés : {f}",
        "en": "- Dominant supplier: {a} product(s), purchases {b}, {e} at critical risk; if it failed (α = 10 %): {c} offset, shortfall {d}; most exposed products: {f}",
        "ar": "- مورد رئيسي: {a} منتج(ات)، مشتريات {b}، منها {e} في خطر حرج؛ في حال توقفه (α = 10 %): تعويض {c}، نقص {d}؛ أكثر المنتجات تعرضاً: {f}",
        "dr": "- مورد رئيسي: {a} منتج، شرينا منو {b}، {e} فيهم خطر كبير؛ إلا وقف (α = 10 %): نعوضو {c}، ويخصنا {d}؛ المنتجات المعنية بزاف: {f}"},
    "candidate": {
        "fr": "- Fournisseur alternatif : {g} produit(s) en liste restreinte, {h} au 1er rang, score moyen {i}/100 ; distance CEPII {j} km ; {k} port(s), dont {l} à moins de {d2000} km de Tanger Med",
        "en": "- Alternative supplier: {g} shortlisted product(s), first for {h}, average score {i}/100; CEPII distance {j} km; {k} port(s), {l} within {d2000} km of Tanger Med",
        "ar": "- مورد بديل: {g} منتج(ات) في القائمة المختصرة، {h} في المرتبة الأولى، متوسط النقطة {i}/100؛ مسافة CEPII {j} كلم؛ {k} ميناء، منها {l} على أقل من {d2000} كلم من طنجة المتوسط",
        "dr": "- مورد بديل: {g} منتج فالقائمة، {h} فالمرتبة الأولى، النقطة المتوسطة {i}/100؛ البعد {j} كلم؛ {k} مرسى، {l} منهم قراب من طنجة المتوسط بأقل من {d2000} كلم"},
    "partner": {"fr": "- Partenaire commercial : importations marocaines {m} ({n} du total), exportations {o} ({p})",
                "en": "- Trade partner: Moroccan imports {m} ({n} of the total), exports {o} ({p})",
                "ar": "- شريك تجاري: واردات المغرب {m} ({n} من المجموع)، الصادرات {o} ({p})",
                "dr": "- شريك تجاري: المغرب شرا منو {m} ({n} من المجموع)، وباع ليه {o} ({p})"},
    "c_lim": {"fr": "Sources : {src}. Limites : distances CEPII et géodésiques, non maritimes ; ports rattachés par jointure spatiale (phase 09).",
              "en": "Sources: {src}. Limits: CEPII and geodesic distances, not maritime; ports assigned by spatial join (phase 09).",
              "ar": "المصادر: {src}. الحدود: مسافات CEPII وجيوديسية، وليست بحرية؛ ربط الموانئ بالبلدان عبر الربط المكاني (المرحلة 09).",
              "dr": "المصادر: {src}. الحدود: المسافات CEPII وجيوديسية، ماشي بحرية؛ المراسي مربوطين بالبلدان بالربط المكاني (المرحلة 09)."},
    "absent": {"fr": "{nm} n'apparaît ni comme fournisseur dominant, ni comme fournisseur alternatif, ni comme partenaire dans les résultats.",
               "en": "{nm} does not appear as a dominant supplier, an alternative supplier or a trade partner in the results.",
               "ar": "{nm} لا يظهر في النتائج كمورد رئيسي ولا كمورد بديل ولا كشريك تجاري.",
               "dr": "{nm} ماكايبانش فالنتائج لا كمورد رئيسي، لا كمورد بديل، لا كشريك تجاري."},
    # ------------------------------------------------------------- comparaison
    "cmp_title": {"fr": "Comparaison : {a} et {b}", "en": "Comparison: {a} and {b}", "ar": "مقارنة: {a} و {b}", "dr": "مقارنة: {a} و {b}"},
    "cmp_rows": {"fr": ["Indicateur", "Importations marocaines", "Part des importations", "Produits dominés", "Dont risque critique",
                        "Compensable si défaillance (α = 10 %)", "Produits en liste restreinte (alternatif)", "Au 1er rang", "Score moyen d'alternative", "Distance CEPII (km)", "Ports WPI"],
                 "en": ["Indicator", "Moroccan imports", "Share of imports", "Products dominated", "Of which critical",
                        "Offset if it fails (α = 10 %)", "Shortlisted products (alternative)", "Ranked first", "Average alternative score", "CEPII distance (km)", "WPI ports"],
                 "ar": ["المؤشر", "واردات المغرب", "الحصة من الواردات", "منتجات يهيمن عليها", "منها في خطر حرج",
                        "التعويض عند التوقف (α = 10 %)", "منتجات في القائمة المختصرة (بديل)", "في المرتبة الأولى", "متوسط نقطة البديل", "مسافة CEPII (كلم)", "موانئ WPI"],
                 "dr": ["المؤشر", "شحال شرا منو المغرب", "النسبة من الواردات", "منتجات هو المورد الرئيسي ديالها", "منهم خطر كبير",
                        "شحال نعوضو إلا وقف (α = 10 %)", "منتجات فالقائمة (بديل)", "فالمرتبة الأولى", "النقطة المتوسطة كبديل", "البعد CEPII (كلم)", "المراسي WPI"]},
    "cmp_find": {"fr": "Importations marocaines en 2024 : {ma} depuis {a}, {mb} depuis {b}.",
                 "en": "{a} accounts for {ma} of Moroccan imports, against {mb} for {b}.",
                 "ar": "يمثل {a} ما قيمته {ma} من واردات المغرب، مقابل {mb} لـ {b}.",
                 "dr": "{a} كيمثل {ma} من الواردات ديال المغرب، مقابل {mb} ل {b}."},
    "cmp_lim": {"fr": "Sources : {src}. Limites : indicateurs observés en 2024 ; le score d'alternative ne mesure pas une capacité supplémentaire réellement mobilisable.",
                "en": "Sources: {src}. Limits: indicators observed in 2024; the alternative score does not measure additional capacity that can actually be mobilised.",
                "ar": "المصادر: {src}. الحدود: مؤشرات ملاحظة في 2024؛ نقطة البديل لا تقيس قدرة إضافية قابلة للتعبئة فعلياً.",
                "dr": "المصادر: {src}. الحدود: مؤشرات ديال 2024؛ النقطة ديال البديل ماكتقيسش القدرة الزايدة اللي نقدرو ناخدو بصح."},
    # ------------------------------------------------------------- classement
    "top_head": {"fr": "Les {k} produits les plus risqués", "en": "The {k} riskiest products", "ar": "أخطر {k} منتجات", "dr": "{k} ديال المنتجات اللي فيهم أكبر خطر"},
    "top_line": {"fr": "{rank}. **{hs6}** — {desc} · {partner} {cr1} · compensable {cov} · score {score}",
                 "en": "{rank}. **{hs6}** — {desc} · {partner} {cr1} · offset {cov} · score {score}",
                 "ar": "{rank}. **{hs6}** — {desc} · {partner} {cr1} · قابل للتعويض {cov} · النقطة {score}",
                 "dr": "{rank}. **{hs6}** — {desc} · {partner} {cr1} · نقدرو نعوضو {cov} · النقطة {score}"},
    "top_find": {"fr": "Sur les {k} premiers produits, {crit} sont en risque critique ; {p} est le fournisseur dominant le plus fréquent ({pc} produits).",
                 "en": "Among the top {k} products, {crit} are at critical risk; {p} is the most frequent dominant supplier ({pc} products).",
                 "ar": "من بين أول {k} منتجات، {crit} في خطر حرج؛ و{p} هو المورد الرئيسي الأكثر تكراراً ({pc} منتجات).",
                 "dr": "من {k} ديال المنتجات الأولين، {crit} فيهم خطر كبير؛ و {p} هو المورد الرئيسي اللي كيتعاود بزاف ({pc} منتجات)."},
    "top_int": {"fr": "{x} de ces {k} produits dépendent d'un premier fournisseur à plus de 90 % : le risque provient d'abord de la concentration.",
                "en": "{x} of these {k} products rely on a first supplier for more than 90 %: the risk comes first from concentration.",
                "ar": "{x} من هذه المنتجات الـ {k} تعتمد على مورد أول بأكثر من 90 %: الخطر ناتج أولاً عن التركز.",
                "dr": "{x} من هاد {k} ديال المنتجات كيعتامدو على مورد واحد بكثر من 90 %: الخطر جاي قبل كلشي من التركز."},
    "top_rec": {"fr": "Traiter d'abord les produits critiques dont la part compensable est la plus faible, en consultant leur fiche (alternatives et actions).",
                "en": "Address first the critical products with the lowest offset share, using their product dossier (alternatives and actions).",
                "ar": "معالجة المنتجات الحرجة ذات نسبة التعويض الأضعف أولاً، بالرجوع إلى بطاقتها (البدائل والإجراءات).",
                "dr": "نبداو بالمنتجات الخطيرة اللي التعويض ديالها ضعيف، ونشوفو البطاقة ديالها (البدائل والإجراءات)."},
    "top_lim": {"fr": "Sources : {src}. Limites : classes relatives (10 % critiques par construction) ; pondération de base, robustesse testée avec 4 autres jeux de poids.",
                "en": "Sources: {src}. Limits: relative classes (10 % critical by construction); base weights, robustness tested with 4 other weight sets.",
                "ar": "المصادر: {src}. الحدود: فئات نسبية (10 % حرجة بحكم البناء)؛ أوزان أساسية مع اختبار المتانة بـ 4 مجموعات أوزان أخرى.",
                "dr": "المصادر: {src}. الحدود: الفئات نسبية (10 % خطيرة بزاف من الأساس)؛ الأوزان الأساسية، وتجربنا 4 ديال الأوزان أخرين."},
    # ------------------------------------------------------------- méthode
    "m_title": {"fr": "Méthode du score de risque", "en": "Risk score method", "ar": "منهجية نقطة الخطر", "dr": "الطريقة ديال النقطة ديال الخطر"},
    "m_find": {"fr": "Le score (0 à 100) est une somme pondérée de six indicateurs normalisés ; les classes sont relatives.",
               "en": "The score (0 to 100) is a weighted sum of six normalised indicators; classes are relative.",
               "ar": "النقطة (من 0 إلى 100) مجموع مرجح لستة مؤشرات معيارية؛ والفئات نسبية.",
               "dr": "النقطة (من 0 حتى ل 100) هي مجموع بأوزان ديال ستة مؤشرات؛ والفئات نسبية."},
    "m_data": {"fr": "- Pondérations : {w}\n- Classes : 10 % critiques, 20 % élevés, 30 % modérés, 40 % faibles\n- Crises : perte totale des livraisons (moitié pour la mer Rouge), substitution plafonnée à α × exportations vers des marchés tiers\n- Actions : règles à seuils A1–A7",
               "en": "- Weights: {w}\n- Classes: 10 % critical, 20 % high, 30 % moderate, 40 % low\n- Crises: total loss of deliveries (half for the Red Sea), substitution capped at α × exports to third markets\n- Actions: threshold rules A1–A7",
               "ar": "- الأوزان: {w}\n- الفئات: 10 % حرجة، 20 % مرتفعة، 30 % متوسطة، 40 % منخفضة\n- الأزمات: فقدان كامل للشحنات (النصف بالنسبة للبحر الأحمر)، والتعويض محدود بـ α × الصادرات نحو أسواق ثالثة\n- الإجراءات: قواعد بعتبات A1–A7",
               "dr": "- الأوزان: {w}\n- الفئات: 10 % خطيرة بزاف، 20 % عالية، 30 % متوسطة، 40 % ضعيفة\n- الأزمات: كتضيع كاع الشحنات (النص بالنسبة للبحر الأحمر)، والتعويض محدود ب α × الصادرات لأسواق أخرى\n- الإجراءات: قواعد بعتبات A1–A7"},
    "m_int": {"fr": "Le classement est robuste : corrélation de Spearman d'au moins {sp} avec 4 autres pondérations, et {t50} produits restent dans le top 50 quel que soit le jeu de poids.",
              "en": "The ranking is robust: Spearman correlation of at least {sp} with 4 other weightings, and {t50} products stay in the top 50 whatever the weight set.",
              "ar": "الترتيب متين: معامل سبيرمان لا يقل عن {sp} مع 4 أوزان أخرى، و{t50} منتجاً يبقى ضمن أول 50 مهما كانت الأوزان.",
              "dr": "الترتيب ثابت: سبيرمان على الأقل {sp} مع 4 ديال الأوزان أخرين، و {t50} منتج كيبقاو فأول 50 كيفما كانت الأوزان."},
    "m_rec": {"fr": "Utiliser le score pour hiérarchiser l'analyse, pas comme une mesure absolue du risque.",
              "en": "Use the score to prioritise analysis, not as an absolute measure of risk.",
              "ar": "استخدام النقطة لترتيب الأولويات وليس كمقياس مطلق للخطر.", "dr": "نستعملو النقطة باش نرتبو الأولويات، ماشي كقياس مطلق ديال الخطر."},
    "m_lim": {"fr": "Sources : {src}. Limites : pondérations choisies par l'équipe ; une seule année de données.",
              "en": "Sources: {src}. Limits: weights chosen by the team; a single year of data.",
              "ar": "المصادر: {src}. الحدود: أوزان اختارها الفريق؛ سنة واحدة من البيانات.", "dr": "المصادر: {src}. الحدود: الأوزان اختارها الفريق؛ عام واحد ديال البيانات."},
}

INTERP = {
    "cov_low": {"fr": "Le remplacement du fournisseur dominant serait difficile : moins de 70 % de la perte serait compensable dans le modèle.",
                "en": "Replacing the dominant supplier would be difficult: less than 70 % of the loss could be offset in the model.",
                "ar": "سيكون تعويض المورد الرئيسي صعباً: أقل من 70 % من الخسارة قابلة للتعويض في النموذج.",
                "dr": "صعيب نعوضو المورد الرئيسي: أقل من 70 % من الخسارة اللي نقدرو نعوضو فالنموذج."},
    "cov_mid": {"fr": "La substitution est partielle : une part significative de la perte resterait à couvrir.",
                "en": "Substitution is partial: a significant part of the loss would remain uncovered.",
                "ar": "التعويض جزئي: سيبقى جزء مهم من الخسارة دون تغطية.", "dr": "التعويض ماشي كامل: غادي يبقى جزء مهم من الخسارة."},
    "cov_high": {"fr": "La perte serait presque entièrement compensable : le risque tient surtout à la concentration, pas à l'absence d'alternatives.",
                 "en": "The loss could be almost fully offset: the risk stems mainly from concentration, not from a lack of alternatives.",
                 "ar": "يمكن تعويض الخسارة بشكل شبه كامل: الخطر ناتج أساساً عن التركز وليس عن غياب البدائل.",
                 "dr": "الخسارة تقريباً كاملة نقدرو نعوضوها: الخطر جاي من التركز، ماشي من قلة البدائل."},
    "cr1_high": {"fr": "Un seul pays assure plus de 90 % de l'approvisionnement.", "en": "A single country provides more than 90 % of supply.",
                 "ar": "بلد واحد يؤمّن أكثر من 90 % من التموين.", "dr": "بلاد وحدة كتصيفط كثر من 90 % من السلعة."},
    "corr_high": {"fr": "Plus de la moitié des achats dépend de fournisseurs situés au-delà du corridor mer Rouge–Suez.",
                  "en": "More than half of purchases depends on suppliers located beyond the Red Sea–Suez corridor.",
                  "ar": "أكثر من نصف المشتريات يعتمد على موردين يقعون خلف ممر البحر الأحمر–السويس.",
                  "dr": "كثر من النص ديال المشتريات جاي من موردين ورا طريق البحر الأحمر–السويس."},
    "sc_high": {"fr": "Le choc serait largement absorbable par une réorientation vers d'autres fournisseurs.",
                "en": "The shock could largely be absorbed by shifting to other suppliers.",
                "ar": "يمكن امتصاص الصدمة إلى حد كبير بالتحول نحو موردين آخرين.", "dr": "نقدرو نمتصو الصدمة بزاف إلا بدلنا لموردين آخرين."},
    "sc_mid": {"fr": "Le choc serait majoritairement absorbable, mais le déficit résiduel se concentre sur quelques produits.",
               "en": "The shock could mostly be absorbed, but the residual shortfall is concentrated on a few products.",
               "ar": "يمكن امتصاص معظم الصدمة، لكن النقص المتبقي يتركز في عدد قليل من المنتجات.", "dr": "أغلب الصدمة نقدرو نمتصوها، ولكن النقص كيبقى فشي منتجات قليلة."},
    "sc_low": {"fr": "Le choc laisserait un déficit significatif, concentré sur les produits les plus dépendants.",
               "en": "The shock would leave a significant shortfall, concentrated on the most dependent products.",
               "ar": "ستخلّف الصدمة نقصاً كبيراً يتركز في المنتجات الأكثر تبعية.", "dr": "الصدمة غادي تخلي نقص كبير فالمنتجات اللي كنعتامدو فيها بزاف."},
    "hhi_down": {"fr": "La substitution répartirait les achats sur davantage de pays (HHI pondéré en baisse).",
                 "en": "Substitution would spread purchases across more countries (weighted HHI falls).",
                 "ar": "سيوزع التعويض المشتريات على عدد أكبر من البلدان (انخفاض HHI المرجح).", "dr": "التعويض غادي يفرق المشتريات على بلدان كثر (HHI كينقص)."},
    "dom_hard": {"fr": "La dépendance envers ce pays serait difficile à compenser en cas de rupture.",
                 "en": "Dependency on this country would be hard to offset in case of disruption.",
                 "ar": "سيكون من الصعب تعويض التبعية لهذا البلد في حال الانقطاع.", "dr": "صعيب نعوضو هاد البلاد إلا وقفات."},
    "dom_ok": {"fr": "La dépendance est concentrée mais largement substituable dans le modèle.",
               "en": "Dependency is concentrated but largely substitutable in the model.",
               "ar": "التبعية مركزة لكنها قابلة للتعويض إلى حد كبير في النموذج.", "dr": "الاعتماد مركز ولكن نقدرو نعوضوه بزاف فالنموذج."},
    "cand_good": {"fr": "Ce pays figure parmi les meilleures alternatives pour une partie des produits prioritaires.",
                  "en": "This country ranks among the best alternatives for part of the priority products.",
                  "ar": "هذا البلد من بين أفضل البدائل لجزء من المنتجات ذات الأولوية.", "dr": "هاد البلاد من أحسن البدائل لشي منتجات مهمة."},
    "noport_i": {"fr": "Sans port maritime rattaché, il impose une logistique terrestre ou aérienne.",
                 "en": "With no assigned seaport, it requires land or air logistics.",
                 "ar": "دون ميناء بحري، يتطلب نقلاً برياً أو جوياً.", "dr": "ماعندوش مرسى، خاص النقل بالبر ولا بالطيارة."},
    "reexp_i": {"fr": "Plateforme de réexportation possible : l'origine réelle des flux doit être vérifiée.",
                "en": "Possible re-export hub: the real origin of flows must be checked.",
                "ar": "منصة محتملة لإعادة التصدير: يجب التحقق من المنشأ الحقيقي.", "dr": "يقدر يكون كيعاود يصدّر: خاص نتأكدو من البلاد الأصلية."},
    "dom_rec": {"fr": "Diversifier les produits où ce pays est dominant, en commençant par {f}.",
                "en": "Diversify the products where this country is dominant, starting with {f}.",
                "ar": "تنويع مصادر المنتجات التي يهيمن عليها هذا البلد، بدءاً بـ {f}.", "dr": "نوّعو فالمنتجات اللي هاد البلاد مسيطرة عليهم، ونبداو ب {f}."},
    "cand_rec": {"fr": "Le considérer comme fournisseur alternatif, après vérification des volumes réellement mobilisables.",
                 "en": "Consider it as an alternative supplier, after checking the volumes that can actually be mobilised.",
                 "ar": "اعتباره مورداً بديلاً بعد التحقق من الكميات القابلة للتعبئة فعلياً.", "dr": "نعتابروه مورد بديل، من بعد ما نتأكدو من الكميات اللي يقدر يعطينا بصح."},
    "part_rec": {"fr": "Pas d'action spécifique : pays présent uniquement comme partenaire commercial.",
                 "en": "No specific action: the country appears only as a trade partner.",
                 "ar": "لا إجراء محدد: البلد يظهر فقط كشريك تجاري.", "dr": "حتى إجراء خاص: البلاد كاينة غير كشريك تجاري."},
    "cmp_int": {"fr": "{x} concentre davantage de produits prioritaires en position dominante ; {y} obtient le meilleur score moyen comme fournisseur alternatif.",
                "en": "{x} holds more priority products in a dominant position; {y} has the better average score as an alternative supplier.",
                "ar": "{x} يهيمن على عدد أكبر من المنتجات ذات الأولوية؛ و{y} يحصل على أفضل متوسط كمورد بديل.",
                "dr": "{x} مسيطر على منتجات مهمة كثر؛ و {y} عندو أحسن نقطة كمورد بديل."},
    "cmp_rec": {"fr": "Consulter chaque pays dans l'espace Trade Intelligence pour examiner les produits concernés avant toute réallocation.",
                "en": "Open each country in the Trade Intelligence workspace to examine the products concerned before any reallocation.",
                "ar": "فتح كل بلد في فضاء Trade Intelligence لفحص المنتجات المعنية قبل أي إعادة توزيع.",
                "dr": "شوفو كل بلاد ف Trade Intelligence باش تشوفو المنتجات المعنية قبل ما تبدلو."},
}
COMPARE = ["compar*", "versus", "vs", "difference", "مقارنه", "قارن", "الفرق", "9aren", "qaren", "far9"]
DECLARED_CONSTANTS = {0, 0.1, 0.5, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 20, 30, 40, 50, 70, 90, 95, 100, 2000, 2024, 2500}
NUM = re.compile(r"(?<![\w.])-?\d[\d   ]*(?:[.,]\d+)?")


def detect_lang(q: str) -> str:
    n = _norm(q)
    if ARABIC.search(n):
        toks = re.findall(r"[؀-ۿ]+", n)
        toks = set(toks) | {t[1:] for t in toks if t.startswith("و") and len(t) > 2}
        return "dr" if toks & {_norm(m) for m in DR_AR_MARKERS} else "ar"
    words = re.findall(r"[a-z0-9']+", n)
    if set(words) & DR_LAT_MARKERS or re.search(r"[a-z][379][a-z]|(?<![a-z0-9])[379][a-z]", n):
        return "dr"
    en = sum(w in EN_WORDS for w in words)
    fr = sum(w in FR_WORDS for w in words) + (2 if re.search(r"[àâçéèêëîïôûùüÿœ]", q.lower()) else 0)
    return "en" if en > fr else "fr"


class GeoEconomicsAssistant:
    def __init__(self, reports: Path, names_fr: Path | None = None):
        rd = lambda rel, **kw: pd.read_csv(reports / rel, **kw)
        keys = dict(dtype={"dominant_partner_key": str, "candidate_entity_key": str, "partner_entity_key": str})
        self.r = rd("recommendations/product_risk_scores.csv", **keys)
        self.r["hs6"] = _hs(self.r.hs6)
        self.r["desc_n"] = self.r.product_description.map(_norm)
        self.g = rd("recommendations/supplier_recommendations.csv", **keys)
        self.supsp = rd("spatial_queries/aggregation_alternative_supplier_spatial_context.csv", **keys).set_index("candidate_entity_key")
        self.partsp = rd("spatial_queries/aggregation_case_partner_spatial_context.csv", **keys).set_index("partner_entity_key")
        self.csumm = rd("crisis/crisis_scenario_summary.csv").set_index("scenario")
        self.csub = rd("crisis/crisis_substitute_suppliers.csv", dtype={"candidate_country_key": str})
        self.cprod = rd("crisis/crisis_product_results.csv")
        self.cprod["hs6"] = _hs(self.cprod.hs6)
        recs = rd("recommendations/product_recommendations.csv")
        recs["hs6"] = _hs(recs.hs6)
        self.actions = recs.groupby("hs6").action_code.apply(list).to_dict()
        sh = rd("alternatives/alternative_supplier_shortlist.csv",
                usecols=["hs6", "candidate_entity_key", "candidate_name", "score_balanced", "rank_balanced", "review_status"],
                dtype={"candidate_entity_key": str})
        sh["hs6"] = _hs(sh.hs6)
        sh = sh[sh.review_status.eq("complete_ranked")].sort_values(["hs6", "rank_balanced"])
        self.alts = {h: list(zip(d.candidate_entity_key, d.candidate_name, d.score_balanced)) for h, d in sh.groupby("hs6")}
        dep = rd("dependency/priority_import_products.csv")
        dep["hs6"] = _hs(dep.hs6)
        self.nsup = dict(zip(dep.hs6, dep.partner_count))
        kb = json.loads((reports / "recommendations/knowledge_base.json").read_text(encoding="utf-8"))
        self.weights = kb["weights"]
        self.gsum = rd("recommendations/global_recommendation_summary.csv").iloc[0]
        self.n = len(self.r)
        names = pd.concat([
            self.partsp.reset_index()[["partner_entity_key", "entity_name"]].set_axis(["k", "name"], axis=1),
            self.supsp.reset_index()[["candidate_entity_key", "candidate_name"]].set_axis(["k", "name"], axis=1),
            self.g[["dominant_partner_key", "dominant_partner_name"]].set_axis(["k", "name"], axis=1),
        ]).dropna().drop_duplicates("k")
        names = names[names.k.ne("MAR")]
        self.name_of = dict(zip(names.k, names.name))
        self.fr_of = {}
        if names_fr is not None and Path(names_fr).exists():
            nf = pd.read_csv(names_fr)
            self.fr_of = dict(zip(nf.key, nf.name_fr))
        idx = {_norm(v): k for k, v in self.name_of.items()}
        idx.update({_norm(v): k for k, v in self.fr_of.items() if k in self.name_of})
        idx.update({_norm(a): k for a, k in {**FR_ALIASES, **EN_ALIASES, **DR_LAT_ALIASES}.items()})
        idx.update({_norm(a): k for k, al in AR_NAMES.items() for a in al})
        self.country_index = {a: k for a, k in idx.items() if k in self.name_of and len(a) >= 3}
        self.country_order = sorted(self.country_index, key=len, reverse=True)

    # ------------------------------------------------------------------ outils
    def nm(self, k, lang):
        if lang in RTL and k in AR_NAMES:
            return AR_NAMES[k][0]
        if lang == "fr" and k in self.fr_of:
            return self.fr_of[k]
        return self.name_of.get(k, k)

    def _ans(self, q, lang, intent, text, sources, facts, title="", sections=None, link=None):
        if lang == "fr":  # virgule décimale en français (les nombres restent identiques pour le contrôle anti-invention)
            fx = lambda t: re.sub(r"(?<=\d)\.(?=\d)", ",", t)
            text, title = fx(text), fx(title)
            sections = [(h, fx(b)) for h, b in (sections or [])]
        return dict(question=q, lang=lang, intent=intent, answer=text, sources=sources, facts=facts, title=title,
                    sections=sections or [], link=link)

    def _structured(self, q, lang, intent, title, parts, sources, facts, link):
        """parts = [constat, données, interprétation, recommandations, sources et limites]."""
        sections = [(h, p) for h, p in zip(HEAD[lang], parts) if p]
        text = f"### {title}\n\n" + "\n\n".join(f"**{h}**\n\n{p}" for h, p in sections)
        return self._ans(q, lang, intent, text, sources, facts, title, sections, link)

    def _scope(self, q, lang, intent, lead):
        return self._ans(q, lang, intent, (lead + "\n\n" if lead else "") + T["scope"][lang], [], {})

    def countries_in(self, n):
        found, used = [], n
        for alias in self.country_order:
            if has(used, [alias]):
                k = self.country_index[alias]
                if k not in found:
                    found.append(k)
                used = re.sub(re.escape(alias), " ", used)
        return found

    # ------------------------------------------------------------------ routage
    def ask(self, q: str, lang: str | None = None) -> dict:
        lang = lang if lang in LANGS else detect_lang(q)
        n = _norm(q)
        words = re.findall(r"[a-z0-9؀-ۿ']+", n)
        if not words:
            return self._scope(q, lang, "aide", "")
        if len(words) <= 4 and has(n, THANKS):
            return self._scope(q, lang, "merci", T["thanks"][lang])
        if len(words) <= 4 and has(n, GREET):
            return self._scope(q, lang, "salutation", T["greet"][lang])
        if has(n, HELP):
            return self._scope(q, lang, "aide", T["greet"][lang])
        if has(n, OFF_TOPIC) or re.search(r"(?<!\d)(19|20)\d\d(?!\d)", n.replace("2024", "")):
            return self._scope(q, lang, "hors_perimetre", T["off"][lang])
        m = re.search(r"(?<!\d)(\d{6})(?!\d)", n)
        if m:
            h = m.group(1)
            if h in set(self.r.hs6):
                return self.product(q, lang, h)
            return self._ans(q, lang, "produit_inconnu", T["badcode"][lang].format(code=h, n=self.n) + "\n\n" + T["scope"][lang], [],
                             dict(code=h, n=self.n))
        if has(n, METHOD) or METHOD_RE.search(n):
            return self.method(q, lang)
        if has(n, TOP):
            k = re.search(r"(?<!\d)(\d{1,2})(?!\d)", n)
            return self.top(q, lang, int(k.group(1)) if k else 10)
        crisis = has(n, CRISIS)
        for sc, ws in SCEN_WORDS.items():
            if has(n, ws) and (crisis or sc in ("S4_red_sea", "S5_systemic_dominant")):
                return self.scenario(q, lang, sc)
        found = self.countries_in(n)
        if len(found) >= 2 and (has(n, COMPARE) or len(found) == 2):
            return self.compare(q, lang, found[0], found[1])
        if found:
            return self.country(q, lang, found[0])
        m = re.search(r"\b([A-Z]{3})\b", q)
        if m and m.group(1) in self.name_of:
            return self.country(q, lang, m.group(1))
        cands = [v for k, v in PRODUCT_ALIASES.items() if has(n, [k])]
        if lang == "fr" and has(n, ["the"]):
            cands.append("tea")
        if "maïs" in q.lower():
            cands.append("maize")
        content = [w for w in re.findall(r"[a-z]{4,}", n) if w not in STOP]
        if not cands and (has(n, DOMAIN) or len(content) <= 3):
            cands = content
        for w in cands:
            hit = self.r[self.r.desc_n.str.contains(rf"\b{re.escape(w)}", regex=True)]
            if len(hit):
                h = hit.sort_values("risk_rank").hs6.iloc[0]
                note = T["many"][lang].format(cnt=len(hit), w=w) if len(hit) > 1 else ""
                return self.product(q, lang, h, note=note, extra=dict(cnt=len(hit)))
        if has(n, DOMAIN) or crisis:
            return self._scope(q, lang, "inconnu", T["notfound"][lang])
        return self._scope(q, lang, "hors_perimetre", T["off"][lang])

    # ------------------------------------------------------------------ intentions
    def product(self, q, lang, h, note="", extra=None):
        p = self.r.loc[self.r.hs6.eq(h)].iloc[0]
        al = self.alts.get(h, [])[:3]
        partner = self.nm(p.dominant_partner_key, lang) if p.dominant_partner_key in self.name_of else p.dominant_partner_name
        src = ["recommendations/product_risk_scores.csv", "recommendations/product_recommendations.csv", "alternatives/alternative_supplier_shortlist.csv"]
        f = dict(hs6=p.hs6, desc=p.product_description, cls=CLASS[lang][p.risk_class], score=f"{p.risk_score:.1f}",
                 rank=int(p.risk_rank), n=self.n, cr1=pct(p.cr1_pct), total=musd(p.total_value_usd, lang), partner=partner,
                 nsup=int(self.nsup.get(h, 0)), hhi=th(p.hhi), cov=pct(p.s5_coverage_pct), gap=musd(p.s5_gap_usd, lang),
                 corr=pct(100 * p.corridor_import_share),
                 alts=sep(lang).join(f"{self.nm(k, lang)} ({s:.1f})" for k, name, s in al) or "—", src=sep(lang).join(src))
        interp = [INTERP["cov_low" if p.s5_coverage_pct < 70 else "cov_mid" if p.s5_coverage_pct < 95 else "cov_high"][lang]]
        if p.cr1_pct > 90:
            interp.append(INTERP["cr1_high"][lang])
        if p.corridor_import_share > 0.5:
            interp.append(INTERP["corr_high"][lang])
        recs = "\n".join(f"- {ACTIONS[a][lang]}" for a in self.actions.get(h, []) if a in ACTIONS)
        find = (note + " " if note else "") + T["p_find"][lang].format(**f)
        return self._structured(q, lang, "produit", T["p_title"][lang].format(**f),
                                [find, T["p_data"][lang].format(**f), " ".join(interp), recs, T["p_lim"][lang].format(**f)],
                                src, {**f, **(extra or {})}, ("produit", h))

    def _country_facts(self, k, lang):
        out = {}
        dom = self.r[self.r.dominant_partner_key.eq(k)].sort_values("risk_rank")
        if len(dom):
            gg = self.g[self.g.dominant_partner_key.eq(k)].iloc[0]
            out["dom"] = dict(a=len(dom), b=musd(gg.exposure_usd, lang), c=pct(gg.s5_coverage_pct), d=musd(gg.s5_gap_usd, lang),
                              e=int(gg.critical_products), f=sep(lang).join(dom.head(3).hs6), cov=gg.s5_coverage_pct)
        if k in self.supsp.index:
            s = self.supsp.loc[k]
            out["cand"] = dict(g=int(s.shortlisted_products), h=int(s.rank1_products), i=f"{s.mean_score_balanced:.1f}", j=th(s.cepii_distance_km),
                               k=0 if pd.isna(s.assigned_ports) else int(s.assigned_ports),
                               l=0 if pd.isna(s.ports_within_2000km) else int(s.ports_within_2000km), d2000=th(2000),
                               score=s.mean_score_balanced)
        if k in self.partsp.index:
            s = self.partsp.loc[k]
            out["part"] = dict(m=musd(s.imports_usd, lang), n=pct(s.import_share_pct), o=musd(s.exports_usd, lang), p=pct(s.export_share_pct),
                               imp=s.imports_usd)
        return out

    def country(self, q, lang, k):
        nm = self.nm(k, lang)
        cf = self._country_facts(k, lang)
        if not cf:
            return self._ans(q, lang, "pays_absent", T["absent"][lang].format(nm=nm) + "\n\n" + T["scope"][lang], [], dict(name=nm))
        roles, data, interp, recs, src, facts = [], [], [], [], [], dict(key=k, name=nm)
        if "dom" in cf:
            d = cf["dom"]
            roles.append(T["c_role_dom"][lang].format(**d)); data.append(T["dominant"][lang].format(**d))
            interp.append(INTERP["dom_hard" if d["cov"] < 90 else "dom_ok"][lang]); recs.append("- " + INTERP["dom_rec"][lang].format(**d))
            src.append("recommendations/supplier_recommendations.csv"); facts.update({f"d_{x}": v for x, v in d.items()})
        if "cand" in cf:
            c = cf["cand"]
            roles.append(T["c_role_cand"][lang].format(**c)); data.append(T["candidate"][lang].format(**c))
            if c["h"] > 0:
                interp.append(INTERP["cand_good"][lang])
            if c["k"] == 0:
                interp.append(INTERP["noport_i"][lang])
            if k in ("NLD", "BEL"):
                interp.append(INTERP["reexp_i"][lang])
            recs.append("- " + INTERP["cand_rec"][lang])
            src.append("spatial_queries/aggregation_alternative_supplier_spatial_context.csv"); facts.update({f"c_{x}": v for x, v in c.items()})
        if "part" in cf:
            p = cf["part"]
            roles.append(T["c_role_part"][lang].format(**p)); data.append(T["partner"][lang].format(**p))
            src.append("spatial_queries/aggregation_case_partner_spatial_context.csv"); facts.update({f"p_{x}": v for x, v in p.items()})
        if not recs:
            recs.append("- " + INTERP["part_rec"][lang])
        find = T["c_find"][lang].format(nm=nm, roles=sep(lang, True).join(roles))
        return self._structured(q, lang, "pays", T["c_title"][lang].format(nm=nm, k=k),
                                [find, "\n".join(data), " ".join(interp), "\n".join(recs), T["c_lim"][lang].format(src=sep(lang).join(src))],
                                src, facts, ("dependances", k))

    def compare(self, q, lang, a, b):
        fa, fb = self._country_facts(a, lang), self._country_facts(b, lang)
        na, nb = self.nm(a, lang), self.nm(b, lang)
        dash = "—"

        def col(cf):
            d, c, p = cf.get("dom", {}), cf.get("cand", {}), cf.get("part", {})
            return [p.get("m", dash), p.get("n", dash), str(d.get("a", 0)), str(d.get("e", 0)), d.get("c", dash),
                    str(c.get("g", 0)), str(c.get("h", 0)), c.get("i", dash), c.get("j", dash), str(c.get("k", dash))]
        rows = T["cmp_rows"][lang]
        ca, cb = col(fa), col(fb)
        table = f"| {rows[0]} | {na} | {nb} |\n|---|---:|---:|\n" + "\n".join(f"| {r} | {x} | {y} |" for r, x, y in zip(rows[1:], ca, cb))
        facts = {f"a{i}": v for i, v in enumerate(ca)} | {f"b{i}": v for i, v in enumerate(cb)} | dict(na=na, nb=nb)
        find = T["cmp_find"][lang].format(a=na, b=nb, ma=fa.get("part", {}).get("m", dash), mb=fb.get("part", {}).get("m", dash))
        da, db = fa.get("dom", {}).get("a", 0), fb.get("dom", {}).get("a", 0)
        sa, sb = fa.get("cand", {}).get("score", -1), fb.get("cand", {}).get("score", -1)
        interp = INTERP["cmp_int"][lang].format(x=na if da >= db else nb, y=na if sa >= sb else nb)
        src = ["recommendations/supplier_recommendations.csv", "spatial_queries/aggregation_alternative_supplier_spatial_context.csv",
               "spatial_queries/aggregation_case_partner_spatial_context.csv"]
        return self._structured(q, lang, "comparaison", T["cmp_title"][lang].format(a=na, b=nb),
                                [find, table, interp, "- " + INTERP["cmp_rec"][lang], T["cmp_lim"][lang].format(src=sep(lang).join(src))],
                                src, facts, ("dependances", a))

    def scenario(self, q, lang, sc):
        s = self.csumm.loc[sc]
        t = self.csub[self.csub.scenario.eq(sc)].nlargest(3, "allocated_usd")
        top = self.cprod[self.cprod.scenario.eq(sc)].nlargest(3, "gap_usd")
        src = ["crisis/crisis_scenario_summary.csv", "crisis/crisis_substitute_suppliers.csv", "crisis/crisis_product_results.csv"]
        names = [self.nm(x.candidate_country_key, lang) if x.candidate_country_key in self.name_of or x.candidate_country_key in AR_NAMES
                 else x.candidate_name for x in t.itertuples()]
        f = dict(name=SCEN[sc][lang], a=int(s.affected_products), lost=mdusd(s.lost_usd, lang), subs=mdusd(s.substituted_usd, lang),
                 gap=mdusd(s.gap_usd, lang), cov=pct(s.coverage_pct), hb=th(s.weighted_hhi_before), ha=th(s.weighted_hhi_after),
                 top_subs=sep(lang).join(f"{nmx} ({musd(x.allocated_usd, lang)})" for nmx, x in zip(names, t.itertuples())),
                 top_gaps=sep(lang).join(f"{x.hs6} ({musd(x.gap_usd, lang)})" for x in top.itertuples()),
                 codes=sep(lang).join(top.hs6), names=sep(lang).join(names), src=sep(lang).join(src))
        interp = [INTERP["sc_high" if s.coverage_pct >= 95 else "sc_mid" if s.coverage_pct >= 90 else "sc_low"][lang]]
        if s.weighted_hhi_after < s.weighted_hhi_before:
            interp.append(INTERP["hhi_down"][lang])
        return self._structured(q, lang, "scenario", T["s_title"][lang].format(**f),
                                [T["s_find"][lang].format(**f), T["s_data"][lang].format(**f), " ".join(interp),
                                 "- " + T["s_rec"][lang].format(**f), T["s_lim"][lang].format(**f)], src, f, ("crise", sc))

    def top(self, q, lang, k):
        k = max(1, min(k, 50))
        t = self.r.nsmallest(k, "risk_rank")
        facts, lines = {"k": k}, []
        for x in t.itertuples():
            partner = self.nm(x.dominant_partner_key, lang) if x.dominant_partner_key in self.name_of else x.dominant_partner_name
            f = dict(rank=int(x.risk_rank), hs6=x.hs6, desc=x.product_description[:70], partner=partner, cr1=pct(x.cr1_pct),
                     cov=pct(x.s5_coverage_pct), score=f"{x.risk_score:.1f}")
            facts[f"p{x.risk_rank}"] = " | ".join(str(v) for v in f.values())
            lines.append(T["top_line"][lang].format(**f))
        vc = t.dominant_partner_key.value_counts()
        crit, x90 = int(t.risk_class.eq("critique").sum()), int((t.cr1_pct > 90).sum())
        facts.update(crit=crit, pc=int(vc.iloc[0]), x=x90)
        src = ["recommendations/product_risk_scores.csv", "recommendations/risk_weight_sensitivity.csv"]
        return self._structured(q, lang, "classement", T["top_head"][lang].format(k=k),
                                [T["top_find"][lang].format(k=k, crit=crit, p=self.nm(vc.index[0], lang), pc=int(vc.iloc[0])), "\n".join(lines),
                                 T["top_int"][lang].format(x=x90, k=k), "- " + T["top_rec"][lang], T["top_lim"][lang].format(src=sep(lang).join(src))],
                                src, facts, ("dependances", None))

    def method(self, q, lang):
        w = sep(lang).join(f"{IND[k][lang] if k in IND else k} {100 * v:.0f} %" for k, v in self.weights.items())
        src = ["recommendations/knowledge_base.json", "recommendations/risk_weight_sensitivity.csv", "crisis/crisis_assumptions.csv"]
        f = dict(w=w, sp=f"{self.gsum.min_spearman:.2f}", t50=int(self.gsum.top50_stable_all_weight_sets), src=sep(lang).join(src))
        return self._structured(q, lang, "methode", T["m_title"][lang],
                                [T["m_find"][lang], T["m_data"][lang].format(**f), T["m_int"][lang].format(**f), "- " + T["m_rec"][lang],
                                 T["m_lim"][lang].format(**f)], src, f, ("perf", None))


def _to_num(s: str) -> float:
    return float(re.sub(r"[   ]", "", s).replace(",", "."))


def ungrounded_numbers(answer: dict) -> list[str]:
    """Nombres du texte absents des faits renvoyés et des constantes déclarées (liste vide = réponse ancrée)."""
    fact_txt = " | ".join(str(v) for v in answer["facts"].values())  # séparateur non numérique : évite de fusionner deux faits voisins
    allowed = {round(_to_num(x), 2) for x in NUM.findall(fact_txt)} | {float(c) for c in DECLARED_CONSTANTS}
    allowed |= {round(float(v), 2) for v in answer["facts"].values() if isinstance(v, (int, float))}
    return [x.strip() for x in NUM.findall(answer["answer"]) if round(_to_num(x), 2) not in allowed]
