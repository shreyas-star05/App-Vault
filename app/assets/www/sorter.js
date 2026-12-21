// Decides which kind of app something is: known names first, then what the app tells Android about itself, then its name.
(() => {
const KINDS = [
  ['chat', 'Chat & social'], ['money', 'Money & payments'], ['work', 'Work & AI'], ['photo', 'Photos & camera'],
  ['food', 'Food'], ['quick', 'Quick delivery'], ['cabs', 'Cabs & rides'], ['trips', 'Trips & maps'], ['shop', 'Shopping'],
  ['fun', 'Movies & music'], ['health', 'Health & fitness'], ['home', 'Home & services'], ['games', 'Games'],
  ['read', 'News & reading'], ['gov', 'Government & IDs'], ['own', 'My own apps'], ['tools', 'Phone tools'], ['misc', 'Everything else'],
];
const PKG = [
  ['tools', /^(com\.android\.(vending|chrome|settings|calculator2|deskclock)|com\.google\.android\.(googlequicksearchbox|calculator|deskclock|dialer|contacts|apps\.(nbu\.files|chromecast\.app|adm|wellbeing|authenticator2))|com\.sec\.android\.(app\.(sbrowser|popupcalculator|clockpackage|myfiles|voicenote|samsungapps)|easyMover)|com\.samsung\.android\.(dialer|contacts|app\.(contacts|watchmanager|dressroom|tips|routines|reminder)|oneconnect|lool|goodlock|voc|themestore)|com\.(jio\.myjio|myairtelapp|hathwayapp|mventus\.selfcare\.activity))/],
  ['chat', /^(com\.(whatsapp|instagram|facebook|snapchat|reddit|discord|twitter|truecaller|pinterest|samsung\.android\.messaging)|com\.linkedin\.android$|org\.(telegram|thoughtcrime)|com\.google\.android\.apps\.(messaging|tachyon))/],
  ['money', /^(com\.(phonepe|dreamplug|csam\.icici|icicibank|snapwork|hdfc|app\.hdfc|axis|sbi|zerodha|nextbillion|kotak|idfc|mobikwik|naviapp|fampay)|com\.google\.android\.apps\.(nbu\.paisa|walletnfcrel)|com\.samsung\.android\.(spay|samsungpay)|net\.one97|(in\.)?org\.npci|org\.altruist|in\.upstox|money\.jupiter)/],
  ['work', /^(com\.(openai|anthropic|microsoft|Slack|adobe\.(reader|scan)|github|sap)\b|ai\.perplexity|us\.zoom|notion\.id|com\.google\.android\.(gm|calendar|keep|apps\.(bard|docs|meetings|tasks|labs))|com\.samsung\.android\.(calendar|app\.notes|email))/],
  ['photo', /^(com\.sec\.android\.(gallery3d|app\.camera|mimage)|com\.google\.android\.apps\.photos|com\.(camerasideas|lemon\.lvoverseas|adobe\.(lrmobile|psmobile|spark)|niksoftware|canva))/],
  ['fun', /^(com\.google\.android\.(youtube|apps\.youtube)|com\.mxtech|org\.videolan|com\.sec\.android\.app\.music|com\.samsung\.android\.(video|tvplus))/],
  ['read', /^(com\.(amazon\.kindle|audible)|com\.google\.android\.apps\.(magazines|books))/],
  ['health', /^(com\.(sec|samsung)\.android\.(app\.)?shealth|com\.(fitbit|strava)|com\.google\.android\.apps\.fitness)/],
  ['games', /^(com\.google\.android\.play\.games|com\.samsung\.android\.game)/],
  ['gov', /^(com\.digilocker|in\.gov|com\.nic|in\.nic)\b/],
  ['trips', /^com\.google\.(android\.apps\.maps|earth)/],
];
// Android's own labels: game, audio, video, image, social, news, maps, productivity
const SYS = { 0: 'games', 1: 'fun', 2: 'fun', 3: 'photo', 4: 'chat', 5: 'read', 6: 'trips', 7: 'work' };
const NAME = [
  ['money', /\b(bank|banking|pay|upi|wallet|invest\w*|insur\w*|mutual|funds?|demat|stocks?|trading|loans?|credit|cards?|money|expenses?)\b/i],
  ['gov', /\b(aadhaar|parivahan|digilocker|umang|passport|epfo)\b/i],
  ['health', /\b(health|fit|fitness|gym|workout|yoga|doctor|pharmacy|medicine|calories?|meditation|period)\b/i],
  ['photo', /\b(camera|photos?|gallery|collage|video editor|editor)\b/i],
  ['food', /\b(food|pizza|restaurant|cafe|dine\w*|recipes?)\b/i],
  ['quick', /\b(grocer\w*|mart|basket)\b/i],
  ['cabs', /\b(cabs?|taxi|rides?|metro|fastag)\b/i],
  ['trips', /\b(travel|trips?|hotels?|flights?|trains?|bus|maps?|hostels?)\b/i],
  ['fun', /\b(music|movies?|tv|songs?|player|radio|podcasts?|video)\b/i],
  ['shop', /\b(shop|shopping|store|fashion)\b/i],
  ['read', /\b(news|books?|reader|dictionary|learn\w*|courses?)\b/i],
  ['work', /\b(mail|notes?|calendar|docs?|sheets?|pdf|meet|office|scanner|drive|ai)\b/i],
  ['games', /\b(games?|ludo|chess|cricket|puzzle|quiz)\b/i],
  ['tools', /\b(clock|calculator|files?|settings|browser|recorder|cleaner|vpn|remote|launcher|keyboard|compass|torch|weather)\b/i],
];
const CUP = { food: 'food', quick: 'quick', cabs: 'cabs', trips: 'trips', shop: 'shop', fun: 'fun', health: 'health', home: 'home' };
const known = {};
window.CATALOG.forEach(c => c.apps.forEach(([p]) => { known[p] = CUP[c.id]; }));
window.SORTER = {
  kinds: KINDS.map(([id, name]) => ({ id, name })),
  kindOf(a) {
    if (known[a.p]) return known[a.p];
    for (const [k, r] of PKG) if (r.test(a.p)) return k;
    if (a.f) return 'own';
    if (SYS[a.c]) return SYS[a.c];
    for (const [k, r] of NAME) if (r.test(a.n)) return k;
    return a.y ? 'tools' : 'misc';
  },
};
})();
