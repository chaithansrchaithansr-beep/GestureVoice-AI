from __future__ import annotations

import html
import logging
import re
from typing import Optional
import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.entities import Translation

logger = logging.getLogger(__name__)

# Extensible language registry — adding a language only requires appending here
SUPPORTED_LANGUAGES: dict[str, dict[str, str]] = {
    "en": {"name": "English", "native_name": "English", "bcp47": "en-US"},
    "kn": {"name": "Kannada", "native_name": "ಕನ್ನಡ", "bcp47": "kn-IN"},
    "hi": {"name": "Hindi", "native_name": "हिन्दी", "bcp47": "hi-IN"},
    "te": {"name": "Telugu", "native_name": "తెలుగు", "bcp47": "te-IN"},
    "ta": {"name": "Tamil", "native_name": "தமிழ்", "bcp47": "ta-IN"},
    "ml": {"name": "Malayalam", "native_name": "മലയാളം", "bcp47": "ml-IN"},
    "mr": {"name": "Marathi", "native_name": "मराठी", "bcp47": "mr-IN"},
    "bn": {"name": "Bengali", "native_name": "বাংলা", "bcp47": "bn-IN"},
    "gu": {"name": "Gujarati", "native_name": "ગુજરાતી", "bcp47": "gu-IN"},
    "pa": {"name": "Punjabi", "native_name": "ਪੰਜਾਬੀ", "bcp47": "pa-IN"},
    "ur": {"name": "Urdu", "native_name": "اردو", "bcp47": "ur-PK"},
    "es": {"name": "Spanish", "native_name": "Español", "bcp47": "es-ES"},
    "fr": {"name": "French", "native_name": "Français", "bcp47": "fr-FR"},
    "de": {"name": "German", "native_name": "Deutsch", "bcp47": "de-DE"},
    "ar": {"name": "Arabic", "native_name": "العربية", "bcp47": "ar-SA"},
    "ja": {"name": "Japanese", "native_name": "日本語", "bcp47": "ja-JP"},
    "zh": {"name": "Chinese", "native_name": "中文", "bcp47": "zh-CN"},
}

NON_LATIN_SCRIPT_RANGES: dict[str, tuple[int, int]] = {
    "kn": (0x0C80, 0x0CFF),
    "hi": (0x0900, 0x097F),
    "mr": (0x0900, 0x097F),
    "te": (0x0C00, 0x0C7F),
    "ta": (0x0B80, 0x0BFF),
    "ml": (0x0D00, 0x0D7F),
    "bn": (0x0980, 0x09FF),
    "gu": (0x0A80, 0x0AFF),
    "pa": (0x0A00, 0x0A7F),
    "ur": (0x0600, 0x06FF),
    "ar": (0x0600, 0x06FF),
    "ja": (0x3040, 0x9FFF),
    "zh": (0x4E00, 0x9FFF),
}

# Verified offline phrasebook for common assistive, daily, medical & emergency phrases across all 17 languages
OFFLINE_PHRASEBOOK: dict[str, dict[str, str]] = {
    "i need water": {
        "kn": "ನನಗೆ ನೀರು ಬೇಕು.",
        "hi": "मुझे पानी चाहिए।",
        "te": "నాకు నీరు కావాలి.",
        "ta": "எனக்கு தண்ணீர் வேண்டும்.",
        "ml": "എനിക്ക് വെള്ളം വേണം.",
        "mr": "मला पाणी हवे आहे.",
        "bn": "আমার জল চাই।",
        "gu": "મને પાણી જોઈએ છે.",
        "pa": "ਮੈਨੂੰ ਪਾਣੀ ਚਾਹੀਦਾ ਹੈ।",
        "ur": "مجھے پانی چاہیے۔",
        "es": "Necesito agua.",
        "fr": "J'ai besoin d'eau.",
        "de": "Ich brauche Wasser.",
        "ar": "أحتاج إلى ماء.",
        "ja": "お水が必要です。",
        "zh": "我需要水。",
    },
    "i need help": {
        "kn": "ನನಗೆ ಸಹಾಯ ಬೇಕು.",
        "hi": "मुझे मदद चाहिए।",
        "te": "నాకు సహాయం కావాలి.",
        "ta": "எனக்கு உதவி வேண்டும்.",
        "ml": "എനിക്ക് സഹായം വേണം.",
        "mr": "मला मदत हवी आहे.",
        "bn": "আমার সাহায্য দরকার।",
        "gu": "મને મદદ જોઈએ છે.",
        "pa": "ਮੈਨੂੰ ਮਦਦ ਚਾਹੀਦੀ ਹੈ।",
        "ur": "مجھے مدد چاہیے۔",
        "es": "Necesito ayuda.",
        "fr": "J'ai besoin d'aide.",
        "de": "Ich brauche Hilfe.",
        "ar": "أحتاج إلى مساعدة.",
        "ja": "助けが必要です。",
        "zh": "我需要帮助。",
    },
    "i am hungry": {
        "kn": "ನನಗೆ ಹಸಿವಾಗಿದೆ.",
        "hi": "मुझे भूख लगी है।",
        "te": "నాకు ఆకలిగా ఉంది.",
        "ta": "எனக்கு பசிக்கிறது.",
        "ml": "എനിക്ക് വിശക്കുന്നു.",
        "mr": "मला भूक लागली आहे.",
        "bn": "আমার খিদে পেয়েছে।",
        "gu": "મને ભૂખ લાગી છે.",
        "pa": "ਮੈਨੂੰ ਭੁੱਖ ਲੱਗੀ ਹੈ।",
        "ur": "مجھے بھوک لگی ہے۔",
        "es": "Tengo hambre.",
        "fr": "J'ai faim.",
        "de": "Ich habe Hunger.",
        "ar": "أنا جائع.",
        "ja": "お腹が空きました。",
        "zh": "我饿了。",
    },
    "i am thirsty": {
        "kn": "ನನಗೆ ಬಾಯಾರಿಕೆಯಾಗಿದೆ.",
        "hi": "मुझे प्यास लगी है।",
        "te": "నాకు దాహంగా ఉంది.",
        "ta": "எனக்கு தாகமாக உள்ளது.",
        "ml": "എനിക്ക് ദാഹിക്കുന്നു.",
        "mr": "मला तहान लागली आहे.",
        "bn": "আমার তৃষ্ণা পেয়েছে।",
        "gu": "મને તરસ લાગી છે.",
        "pa": "ਮੈਨੂੰ ਪਿਆਸ ਲੱਗੀ ਹੈ।",
        "ur": "مجھے پیاس لگی ہے۔",
        "es": "Tengo sed.",
        "fr": "J'ai soif.",
        "de": "Ich habe Durst.",
        "ar": "أنا عطشان.",
        "ja": "喉が渇きました。",
        "zh": "我口渴。",
    },
    "i am feeling uncomfortable": {
        "kn": "ನನಗೆ ಅಸ್ವಸ್ಥತೆ ಅನಿಸುತ್ತಿದೆ.",
        "hi": "मुझे असहज महसूस हो रहा है।",
        "te": "నాకు అసౌకర్యంగా ఉంది.",
        "ta": "எனக்கு அசௌகரியமாக உள்ளது.",
        "ml": "എനിക്ക് അസ്വസ്ഥത തോന്നുന്നു.",
        "mr": "मला अस्वस्थ वाटत आहे.",
        "bn": "আমার অস্বস্তি লাগছে।",
        "gu": "મને અસ્વસ્થતા લાગે છે.",
        "pa": "ਮੈਨੂੰ ਬੇਚੈਨੀ ਮਹਿਸੂਸ ਹੋ ਰਹੀ ਹੈ।",
        "ur": "مجھے بے چینی محسوس ہو رہی ہے۔",
        "es": "Me siento incómodo.",
        "fr": "Je ne me sens pas à l'aise.",
        "de": "Ich fühle mich unwohl.",
        "ar": "أشعر بعدم الارتياح.",
        "ja": "気分が良くありません。",
        "zh": "我感觉不舒服。",
    },
    "please call my family": {
        "kn": "ದಯವಿಟ್ಟು ನನ್ನ ಕುಟುಂಬದವರಿಗೆ ಕರೆ ಮಾಡಿ.",
        "hi": "कृपया मेरे परिवार को कॉल करें।",
        "te": "దయచేసి మా కుటుంబానికి ఫోన్ చేయండి.",
        "ta": "தயவுசெய்து என் குடும்பத்திற்கு அழைக்கவும்.",
        "ml": "ദയവായി എന്റെ കുടുംബത്തെ വിളിക്കൂ.",
        "mr": "कृपया माझ्या कुटुंबाला कॉल करा.",
        "bn": "দয়া করে আমার পরিবারকে কল করুন।",
        "gu": "કૃપા કરીને મારા પરિવારને કોલ કરો.",
        "pa": "ਕਿਰਪਾ ਕਰਕੇ ਮੇਰੇ ਪਰਿਵਾਰ ਨੂੰ ਕਾਲ ਕਰੋ।",
        "ur": "براہ کرم میرے خاندان کو کال کریں۔",
        "es": "Por favor llama a mi familia.",
        "fr": "Veuillez appeler ma famille.",
        "de": "Bitte rufen Sie meine Familie an.",
        "ar": "من فضلك اتصل بعائلتي.",
        "ja": "家族に電話してください。",
        "zh": "请给我的家人打电话。",
    },
    "i need a doctor": {
        "kn": "ನನಗೆ ವೈದ್ಯರ ಅಗತ್ಯವಿದೆ.",
        "hi": "मुझे डॉक्टर की ज़रूरत है।",
        "te": "నాకు డాక్టర్ కావాలి.",
        "ta": "எனக்கு மருத்துவர் வேண்டும்.",
        "ml": "എനിക്ക് ഡോക്ടറെ വേണം.",
        "mr": "मला डॉक्टरांची गरज आहे.",
        "bn": "আমার ডাক্তার দরকার।",
        "gu": "મને ડૉક્ટરની જરૂર છે.",
        "pa": "ਮੈਨੂੰ ਡਾਕਟਰ ਦੀ ਲੋੜ ਹੈ।",
        "ur": "مجھے ڈاکٹر کی ضرورت ہے۔",
        "es": "Necesito un médico.",
        "fr": "J'ai besoin d'un médecin.",
        "de": "Ich brauche einen Arzt.",
        "ar": "أحتاج إلى طبيب.",
        "ja": "医者が必要です。",
        "zh": "我需要看医生。",
    },
    "thank you": {
        "kn": "ಧನ್ಯವಾದಗಳು.",
        "hi": "धन्यवाद।",
        "te": "ధನ್ಯవాదాలు.",
        "ta": "நன்றி.",
        "ml": "നന്ദി.",
        "mr": "धन्यवाद.",
        "bn": "ধন্যবাদ।",
        "gu": "આભાર.",
        "pa": "ਧੰਨਵਾਦ।",
        "ur": "شکریہ۔",
        "es": "Gracias.",
        "fr": "Merci.",
        "de": "Danke schön.",
        "ar": "شكراً لك.",
        "ja": "ありがとうございます。",
        "zh": "谢谢。",
    },
    "yes": {
        "kn": "ಹೌದು.",
        "hi": "हाँ।",
        "te": "అవును.",
        "ta": "ஆம்.",
        "ml": "അതെ.",
        "mr": "होय.",
        "bn": "হ্যাঁ।",
        "gu": "હા.",
        "pa": "ਹਾਂ।",
        "ur": "جی ہاں۔",
        "es": "Sí.",
        "fr": "Oui.",
        "de": "Ja.",
        "ar": "نعم.",
        "ja": "はい。",
        "zh": "是的。",
    },
    "no": {
        "kn": "ಇಲ್ಲ.",
        "hi": "नहीं।",
        "te": "కాదు.",
        "ta": "இல்லை.",
        "ml": "ഇല്ല.",
        "mr": "नाही.",
        "bn": "না।",
        "gu": "ના.",
        "pa": "ਨਹੀਂ।",
        "ur": "نہیں۔",
        "es": "No.",
        "fr": "Non.",
        "de": "Nein.",
        "ar": "لا.",
        "ja": "いいえ。",
        "zh": "不是。",
    },
    "hello": {
        "kn": "ನಮಸ್ಕಾರ.",
        "hi": "नमस्ते।",
        "te": "నమస్కారం.",
        "ta": "வணக்கம்.",
        "ml": "നമസ്കാരം.",
        "mr": "नमस्कार.",
        "bn": "হ্যালো।",
        "gu": "નમસ્તે.",
        "pa": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ।",
        "ur": "السلام علیکم۔",
        "es": "Hola.",
        "fr": "Bonjour.",
        "de": "Hallo.",
        "ar": "مرحباً.",
        "ja": "こんにちは。",
        "zh": "你好。",
    },
    "hello how are you": {
        "kn": "ನಮಸ್ಕಾರ, ನೀವು ಹೇಗಿದ್ದೀರಿ?",
        "hi": "नमस्ते, आप कैसे हैं?",
        "te": "నమస్కారం, మీరు ఎలా ఉన్నారు?",
        "ta": "வணக்கம், நீங்கள் எப்படி இருக்கிறீர்கள்?",
        "ml": "നമസ്കാരം, സുഖമാണോ?",
        "mr": "नमस्कार, तुम्ही कसे आहात?",
        "bn": "হ্যালো, আপনি কেমন আছেন?",
        "gu": "નમસ્તે, તમે કેમ છો?",
        "pa": "ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਤੁਸੀਂ ਕਿਵੇਂ ਹੋ?",
        "ur": "السلام علیکم، آپ کیسے ہیں؟",
        "es": "Hola, ¿cómo estás?",
        "fr": "Bonjour, comment allez-vous ?",
        "de": "Hallo, wie geht es Ihnen?",
        "ar": "مرحباً، كيف حالك؟",
        "ja": "こんにちは、お元気ですか？",
        "zh": "你好，你好吗？",
    },
    "i need medicine": {
        "kn": "ನನಗೆ ಔಷಧಿ ಬೇಕು.",
        "hi": "मुझे दवाई चाहिए।",
        "te": "నాకు మందులు కావాలి.",
        "ta": "எனக்கு மருந்து வேண்டும்.",
        "ml": "എനിക്ക് മരുന്ന് വേണം.",
        "mr": "मला औषध हवे आहे.",
        "bn": "আমার ওষুধ দরকার।",
        "gu": "મને દવા જોઈએ છે.",
        "pa": "ਮੈਨੂੰ ਦਵਾਈ ਚਾਹੀਦੀ ਹੈ।",
        "ur": "مجھے دوائی چاہیے۔",
        "es": "Necesito medicina.",
        "fr": "J'ai besoin de médicaments.",
        "de": "Ich brauche Medizin.",
        "ar": "أحتاج إلى دواء.",
        "ja": "薬が必要です。",
        "zh": "我需要药。",
    },
    "please wait a moment": {
        "kn": "ದಯವಿಟ್ಟು ಸ್ವಲ್ಪ ನಿಲ್ಲಿ.",
        "hi": "कृपया एक मिनट रुकें।",
        "te": "దయచేసి ఒక్క నిమిషం ఆగండి.",
        "ta": "தயவுசெய்து ஒரு நிமிடம் காத்திருங்கள்.",
        "ml": "ദയവായി ഒരു നിമിഷം കാത്തിരിക്കൂ.",
        "mr": "कृपया थोडा वेळ थांबा.",
        "bn": "অনুগ্রহ করে একটু অপেক্ষা করুন।",
        "gu": "કૃપા કરીને થોડી વાર રાહ જુઓ.",
        "pa": "ਕਿਰਪਾ ਕਰਕੇ ਇੱਕ ਪਲ ਰੁਕੋ।",
        "ur": "براہ کرم ایک لمحہ انتظار کریں۔",
        "es": "Por favor espera un momento.",
        "fr": "Veuillez patienter un instant.",
        "de": "Bitte warten Sie einen Moment.",
        "ar": "من فضلك انتظر لحظة.",
        "ja": "少々お待ちください。",
        "zh": "请稍等一下。",
    },
    "good morning": {
        "kn": "ಶುಭೋದಯ.",
        "hi": "सुप्रभात।",
        "te": "శుభోదయం.",
        "ta": "காலை வணக்கம்.",
        "ml": "സുപ്രഭാതം.",
        "mr": "सुप्रभात.",
        "bn": "সুপ্রভাত।",
        "gu": "સુપ્રભાત.",
        "pa": "ਸ਼ੁਭ ਸਵੇਰ।",
        "ur": "صبح بخیر۔",
        "es": "Buenos días.",
        "fr": "Bonjour.",
        "de": "Guten Morgen.",
        "ar": "صباح الخير.",
        "ja": "おはようございます。",
        "zh": "早上好。",
    },
    "i am fine": {
        "kn": "ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ.",
        "hi": "मैं ठीक हूँ।",
        "te": "నేను బాగున్నాను.",
        "ta": "நான் நலமாக இருக்கிறேன்.",
        "ml": "എനിക്ക് സുഖമാണ്.",
        "mr": "मी ठीक आहे.",
        "bn": "আমি ভালো আছি।",
        "gu": "હું મજામાં છું.",
        "pa": "ਮੈਂ ਠੀਕ ਹਾਂ।",
        "ur": "میں ٹھیک ہوں۔",
        "es": "Estoy bien.",
        "fr": "Je vais bien.",
        "de": "Mir geht es gut.",
        "ar": "أنا بخير.",
        "ja": "元気です。",
        "zh": "我很好。",
    },
    "please speak slowly": {
        "kn": "ದಯವಿಟ್ಟು ನಿಧಾನವಾಗಿ ಮಾತನಾಡಿ.",
        "hi": "कृपया धीरे बोलें।",
        "te": "దయచేసి నెమ్మదిగా మాట్లాడండి.",
        "ta": "தயவுசெய்து மெதுவாகப் பேசுங்கள்.",
        "ml": "ദയവായി പതുക്കെ സംസാരിക്കൂ.",
        "mr": "कृपया हळू बोला.",
        "bn": "দয়া করে ধীরে কথা বলুন।",
        "gu": "કૃપા કરીને ધીમે બોલો.",
        "pa": "ਕਿਰਪਾ ਕਰਕੇ ਹੌਲੀ ਬੋਲੋ।",
        "ur": "براہ کرم آہستہ بولیں۔",
        "es": "Por favor habla despacio.",
        "fr": "Veuillez parler lentement.",
        "de": "Bitte sprechen Sie langsam.",
        "ar": "من فضلك تحدث ببطء.",
        "ja": "ゆっくり話してください。",
        "zh": "请说慢一点。",
    },
    "i need to use the restroom": {
        "kn": "ನನಗೆ ಶೌಚಾಲಯಕ್ಕೆ ಹೋಗಬೇಕು.",
        "hi": "मुझे शौचालय जाना है।",
        "te": "నేను వాష్‌రూమ్‌కు వెళ్ళాలి.",
        "ta": "நான் கழிவறைக்கு செல்ல வேண்டும்.",
        "ml": "എനിക്ക് ശൗചാലയത്തിൽ പോകണം.",
        "mr": "मला स्वच्छतागृहात जायचे आहे.",
        "bn": "আমাকে বাথরুমে যেতে হবে।",
        "gu": "મારે વોશરૂમ જવું છે.",
        "pa": "ਮੈਨੂੰ ਬਾਥਰੂਮ ਜਾਣਾ ਹੈ।",
        "ur": "مجھے واش روم جانا ہے۔",
        "es": "Necesito ir al baño.",
        "fr": "J'ai besoin d'aller aux toilettes.",
        "de": "Ich muss auf die Toilette.",
        "ar": "أحتاج إلى استخدام الحمام.",
        "ja": "トイレに行きたいです。",
        "zh": "我需要去洗手间。",
    },
    "i am in pain": {
        "kn": "ನನಗೆ ನೋವಾಗುತ್ತಿದೆ.",
        "hi": "मुझे दर्द हो रहा है।",
        "te": "నాకు నొప్పిగా ఉంది.",
        "ta": "எனக்கு வலிக்கிறது.",
        "ml": "എനിക്ക് വേദനയുണ്ട്.",
        "mr": "मला वेदना होत आहेत.",
        "bn": "আমার ব্যথা হচ্ছে।",
        "gu": "મને દુખાવો થાય છે.",
        "pa": "ਮੈਨੂੰ ਦਰਦ ਹੋ ਰਿਹਾ ਹੈ।",
        "ur": "مجھے درد ہو رہا ہے۔",
        "es": "Tengo dolor.",
        "fr": "J'ai mal.",
        "de": "Ich habe Schmerzen.",
        "ar": "أشعر بألم.",
        "ja": "痛みがあります。",
        "zh": "我很痛。",
    },
    "good night": {
        "kn": "ಶುಭ ರಾತ್ರಿ.",
        "hi": "शुभ रात्रि।",
        "te": "శుభ రాత్రి.",
        "ta": "இனிய இரவு வணக்கம்.",
        "ml": "ശുഭ രാത്രി.",
        "mr": "शुभ रात्री.",
        "bn": "শুভ রাত্রি।",
        "gu": "શુભ રાત્રિ.",
        "pa": "ਸ਼ੁਭ ਰਾਤ।",
        "ur": "شب بخیر۔",
        "es": "Buenas noches.",
        "fr": "Bonne nuit.",
        "de": "Gute Nacht.",
        "ar": "تصبح على خير.",
        "ja": "おやすみなさい。",
        "zh": "晚安。",
    },
    "i am tired": {
        "kn": "ನನಗೆ ತುಂಬಾ ಸುಸ್ತಾಗಿದೆ.",
        "hi": "मैं थक गया हूँ।",
        "te": "నేను అలసిపోయాను.",
        "ta": "நான் சோர்வாக இருக்கிறேன்.",
        "ml": "എനിക്ക് ക്ഷീണമുണ്ട്.",
        "mr": "मी थकलो आहे.",
        "bn": "আমি ক্লান্ত।",
        "gu": "હું થાકી ગયો છું.",
        "pa": "ਮੈਂ ਥੱਕ ਗਿਆ ਹਾਂ।",
        "ur": "میں تھک گیا ہوں۔",
        "es": "Estoy cansado.",
        "fr": "Je suis fatigué.",
        "de": "Ich bin müde.",
        "ar": "أنا متعب.",
        "ja": "疲れました。",
        "zh": "我累了。",
    },
    "please help me": {
        "kn": "ದಯವಿಟ್ಟು ನನಗೆ ಸಹಾಯ ಮಾಡಿ.",
        "hi": "कृपया मेरी मदद करें।",
        "te": "దయచేసి నాకు సహాయం చేయండి.",
        "ta": "தயவுசெய்து எனக்கு உதவுங்கள்.",
        "ml": "ദയവായി എന്നെ സഹായിക്കൂ.",
        "mr": "कृपया मला मदत करा.",
        "bn": "দয়া করে আমাকে সাহায্য করুন।",
        "gu": "કૃપા કરીને મને મદદ કરો.",
        "pa": "ਕਿਰਪਾ ਕਰਕੇ ਮੇਰੀ ਮਦਦ ਕਰੋ।",
        "ur": "براہ کرم میری مدد کریں۔",
        "es": "Por favor ayúdame.",
        "fr": "S'il vous plaît aidez-moi.",
        "de": "Bitte helfen Sie mir.",
        "ar": "من فضلك ساعدني.",
        "ja": "助けてください。",
        "zh": "请帮帮我。",
    },
    "emergency i need urgent medical help": {
        "kn": "ತುರ್ತು ಪರಿಸ್ಥಿತಿ! ನನಗೆ ತಕ್ಷಣ ವೈದ್ಯಕೀಯ ಸಹಾಯ ಬೇಕು.",
        "hi": "आपातकाल! मुझे तुरंत चिकित्सा सहायता चाहिए।",
        "te": "అత్యవసరం! నాకు వెంటనే వైద్య సహాయం కావాలి.",
        "ta": "அவசரம்! எனக்கு உடனடி மருத்துவ உதவி வேண்டும்.",
        "ml": "അടിയന്തിരം! എനിക്ക് ഉടൻ വൈദ്യസഹായം വേണം.",
        "mr": "आणीबाणी! मला तातडीची वैद्यकीय मदत हवी आहे.",
        "bn": "জরুরি অবস্থা! আমার অবিলম্বে চিকিৎসা সহায়তা প্রয়োজন।",
        "gu": "કટોકટી! મને તાત્કાલિક તબીબી મદદની જરૂર છે.",
        "pa": "ਐਮਰਜੈਂਸੀ! ਮੈਨੂੰ ਤੁਰੰਤ ਡਾਕਟਰੀ ਮਦਦ ਚਾਹੀਦੀ ਹੈ।",
        "ur": "ہنگامی صورتحال! مجھے فوری طبی مدد کی ضرورت ہے۔",
        "es": "¡Emergencia! Necesito ayuda médica urgente.",
        "fr": "Urgence ! J'ai besoin d'une aide médicale urgente.",
        "de": "Notfall! Ich brauche dringend medizinische Hilfe.",
        "ar": "طوارئ! أحتاج إلى مساعدة طبية عاجلة.",
        "ja": "緊急事態です！至急医療支援が必要です。",
        "zh": "紧急情况！我需要紧急医疗救助。",
    },
}


def _normalize_phrase_key(text: str) -> str:
    return re.sub(r"[^\w\s]", "", text.lower()).strip()


def _detect_script_language(text: str) -> str:
    """Detect non-Latin script language code for fallback providers that need an explicit source."""
    for ch in text:
        cp = ord(ch)
        if 0x0C80 <= cp <= 0x0CFF:
            return "kn"
        if 0x0900 <= cp <= 0x097F:
            return "hi"
        if 0x0C00 <= cp <= 0x0C7F:
            return "te"
        if 0x0B80 <= cp <= 0x0BFF:
            return "ta"
        if 0x0D00 <= cp <= 0x0D7F:
            return "ml"
        if 0x0980 <= cp <= 0x09FF:
            return "bn"
        if 0x0A80 <= cp <= 0x0AFF:
            return "gu"
        if 0x0A00 <= cp <= 0x0A7F:
            return "pa"
        if 0x0600 <= cp <= 0x06FF:
            return "ar"
        if 0x3040 <= cp <= 0x30FF:
            return "ja"
        if 0x4E00 <= cp <= 0x9FFF:
            return "zh"
    return "en"


def _is_valid_translation(source_text: str, translated_text: str, target_language: str) -> bool:
    """Reject garbage, error strings, or wrong-script responses from free translation APIs."""
    cleaned = translated_text.strip()
    if not cleaned:
        return False
    upper = cleaned.upper()
    if any(err in upper for err in ("MYMEMORY WARNING", "INVALID LANGUAGE", "PLEASE SELECT", "QUERY LENGTH LIMIT")):
        return False
    if target_language in NON_LATIN_SCRIPT_RANGES:
        lo, hi = NON_LATIN_SCRIPT_RANGES[target_language]
        has_target_script = any(lo <= ord(c) <= hi for c in cleaned)
        if not has_target_script and len(source_text) > 2:
            return False
    return True


def translate_text(
    db: Session,
    text: str,
    target_language: str,
    source_language: str = "auto",
    gesture_id: Optional[int] = None,
    offline_only: bool = False,
    force_refresh: bool = False,
) -> dict:
    clean_text = text.strip()
    src_lang = source_language or "auto"

    if (src_lang != "auto" and target_language == src_lang) or not clean_text:
        return {
            "source_text": clean_text,
            "source_language": src_lang,
            "target_language": target_language,
            "translated_text": clean_text,
            "provider": "identity",
            "cached": True,
            "is_fallback_untranslated": False,
            "warning": None,
        }

    # 1. Check built-in verified offline phrasebook FIRST (always accurate)
    phrase_key = _normalize_phrase_key(clean_text)
    if src_lang in ("en", "auto") and phrase_key in OFFLINE_PHRASEBOOK:
        localized = OFFLINE_PHRASEBOOK[phrase_key].get(target_language)
        if localized:
            _save_cache(db, clean_text, src_lang, target_language, localized, "offline_phrasebook", gesture_id, overwrite=True)
            return {
                "source_text": clean_text,
                "source_language": src_lang,
                "target_language": target_language,
                "translated_text": localized,
                "provider": "verified_phrasebook",
                "cached": False,
                "is_fallback_untranslated": False,
                "warning": None,
            }

    # 2. Check DB cache (ignoring stale/invalid cached rows and respecting force_refresh)
    if not force_refresh:
        cached_row = (
            db.query(Translation)
            .filter(
                Translation.source_text == clean_text,
                Translation.source_language == src_lang,
                Translation.target_language == target_language,
            )
            .first()
        )
        if cached_row and _is_valid_translation(clean_text, cached_row.translated_text, target_language):
            return {
                "source_text": clean_text,
                "source_language": src_lang,
                "target_language": target_language,
                "translated_text": cached_row.translated_text,
                "provider": f"cache:{cached_row.provider}",
                "cached": True,
                "is_fallback_untranslated": False,
                "warning": None,
            }

    settings = get_settings()
    if offline_only or settings.TRANSLATION_PROVIDER == "offline_only":
        return {
            "source_text": clean_text,
            "source_language": src_lang,
            "target_language": target_language,
            "translated_text": clean_text,
            "provider": "offline_fallback",
            "cached": False,
            "is_fallback_untranslated": True,
            "warning": "Offline mode active and no cached translation exists for this custom phrase; displaying original text.",
        }

    # 3. Try live translation providers in priority chain with output validation
    translated: Optional[str] = None
    used_provider = settings.TRANSLATION_PROVIDER

    if settings.TRANSLATION_PROVIDER == "google" and settings.GOOGLE_TRANSLATE_API_KEY:
        try:
            cand = _translate_google(clean_text, src_lang, target_language, settings.GOOGLE_TRANSLATE_API_KEY)
            if cand and _is_valid_translation(clean_text, cand, target_language):
                translated = cand
                used_provider = "google_translate"
        except Exception as exc:
            logger.warning("Google Cloud Translate error: %s", exc)
    elif settings.TRANSLATION_PROVIDER == "libretranslate" and settings.LIBRETRANSLATE_URL:
        try:
            cand = _translate_libre(
                clean_text, src_lang, target_language, settings.LIBRETRANSLATE_URL, settings.LIBRETRANSLATE_API_KEY
            )
            if cand and _is_valid_translation(clean_text, cand, target_language):
                translated = cand
                used_provider = "libretranslate"
        except Exception as exc:
            logger.warning("LibreTranslate error: %s", exc)

    if not translated:
        try:
            explicit_src = _detect_script_language(clean_text) if src_lang == "auto" else src_lang
            if explicit_src == target_language and src_lang == "auto":
                return {
                    "source_text": clean_text,
                    "source_language": explicit_src,
                    "target_language": target_language,
                    "translated_text": clean_text,
                    "provider": "identity_detected",
                    "cached": False,
                    "is_fallback_untranslated": False,
                    "warning": None,
                }
            cand = _translate_google_gtx(clean_text, explicit_src, target_language)
            if cand and _is_valid_translation(clean_text, cand, target_language):
                translated = cand
                used_provider = "google_neural"
        except Exception as exc:
            logger.warning("Google web translate fallback error: %s", exc)

    if not translated:
        try:
            from deep_translator import GoogleTranslator

            dt_src = _detect_script_language(clean_text) if src_lang == "auto" else src_lang
            dt_target = "zh-CN" if target_language == "zh" else target_language
            dt_source = "zh-CN" if dt_src == "zh" else dt_src
            cand = GoogleTranslator(source=dt_source, target=dt_target).translate(clean_text)
            if cand and _is_valid_translation(clean_text, cand, target_language):
                translated = cand
                used_provider = "deep_google"
        except Exception as exc:
            logger.warning("deep-translator fallback error: %s", exc)

    if not translated:
        try:
            mm_src = _detect_script_language(clean_text) if src_lang == "auto" else src_lang
            if mm_src != target_language:
                cand = _translate_mymemory(clean_text, mm_src, target_language)
                if cand and _is_valid_translation(clean_text, cand, target_language):
                    translated = cand
                    used_provider = "mymemory"
        except Exception as exc:
            logger.warning("MyMemory translate fallback error: %s", exc)

    if translated and translated.strip():
        cleaned_out = html.unescape(translated.strip())
        _save_cache(db, clean_text, src_lang, target_language, cleaned_out, used_provider, gesture_id, overwrite=force_refresh)
        return {
            "source_text": clean_text,
            "source_language": src_lang,
            "target_language": target_language,
            "translated_text": cleaned_out,
            "provider": used_provider,
            "cached": False,
            "is_fallback_untranslated": False,
            "warning": None,
        }

    # Never silently replace a failed translation with incorrect text!
    return {
        "source_text": clean_text,
        "source_language": src_lang,
        "target_language": target_language,
        "translated_text": clean_text,
        "provider": "untranslated_fallback",
        "cached": False,
        "is_fallback_untranslated": True,
        "warning": (
            f"Live translation to '{target_language}' could not be verified right now (offline or rate-limited). "
            "Showing original text instead of guessing."
        ),
    }


def _save_cache(
    db: Session,
    source_text: str,
    source_language: str,
    target_language: str,
    translated_text: str,
    provider: str,
    gesture_id: Optional[int],
    overwrite: bool = False,
) -> None:
    existing = (
        db.query(Translation)
        .filter(
            Translation.source_text == source_text,
            Translation.source_language == source_language,
            Translation.target_language == target_language,
        )
        .first()
    )
    if existing:
        if overwrite:
            existing.translated_text = translated_text
            existing.provider = provider
            db.commit()
        return
    row = Translation(
        gesture_id=gesture_id,
        source_text=source_text,
        source_language=source_language,
        target_language=target_language,
        translated_text=translated_text,
        provider=provider,
    )
    db.add(row)
    db.commit()


def _translate_google(text: str, source: str, target: str, api_key: str) -> Optional[str]:
    payload: dict[str, str] = {"q": text, "target": target, "format": "text"}
    if source != "auto":
        payload["source"] = source
    resp = httpx.post(
        "https://translation.googleapis.com/language/translate/v2",
        params={"key": api_key},
        json=payload,
        timeout=3.0,
    )
    resp.raise_for_status()
    data = resp.json()
    return data["data"]["translations"][0]["translatedText"]


def _translate_google_gtx(text: str, source: str, target: str) -> Optional[str]:
    tl = "zh-CN" if target == "zh" else target
    sl = "auto" if source == "auto" else ("zh-CN" if source == "zh" else source)
    for host in (
        "https://translate.googleapis.com/translate_a/single",
        "https://clients5.google.com/translate_a/single",
    ):
        try:
            resp = httpx.get(
                host,
                params={"client": "gtx", "sl": sl, "tl": tl, "dt": "t", "q": text},
                headers={"User-Agent": "Mozilla/5.0"},
                timeout=2.5,
            )
            if resp.status_code == 429:
                continue
            resp.raise_for_status()
            data = resp.json()
            if isinstance(data, list) and data and isinstance(data[0], list):
                joined = "".join(seg[0] for seg in data[0] if isinstance(seg, list) and seg and seg[0])
                if joined:
                    return joined
        except Exception:
            continue
    return None


def _translate_lingva(text: str, source: str, target: str) -> Optional[str]:
    tl = "zh" if target == "zh-CN" else target
    sl = "auto" if source == "auto" else source
    resp = httpx.get(
        f"https://lingva.ml/api/v1/{sl}/{tl}/{httpx.QueryParams({'q': text})['q']}",
        timeout=2.5,
    )
    resp.raise_for_status()
    return resp.json().get("translation")


def _translate_libre(text: str, source: str, target: str, url: str, api_key: str) -> Optional[str]:
    payload = {"q": text, "source": source, "target": target, "format": "text"}
    if api_key:
        payload["api_key"] = api_key
    resp = httpx.post(f"{url.rstrip('/')}/translate", json=payload, timeout=3.0)
    resp.raise_for_status()
    return resp.json().get("translatedText")


def _translate_mymemory(text: str, source: str, target: str) -> Optional[str]:
    resp = httpx.get(
        "https://api.mymemory.translated.net/get",
        params={"q": text, "langpair": f"{source}|{target}"},
        timeout=2.5,
    )
    resp.raise_for_status()
    data = resp.json()
    if data.get("responseStatus") == 200:
        rd = data.get("responseData", {})
        match_score = float(rd.get("match") or 0.0)
        out = rd.get("translatedText")
        if out and match_score >= 0.45:
            return out
    return None
