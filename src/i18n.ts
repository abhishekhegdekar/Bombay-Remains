/**
 * Menu language. English is written in the page; Hindi swaps in for the menus, settings, buttons
 * and the HUD. Story text stays in English for now.
 */
export type Lang = 'en' | 'hi';

const HI: Record<string, string> = {
  // Main menu.
  'Continue': 'जारी रखें',
  'Free Run': 'फ़्री रन',
  'Endless drive. Earn coins and points.': 'बिना रुके ड्राइव। सिक्के और पॉइंट कमाएँ।',
  'Story Mode': 'स्टोरी मोड',
  'New Game': 'नया गेम',
  'Load': 'लोड करें',
  'Controls': 'कंट्रोल्स',
  'Exit Game': 'गेम बंद करें',
  'Accessibility': 'सुगम्यता',
  'Audio': 'ऑडियो',
  'Gameplay': 'गेमप्ले',
  'Resolution': 'रेज़ोल्यूशन',
  'Full screen': 'फ़ुल स्क्रीन',
  'Steering sensitivity': 'स्टीयरिंग संवेदनशीलता',
  'Support Part 2': 'पार्ट 2 का साथ दें',
  'Garage': 'गैराज',
  'Buy and pick your ride': 'अपनी गाड़ी ख़रीदें और चुनें',
  'Settings': 'सेटिंग्स',
  'Sound, vibration, tilt, graphics': 'आवाज़, वाइब्रेशन, टिल्ट, ग्राफ़िक्स',
  'Sound, text size, language, saves': 'आवाज़, अक्षर का आकार, भाषा, सेव',
  'Missions': 'मिशन',
  'Stats': 'आँकड़े',
  'Credits': 'क्रेडिट्स',
  'coins': 'सिक्के',
  'points': 'पॉइंट',
  'Swipe or tap to steer · hold Boost or Brake · ← → steer, ↑ ↓ boost and brake': 'स्टीयर करने के लिए स्वाइप या टैप करें · बूस्ट या ब्रेक दबाए रखें',
  // Settings.
  'Sound': 'आवाज़',
  'Vibration': 'वाइब्रेशन',
  'Blood': 'ख़ून',
  'Tilt to steer': 'झुकाकर स्टीयर करें',
  'Graphics': 'ग्राफ़िक्स',
  'High': 'हाई',
  'Low': 'लो',
  'Music': 'संगीत',
  'Effects': 'इफ़ेक्ट्स',
  'Text size': 'अक्षर का आकार',
  'Colour-blind colours': 'कलर-ब्लाइंड रंग',
  'Sound captions': 'आवाज़ के कैप्शन',
  'Less camera shake': 'कैमरा कम हिले',
  'Language': 'भाषा',
  'Your save': 'आपका सेव',
  'Export': 'एक्सपोर्ट',
  'Import': 'इम्पोर्ट',
  'Saves stay on this device. No account, no ads, no tracking.': 'सेव इसी डिवाइस पर रहते हैं। कोई अकाउंट नहीं, कोई विज्ञापन नहीं, कोई ट्रैकिंग नहीं।',
  'Done': 'हो गया',
  'Back': 'वापस',
  'Frame rate': 'फ़्रेम रेट',
  'Counter!': 'पलटवार!',
  'Heavy cut!': 'ज़ोरदार वार!',
  'Out of breath': 'साँस फूल गई',
  'Breath': 'साँस',
  'Jugaad': 'जुगाड़',
  'Wheelie': 'व्हीली',
  'Shove': 'धक्का',
  'Horn': 'हॉर्न',
  'Jugaad!': 'जुगाड़!',
  'Wheelie!': 'व्हीली!',
  'Out of my way!': 'हटो रास्ते से!',
  'Make way!': 'रास्ता दो!',
  'Squeezed through!': 'निकल गए!',
  'Shoved!': 'धकेल दिया!',
  'Stock': 'असली रंग',
  'Chilli red': 'मिर्ची लाल',
  'Monsoon blue': 'मानसून नीला',
  'Pearl white': 'मोती सफ़ेद',
  'Midnight': 'आधी रात',
  'Mango gold': 'आम सुनहरा',
  'Peacock': 'मोरपंखी',
  'Rani pink': 'रानी गुलाबी',
  'Weekly road': 'इस हफ़्ते की सड़क',
  'The same road all week. Learn it, then beat your best.': 'पूरे हफ़्ते एक ही सड़क। उसे सीखो, फिर अपना रिकॉर्ड तोड़ो।',
  'New this week': 'इस हफ़्ते नई',
  'Fork ahead: left for the market, right for the flyover': 'आगे दो रास्ते: बाएँ बाज़ार, दाएँ फ़्लाईओवर',
  'Market lane: more coins, more carts': 'बाज़ार की गली: ज़्यादा सिक्के, ज़्यादा ठेले',
  'Flyover: faster, fewer coins': 'फ़्लाईओवर: तेज़, कम सिक्के',
  'Market lane': 'बाज़ार की गली',
  'Flyover': 'फ़्लाईओवर',
  'Fare on board!': 'सवारी बैठ गई!',
  'fare': 'भाड़ा',
  'Fare': 'भाड़ा',
  'The fare got out': 'सवारी उतर गई',
  'Your longest run yet': 'अब तक की सबसे लंबी दौड़',
  'Close to your best distance': 'अपने रिकॉर्ड के करीब',
  'Not a scratch until the end': 'आख़िर तक एक खरोंच नहीं',
  'Tip: your ride has an ability. Press Space when the ring is full': 'सुझाव: आपकी गाड़ी में एक खूबी है। घेरा भरने पर Space दबाएँ',
  'Tip: pass close to traffic for near-miss points': 'सुझाव: ट्रैफ़िक के पास से निकलो, नियर-मिस पॉइंट मिलेंगे',
  'Tip: brake early when the road gets busy': 'सुझाव: सड़क पर भीड़ हो तो पहले ब्रेक लगाओ',
  'Word hunt': 'शब्द खोज',
  'Word hunt complete': 'शब्द पूरा',
  'Secret': 'राज़',
  'Photo mode': 'फ़ोटो मोड',
  'Save photo': 'फ़ोटो सेव करें',
  'Drag to look around': 'घुमाकर देखें',
  'Photo saved': 'फ़ोटो सेव हुई',
  'Normal': 'सामान्य',
  'Warm': 'गर्म',
  'Monsoon': 'मानसून',
  'Noir': 'श्याम-श्वेत',
  'Old film': 'पुरानी फ़िल्म',
  'Neon': 'नियॉन',
  'Show FPS': 'FPS दिखाएँ',
  '30 keeps phones cooler and saves battery': '30 से फ़ोन ठंडा रहता है और बैटरी बचती है',
  'How to play': 'कैसे खेलें',
  'Next': 'आगे',
  'Previous': 'पीछे',
  "Let's go": 'चलो चलें',
  'Goal': 'लक्ष्य',
  'Reset all progress': 'सारी प्रगति मिटाएँ',
  'On': 'चालू',
  'Off': 'बंद',
  // Overlays and buttons.
  'Paused': 'रुका हुआ',
  'Resume': 'फिर शुरू करें',
  'Restart': 'दोबारा शुरू',
  'Quit to menu': 'मेनू पर जाएँ',
  'Main menu': 'मुख्य मेनू',
  'Drive again': 'फिर से चलाएँ',
  'Drive': 'चलाएँ',
  'Pick a city': 'शहर चुनें',
  'Claim': 'लें',
  'Selected': 'चुना हुआ',
  'Your stats': 'आपके आँकड़े',
  'Save slots': 'सेव स्लॉट',
  'Restart chapter': 'अध्याय दोबारा शुरू',
  'Skip scene': 'सीन छोड़ें',
  'Log': 'पिछली बातें',
  'Story so far': 'अब तक की कहानी',
  'Tap to close': 'बंद करने के लिए टैप करें',
  'Choose a camp': 'कैंप चुनें',
  "Tanvi's workshop": 'तन्वी की वर्कशॉप',
  // HUD and on-foot controls.
  'Brake': 'ब्रेक',
  'Boost': 'बूस्ट',
  'Swing': 'वार',
  'Dodge': 'बचें',
  'Drag here to walk': 'चलने के लिए यहाँ खींचें',
  'Distance': 'दूरी',
  'Score': 'स्कोर',
  'Health': 'सेहत',
  'Skip': 'छोड़ें',
  'Graphics set to Low for smoother play': 'स्मूथ खेल के लिए ग्राफ़िक्स लो पर किए गए',
  // Loading.
  'Loading the streets…': 'सड़कें तैयार हो रही हैं…',
};

let lang: Lang = 'en';

/** Translates one English string for the current language (unknown strings stay English). */
export function t(en: string): string {
  return lang === 'hi' ? HI[en] ?? en : en;
}

export function setLang(next: Lang): void {
  lang = next;
}

export function getLang(): Lang {
  return lang;
}

/** English text of each translated text node, so switching back restores it. */
const originals = new WeakMap<Text, string>();

/**
 * Applies the language to the page: every text node under `root` whose English text is in the
 * dictionary is swapped (and swapped back for English).
 */
export function translatePage(root: HTMLElement): void {
  document.documentElement.lang = lang;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    const raw = n.nodeValue ?? '';
    const key = raw.trim();
    if (!key) continue;
    const en = originals.get(n) ?? (key in HI ? key : null);
    if (en === null) continue;
    originals.set(n, en);
    const out = lang === 'hi' ? HI[en]! : en;
    if (key !== out) n.nodeValue = raw.replace(key, out);
  }
}

/** For tests: how many strings have a Hindi version. */
export const HINDI_COUNT = Object.keys(HI).length;
