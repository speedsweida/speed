// Accompagnement des nouveaux clients de Speed Go (personnes qui n'ont jamais utilisé une appli de livraison) :
//  - guide illustré à la première ouverture (rejouable avec « كيف أستخدم سبيد؟ ») ;
//  - conseils étape par étape pendant la première commande ;
//  - bouton d'aide permanent : guide, questions fréquentes, assistant en arabe simple, contact d'un employé ;
//  - message simple à chaque changement d'état de la commande (+ notification du téléphone si autorisée) ;
//  - mode léger pour les téléphones anciens et les connexions faibles.
// Tous les textes sont modifiables dans Speed Admin › Contenus d'aide (document config/help), sans toucher au code.
const lsg = k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, lss = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };

// ---------- contenus par défaut (arabe simple, dialecte syrien ; anglais ; français) ----------
export const HELP_DEFAULT = {
  tour: [
    { ic: '👋', ar: 'أهلا فيك بـ Speed! من هون فيك تطلب أكل، تكسي، أو توصيل غرض، وكل شي من تلفونك.', en: 'Welcome to Speed! Order food, a taxi or a delivery, all from your phone.', fr: 'Bienvenue sur Speed ! Commandez un repas, un taxi ou une livraison depuis votre téléphone.' },
    { ic: '🍔', ar: 'تفرّج على المطاعم والأسعار براحتك، ما بدك حساب لتشوف.', en: 'Browse restaurants and prices freely: no account needed to look.', fr: 'Regardez les restaurants et les prix librement : pas besoin de compte pour regarder.' },
    { ic: '📍', ar: 'حدّد عنوانك على الخريطة واكتب علامة مميزة، مثلاً: «جنب الجامع» أو «بناية أبو سمير».', en: 'Set your address on the map and add a landmark, e.g. "next to the mosque".', fr: 'Placez votre adresse sur la carte et ajoutez un repère, par ex. « à côté de la mosquée ».' },
    { ic: '💵', ar: 'بتشوف السعر الكامل قبل ما تأكّد. بتدفع كاش للسائق لما يوصل، أو من رصيدك بـ Speed.', en: 'You see the full price before confirming. Pay cash to the driver on arrival, or with your Speed credit.', fr: 'Vous voyez le prix total avant de confirmer. Payez en espèces au chauffeur, ou avec votre crédit Speed.' },
    { ic: '🛵', ar: 'بعد ما تطلب، بتشوف السائق عالخريطة لحتى يوصلك. وإذا احتجت شي، اضغط على زر «؟».', en: 'After ordering, follow the driver on the map until arrival. Need help? Tap the "?" button.', fr: 'Après la commande, suivez le chauffeur sur la carte. Besoin d’aide ? Touchez le bouton « ? ».' }
  ],
  tips: {
    svc: { ar: 'اختار شو بدك: 🍔 أكل، 🚕 تكسي، أو 📦 توصيل غرض.', en: 'Choose what you need: 🍔 food, 🚕 taxi or 📦 a delivery.', fr: 'Choisissez : 🍔 repas, 🚕 taxi ou 📦 livraison.' },
    resto: { ar: 'اختار مطعم من القائمة. فيك تتفرّج على الأكل والأسعار بدون حساب.', en: 'Pick a restaurant. You can look at dishes and prices without an account.', fr: 'Choisissez un restaurant. Vous pouvez regarder les plats et les prix sans compte.' },
    menu: { ar: 'اضغط ➕ جنب الأكلة اللي بدك ياها لتنحط بالسلة.', en: 'Tap ➕ next to a dish to add it to your cart.', fr: 'Touchez ➕ à côté d’un plat pour l’ajouter au panier.' },
    cart: { ar: 'لمّا تخلّص، اضغط على زر السلة 🛒 تحت لتكمّل.', en: 'When you are done, tap the 🛒 cart button below.', fr: 'Quand c’est fini, touchez le bouton 🛒 du panier en bas.' },
    addr: { ar: 'حدّد من وين لوين، واكتب علامة مميزة ليلاقيك السائق بسهولة. بعدين شوف السعر الكامل واضغط تأكيد.', en: 'Set from where to where and add a landmark so the driver finds you. Check the full price, then confirm.', fr: 'Indiquez le départ et l’arrivée, ajoutez un repère. Vérifiez le prix total puis confirmez.' },
    confirm: { ar: 'تأكّد من عنوانك والعلامة المميزة، شوف السعر الكامل، اختار الدفع (كاش أو رصيد Speed)، وبعدين اضغط تأكيد.', en: 'Check your address and landmark, the full price, choose payment (cash or Speed credit), then confirm.', fr: 'Vérifiez l’adresse et le repère, le prix total, choisissez le paiement (espèces ou crédit Speed), puis confirmez.' },
    wait: { ar: 'تمّ! طلبك وصل. بتقدر تتابع كل شي من «طلباتي».', en: 'Done! Your order was sent. Follow everything in "My orders".', fr: 'C’est fait ! Votre commande est envoyée. Suivez-la dans « Mes demandes ».' }
  },
  st: {
    search: { ic: '🔎', ar: 'عم ندوّر على سائق قريب منك…', en: 'Looking for a driver near you…', fr: 'Nous cherchons un chauffeur près de vous…' },
    rnew: { ic: '🍽️', ar: 'طلبك وصل للمطعم، ناطرين يقبلوه.', en: 'Your order reached the restaurant, waiting for it to accept.', fr: 'Votre commande est arrivée au restaurant, il doit l’accepter.' },
    prep: { ic: '👨‍🍳', ar: 'المطعم عم يحضّر أكلك.', en: 'The restaurant is preparing your food.', fr: 'Le restaurant prépare votre repas.' },
    ready: { ic: '🥡', ar: 'أكلك جاهز بالمطعم.', en: 'Your food is ready at the restaurant.', fr: 'Votre repas est prêt au restaurant.' },
    acc: { ic: '✅', ar: 'سائق قبل طلبك وجايي.', en: 'A driver accepted your order and is coming.', fr: 'Un chauffeur a accepté et arrive.' },
    way: { ic: '🛵', ar: 'السائق بالطريق لعندك. تابعه عالخريطة.', en: 'The driver is on the way to you. Follow them on the map.', fr: 'Le chauffeur est en route vers vous. Suivez-le sur la carte.' },
    done: { ic: '🎉', ar: 'وصل طلبك. صحتين!', en: 'Delivered. Enjoy!', fr: 'Livré. Bon appétit !' },
    cancel: { ic: '❌', ar: 'انلغى الطلب.', en: 'The order was cancelled.', fr: 'La commande a été annulée.' },
    rejected: { ic: '😔', ar: 'المطعم ما قدر ياخد طلبك. فيك تختار مطعم تاني.', en: 'The restaurant could not take your order. Try another one.', fr: 'Le restaurant n’a pas pu prendre la commande. Essayez-en un autre.' }
  },
  faq: [
    { id: 'how', k: 'كيف اطلب استخدم ابلش طريقة how order use commander utiliser', q: { ar: 'كيف بطلب؟', en: 'How do I order?', fr: 'Comment commander ?' }, a: { ar: 'اختار شو بدك (أكل، تكسي، توصيل)، بعدين اختار المطعم والأكل أو حدّد العنوان، شوف السعر الكامل، واضغط تأكيد. فيك ترجع تشوف الشرح من زر «كيف أستخدم سبيد؟».', en: 'Choose what you need, pick the restaurant and dishes or set the address, check the full price and confirm.', fr: 'Choisissez le service, le restaurant et les plats ou l’adresse, vérifiez le prix total puis confirmez.' } },
    { id: 'pay', k: 'دفع ادفع كاش مصاري رصيد شام كاش pay cash credit wallet payer espèces crédit', q: { ar: 'كيف بدفع؟', en: 'How do I pay?', fr: 'Comment payer ?' }, a: { ar: 'في طريقتين: 💵 كاش للسائق لما يوصل، أو 💳 من رصيدك بـ Speed. الرصيد بتشحنه بشام كاش من «المحفظة»، وبعد ما نتأكد من الدفعة بيوصلك رمز بالإيميل بتكتبه بالتطبيق.', en: 'Two ways: 💵 cash to the driver on arrival, or 💳 your Speed credit. Top up with Sham Cash from the Wallet; once checked you receive a code by e-mail.', fr: 'Deux façons : 💵 espèces au chauffeur, ou 💳 crédit Speed. Rechargez avec Sham Cash depuis le portefeuille ; vous recevez ensuite un code par e-mail.' } },
    { id: 'price', k: 'سعر كم حق غالي تكلفة توصيل price cost fee prix coût', q: { ar: 'قديش السعر؟', en: 'How much does it cost?', fr: 'Combien ça coûte ?' }, a: { ar: 'السعر الكامل (الأكل + التوصيل) بيبين قبل ما تأكّد الطلب، وما في أي مبلغ مخفي.', en: 'The full price (food + delivery) is shown before you confirm. No hidden fees.', fr: 'Le prix total (repas + livraison) s’affiche avant la confirmation. Aucun frais caché.' } },
    { id: 'addr', k: 'عنوان وين بيتي علامة مميزة خريطة موقع address landmark map adresse repère', q: { ar: 'كيف بكتب عنواني؟', en: 'How do I give my address?', fr: 'Comment indiquer mon adresse ?' }, a: { ar: 'حرّك الخريطة لحد ما تحط العلامة على بيتك، واكتب علامة مميزة بخانة الملاحظة، مثلاً: «جنب الفرن، الطابق التاني». إذا ما عرفت، اختار حيّك من القائمة.', en: 'Move the map to put the pin on your home and write a landmark in the note, e.g. "next to the bakery, 2nd floor".', fr: 'Déplacez la carte pour placer le repère sur votre maison et écrivez un point de repère dans la note.' } },
    { id: 'where', k: 'وين طلبي تأخر متى بيوصل لسا ما وصل where late order commande retard', q: { ar: 'وين طلبي؟', en: 'Where is my order?', fr: 'Où est ma commande ?' }, a: { ar: 'روح على «طلباتي»: بتشوف حالة الطلب والسائق عالخريطة والوقت المتوقع.', en: 'Open "My orders": you see the status, the driver on the map and the arrival time.', fr: 'Ouvrez « Mes demandes » : état, chauffeur sur la carte et heure d’arrivée.' } },
    { id: 'account', k: 'حساب تسجيل اشتراك ايميل كلمة سر account sign password compte inscription mot de passe', q: { ar: 'لازم اعمل حساب؟', en: 'Do I need an account?', fr: 'Faut-il un compte ?' }, a: { ar: 'لتتفرّج ما بدك حساب. لما تطلب أول مرة منطلب منك اسمك ورقمك بس. إذا نسيت كلمة السر، اضغط «نسيت كلمة المرور؟».', en: 'Not to browse. On your first order we only ask your name and number.', fr: 'Pas pour regarder. À la première commande, seuls votre nom et votre numéro sont demandés.' } },
    { id: 'cancel', k: 'الغي الغاء غيرت رأيي cancel annuler', q: { ar: 'كيف بلغي الطلب؟', en: 'How do I cancel?', fr: 'Comment annuler ?' }, a: { ar: 'قبل ما يقبل السائق، فيك تلغي من «طلباتي». بعد القبول، احكي مع فريق Speed.', en: 'Before a driver accepts, cancel from "My orders". After that, contact the Speed team.', fr: 'Avant l’acceptation, annulez depuis « Mes demandes ». Ensuite, contactez l’équipe Speed.' } },
    { id: 'human', k: 'موظف شخص حدا احكي اتصل مساعدة دعم مشكلة شكوى human agent support help problème aide', q: { ar: 'بدي احكي مع حدا من Speed', en: 'I want to talk to someone', fr: 'Je veux parler à quelqu’un' }, a: { ar: 'أكيد! فيك تتصل فينا أو تبعتلنا رسالة، وموظف من Speed بيرد عليك.', en: 'Of course! Call or write to us and a Speed employee will answer.', fr: 'Bien sûr ! Appelez-nous ou écrivez-nous : un employé Speed vous répond.' } }
  ],
  // questions des chauffeurs (Speed Driver / Speed Pro), des restaurants (Speed Store) et des flottes (Speed Fleet)
  faqPro: [
    { id: 'p-acc', k: 'اقبل قبول طلب مهمة رحلة accept order job accepter course', q: { ar: 'كيف بقبل طلب؟', en: 'How do I accept an order?', fr: 'Comment accepter une course ?' }, a: { ar: 'خلّيك «متصل»، ولما يجيك طلب اسحب الزر لتقبل. بتشوف السعر والمسافة قبل ما تقبل.', en: 'Stay online; when an order arrives, slide to accept. You see the price and distance first.', fr: 'Restez en ligne ; quand une course arrive, glissez pour accepter. Le prix et la distance s’affichent avant.' } },
    { id: 'p-gps', k: 'موقع جي بي اس خريطة ما عم يبين gps location position carte', q: { ar: 'الموقع ما عم يشتغل', en: 'Location does not work', fr: 'La position ne marche pas' }, a: { ar: 'شغّل الموقع (GPS) بالتلفون واسمح لتطبيق Speed «دائماً». على هواوي: اسمح للتطبيق يشتغل بالخلفية من إعدادات البطارية.', en: 'Turn on GPS and allow Speed “always”. On Huawei, allow background activity in battery settings.', fr: 'Activez le GPS et autorisez Speed « toujours ». Sur Huawei, autorisez l’activité en arrière-plan.' } },
    { id: 'p-pay', k: 'مصاري ربح رصيد سحب كاش عمولة money earn withdraw commission gains retrait', q: { ar: 'كيف باخد مصاريي؟', en: 'How do I get paid?', fr: 'Comment suis-je payé ?' }, a: { ar: 'بالكاش بتاخد من الزبون مباشرة. الطلبات المدفوعة برصيد Speed بتنزل برصيدك، وSpeed بتدفعلك ياه كل 7 أيام.', en: 'Cash orders: the client pays you. Wallet orders go to your Speed balance, which Speed pays out every 7 days.', fr: 'Espèces : le client vous paie. Les courses payées par crédit vont sur votre solde Speed, que Speed vous verse tous les 7 jours.' } },
    { id: 'p-code', k: 'رمز كود تسليم الزبون code delivery livraison', q: { ar: 'شو رمز التسليم؟', en: 'What is the delivery code?', fr: 'Qu’est-ce que le code de livraison ?' }, a: { ar: 'الزبون بيعطيك 4 أرقام لما تسلّمه الطلب. اكتبهم لتأكّد التوصيل.', en: 'The client gives you 4 digits on delivery. Type them to confirm.', fr: 'Le client vous donne 4 chiffres à la livraison. Saisissez-les pour confirmer.' } },
    { id: 'human', k: 'موظف شخص حدا احكي اتصل مساعدة دعم مشكلة شكوى human agent support help problème aide', q: { ar: 'بدي احكي مع حدا من Speed', en: 'I want to talk to someone', fr: 'Je veux parler à quelqu’un' }, a: { ar: 'أكيد! اتصل فينا أو ابعتلنا رسالة، وموظف من Speed بيرد عليك.', en: 'Of course! Call or write to us.', fr: 'Bien sûr ! Appelez-nous ou écrivez-nous.' } }
  ],
  faqResto: [
    { id: 'r-acc', k: 'طلب جديد اقبل قبول رفض order accept refuse commande', q: { ar: 'كيف بقبل الطلبات؟', en: 'How do I accept orders?', fr: 'Comment accepter les commandes ?' }, a: { ar: 'لما يوصل طلب بيرنّ التلفون. اضغط «قبول» وحدّد وقت التحضير، أو «رفض» مع السبب.', en: 'A new order rings. Tap Accept and set the preparation time, or Refuse with a reason.', fr: 'Une nouvelle commande sonne. Touchez Accepter et le temps de préparation, ou Refuser avec un motif.' } },
    { id: 'r-menu', k: 'قائمة منيو اسعار صنف menu prix plat', q: { ar: 'كيف بعدّل المنيو؟', en: 'How do I edit my menu?', fr: 'Comment modifier mon menu ?' }, a: { ar: 'من «القائمة» فيك تضيف أكلة، تغيّر سعرها، أو توقفها مؤقتاً إذا خلصت.', en: 'In Menu, add a dish, change its price or pause it when sold out.', fr: 'Dans Menu, ajoutez un plat, changez son prix ou mettez-le en pause.' } },
    { id: 'r-drv', k: 'سائق مندوب ديليفري متى بيجي driver courier livreur', q: { ar: 'إيمتى بيجي المندوب؟', en: 'When does the courier come?', fr: 'Quand arrive le livreur ?' }, a: { ar: 'Speed بيدوّر على أقرب مندوب، وبتشوف وقت وصوله بالطلب. لما يكون الأكل جاهز اضغط «جاهز».', en: 'Speed finds the nearest courier; you see the arrival time. Tap Ready when the food is ready.', fr: 'Speed cherche le livreur le plus proche ; son heure d’arrivée s’affiche. Touchez Prêt quand c’est prêt.' } },
    { id: 'human', k: 'موظف شخص حدا احكي اتصل مساعدة دعم مشكلة شكوى human agent support help problème aide', q: { ar: 'بدي احكي مع حدا من Speed', en: 'I want to talk to someone', fr: 'Je veux parler à quelqu’un' }, a: { ar: 'أكيد! اتصل فينا أو ابعتلنا رسالة، وموظف من Speed بيرد عليك.', en: 'Of course! Call or write to us.', fr: 'Bien sûr ! Appelez-nous ou écrivez-nous.' } }
  ]
};
const UI = {
  ar: { live: 'محادثة مع دعم Speed', sentT: 'وصلت رسالتك لفريق Speed ✅ رح يردّوا عليك بـ«مركز المساعدة» بأقرب وقت.', sentErr: 'ما قدرنا نبعت الرسالة، جرّب كمان مرة أو اتصل فينا.', next: 'التالي', prev: 'رجوع', skip: 'تخطّي', start: 'يلا نبلّش', help: 'كيف أستخدم سبيد؟', helpT: 'مساعدة', ask: 'اسأل المساعد', faq: 'أسئلة متكررة', human: 'التحدث مع موظف الدعم', write: '✍️ اكتب لنا', ph: 'اكتب سؤالك هون…', send: 'إرسال', bot: 'مساعد Speed', hello: 'أهلين! أنا مساعد Speed. اسألني أي شي عن الطلب، الدفع، أو العنوان.', dunno: 'ما فهمت عليك منيح 🙏 جرّب تكتبها بطريقة تانية، أو احكي مع موظف من Speed.', step: (a, b) => `الخطوة ${a} من ${b}`, close: 'إغلاق', more: 'اعرف أكتر', lite: 'وضع خفيف (للانترنت الضعيف)', yours: o => `طلبك رقم ${o}: ` },
  en: { live: 'Chat with Speed Support', sentT: 'Your message reached the Speed team ✅ They will answer in the Help centre.', sentErr: 'Could not send, try again or call us.', next: 'Next', prev: 'Back', skip: 'Skip', start: 'Let’s start', help: 'How to use Speed?', helpT: 'Help', ask: 'Ask the assistant', faq: 'Questions', human: 'Talk to a Speed employee', write: '✍️ Write to us', ph: 'Type your question…', send: 'Send', bot: 'Speed assistant', hello: 'Hi! I am the Speed assistant. Ask me about ordering, paying or your address.', dunno: 'Sorry, I did not understand 🙏 Try other words, or talk to a Speed employee.', step: (a, b) => `Step ${a} of ${b}`, close: 'Close', more: 'Learn more', lite: 'Light mode (weak Internet)', yours: o => `Order #${o}: ` },
  fr: { live: 'Discuter avec Speed Support', sentT: 'Votre message est arrivé à l’équipe Speed ✅ Elle vous répondra dans le centre d’aide.', sentErr: 'Envoi impossible, réessayez ou appelez-nous.', next: 'Suivant', prev: 'Retour', skip: 'Passer', start: 'C’est parti', help: 'Comment utiliser Speed ?', helpT: 'Aide', ask: 'Demander à l’assistant', faq: 'Questions fréquentes', human: 'Parler à un employé Speed', write: '✍️ Nous écrire', ph: 'Écrivez votre question…', send: 'Envoyer', bot: 'Assistant Speed', hello: 'Bonjour ! Je suis l’assistant Speed. Posez-moi une question sur la commande, le paiement ou l’adresse.', dunno: 'Je n’ai pas bien compris 🙏 Essayez d’autres mots, ou parlez à un employé Speed.', step: (a, b) => `Étape ${a} sur ${b}`, close: 'Fermer', more: 'En savoir plus', lite: 'Mode léger (Internet faible)', yours: o => `Commande n° ${o} : ` } };

// ---------- assistant : compréhension simple de l'arabe (sans service payant) ----------
export const norm = s => String(s || '').toLowerCase().replace(/[ً-ْـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
  .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
// dialecte syrien, formulations courantes et fautes fréquentes → mots-clés communs (compréhension sans service payant)
const SYN = Object.entries({
  'اريد': 'بدي بدّي ابغى ابي اريد عايز حابب ودي بدنا', 'ماذا': 'شو ايش شنو ماذا اش', 'اين': 'وين فين اين وينو وينه where', 'كيف': 'كيف كيفيه شلون كيفاش طريقه how comment',
  'كم': 'قديش اديش بكم كم قدي', 'كاش': 'كاش مصاري فلوس نقود نقدي مال نقدا cash', 'طلب': 'طلب طلبي طلبيه طلبيتي اوردر اوردري الاوردر طلبات order commande', 'سائق': 'سائق سايق شوفير دليفري ديليفري مندوب توصيلجي الشب driver livreur chauffeur',
  'تاخر': 'تاخر تأخر اتاخر تاخير لسا لسه لهلق امتى ايمتى متى بطيء late retard', 'الغي': 'الغي الغاء الغيه بلغي كنسل كانسل بطلت cancel annuler', 'موظف': 'موظف بشري انسان حدا شخص مسؤول مدير احد ادمن agent human humain personne employe',
  'عنوان': 'عنوان عنواني موقع موقعي لوكيشن بيتي الحاره البيت خريطه حدد حط address adresse', 'سعر': 'سعر اسعار حق تكلفه غالي رخيص توصيل price prix', 'رصيد': 'رصيد محفظه شحن اشحن شام wallet credit solde', 'دفع': 'دفع ادفع بدفع الدفع دفعت pay payer',
  'كلمه': 'كلمه سر باسورد باسوورد نسيت password', 'حساب': 'حساب تسجيل سجل اشترك account compte', 'وصل': 'وصل اجا اجى جاي جايه ناقص بارد خربان غلط', 'اطلب': 'اطلب اطلاب commander'
}).flatMap(([k, v]) => v.split(' ').map(w => [norm(w), k]));
const SYNM = new Map(SYN), WEAK = new Set(['كيف', 'طلب', 'ماذا', 'اريد', 'كم', 'اطلب', 'وصل']);
const lev = (a, b) => { if (Math.abs(a.length - b.length) > 2) return 9; const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };
// mot → forme canonique : synonyme direct, sans préfixe (ال، و، ب، ف، ل)، ou faute de frappe proche (1 lettre, 2 pour les mots longs)
function canon(w) {
  if (SYNM.has(w)) return SYNM.get(w);
  const s = w.replace(/^(عال|وال|بال|لل|ال|و|ب|ف|ل)(?=..)/, ''); if (SYNM.has(s)) return SYNM.get(s);
  const t = s.replace(/(ي|ك|ه|ها|نا|كم)$/, ''); if (t.length > 2 && SYNM.has(t)) return SYNM.get(t);
  if (s.length >= 3) { let best = null, bd = 9; for (const [k, c] of SYN) { if (k.length < 3) continue; const d = lev(s, k); if (d < bd) { bd = d; best = c; } } if (bd <= (s.length >= 7 ? 2 : 1)) return best; }
  return s;
}
const words = s => norm(s).split(' ').filter(w => w.length > 1).map(canon);
// meilleure question correspondante (score ≥ 2) ; sinon null → l'assistant transfère à un employé
export function answer(faq, q, lang) {
  const W = [...new Set(words(q))]; if (!W.length) return null;
  let best = null, bs = 0;
  for (const f of faq || []) {
    const K = new Set([...words(f.k || ''), ...words((f.q || {})[lang] || ''), ...words((f.q || {}).ar || '')]);
    // mots d'intention (payer, annuler, adresse…) comptent plus que les mots généraux (comment, commande, je veux)
    let sc = 0; W.forEach(w => { if (K.has(w)) sc += WEAK.has(w) ? 1 : 3; else if (w.length > 3 && [...K].some(k => k.length > 3 && (k.startsWith(w) || w.startsWith(k)))) sc += 1; });
    if (f.id === 'human' && W.includes('موظف')) sc += 3;
    if (sc > bs) { bs = sc; best = f; }
  }
  return bs >= 2 ? best : null;
}

// ---------- état d'une commande → clé de message ----------
export function stKey(o) {
  if (!o) return '';
  if (o.status === -1) return o.rstatus === 'rejected' ? 'rejected' : 'cancel';
  if (o.status === 3) return 'done';
  if (o.status === 2) return 'way';
  if (o.service === 'food' && o.rid) { if (o.rstatus === 'rejected') return 'rejected'; if (o.rstatus === 'new') return 'rnew'; if (o.status === 0) return o.rstatus === 'ready' ? 'ready' : 'prep'; if (o.status === 1) return o.rstatus === 'ready' ? 'ready' : 'acc'; }
  return o.status === 1 ? 'acc' : 'search';
}

export function initGuide(ctx) {
  // ctx : { lang(), esc, help() (contenu config/help ou null), stage() (étape de la commande en cours), uid(), orders(), supHtml(), goTab(id), isClient() }
  const L = () => (['ar', 'en', 'fr'].includes(ctx.lang()) ? ctx.lang() : 'ar'), U = k => UI[L()][k], esc = ctx.esc;
  const H = () => { const h = ctx.help() || {}; return { tour: h.tour && h.tour.length ? h.tour : HELP_DEFAULT.tour, tips: { ...HELP_DEFAULT.tips, ...(h.tips || {}) }, st: { ...HELP_DEFAULT.st, ...(h.st || {}) }, faq: h.faq && h.faq.length ? h.faq : HELP_DEFAULT.faq, faqPro: h.faqPro && h.faqPro.length ? h.faqPro : HELP_DEFAULT.faqPro, faqResto: h.faqResto && h.faqResto.length ? h.faqResto : HELP_DEFAULT.faqResto }; };
  // questions selon l'application : clients (Go), chauffeurs (Driver, Pro, Fleet), restaurants (Store)
  const FQ = () => { const r = ctx.role ? ctx.role() : 'client', h = H(); return r === 'resto' ? h.faqResto : r === 'pro' || r === 'fleet' ? h.faqPro : h.faq; };
  const tx = o => o ? (o[L()] || o.ar || o.en || o.fr || '') : '';
  const sheet = (id, html) => { let o = document.getElementById(id); if (!o) { o = document.createElement('div'); o.id = id; o.className = 'gsheet'; o.setAttribute('role', 'dialog'); o.setAttribute('aria-modal', 'true'); document.body.appendChild(o); } o.dir = L() === 'ar' ? 'rtl' : 'ltr'; o.innerHTML = html; o.hidden = false; return o; };
  const close = id => { const o = document.getElementById(id); if (o) o.remove(); };

  // ----- 1) guide de première ouverture -----
  let ti = 0;
  function tour(i = 0) {
    const T = H().tour; ti = Math.max(0, Math.min(T.length - 1, i)); const s = T[ti], last = ti === T.length - 1;
    sheet('gtour', `<div class="gtour"><button type="button" class="gskip" data-g="skip">${esc(U('skip'))}</button>
      <div class="gico" aria-hidden="true">${esc(s.ic || '💡')}</div><p class="gtxt">${esc(tx(s))}</p>
      <div class="gdots">${T.map((_, k) => `<i class="${k === ti ? 'on' : ''}"></i>`).join('')}</div>
      <div class="gnav">${ti ? `<button type="button" class="gbig ghost" data-g="prev">${esc(U('prev'))}</button>` : ''}<button type="button" class="gbig pri" data-g="${last ? 'done' : 'next'}">${esc(last ? U('start') : U('next'))}</button></div></div>`);
  }
  const tourDone = () => { lss('osgo-tour', '1'); close('gtour'); };

  // ----- 2) aide : guide, questions, assistant, employé -----
  const chat = [];
  function help(open) {
    const F = FQ();
    sheet('ghelp', `<div class="ghelp"><div class="ghead"><b>❓ ${esc(U('helpT'))}</b><button type="button" class="gx" data-g="hclose" aria-label="${esc(U('close'))}">✕</button></div>
      <button type="button" class="gbig pri" data-g="chat" data-h="0">💬 ${esc(U('live'))}${badge ? ` <i class="gn">${badge}</i>` : ''}</button>
      <button type="button" class="gbig ghost" data-g="chat" data-h="1">🙋 ${esc(U('human'))}</button>
      ${ctx.isClient() ? `<button type="button" class="gbig ghost" data-g="tour">▶️ ${esc(U('help'))}</button>` : ''}
      <section class="gchat"><b>🤖 ${esc(U('bot'))}</b><div class="gmsgs" id="gmsgs">${[{ me: false, t: U('hello') }, ...chat].map(m => `<div class="gm ${m.me ? 'me' : ''}">${esc(m.t)}${m.human ? `<div class="gact">${ctx.supHtml()}<button type="button" class="gbig ghost" data-g="write">${esc(U('write'))}</button></div>` : ''}</div>`).join('')}</div>
        <div class="gchips">${F.slice(0, 6).map(f => `<button type="button" data-g="q" data-id="${esc(f.id)}">${esc(tx(f.q))}</button>`).join('')}</div>
        <div class="grow"><input id="gq" maxlength="200" placeholder="${esc(U('ph'))}" autocomplete="off"><button type="button" class="pri" data-g="ask">${esc(U('send'))}</button></div></section>
      <details class="gfaq"${open === 'faq' ? ' open' : ''}><summary>📖 ${esc(U('faq'))}</summary>${F.map(f => `<details id="gf-${esc(f.id)}"><summary>${esc(tx(f.q))}</summary><p>${esc(tx(f.a))}</p></details>`).join('')}</details>
      <section class="ghum"><b>🙋 ${esc(U('human'))}</b><div class="gact">${ctx.supHtml()}<button type="button" class="gbig ghost" data-g="write">${esc(U('write'))}</button></div></section>
      <label class="chk glite"><input type="checkbox" data-g="lite" ${document.documentElement.classList.contains('lite') ? 'checked' : ''}> ${esc(U('lite'))}</label></div>`);
    const m = document.getElementById('gmsgs'); if (m) m.scrollTop = m.scrollHeight;
    if (open && open !== 'faq') { const d = document.getElementById('gf-' + open); if (d) { d.open = true; d.parentElement.open = true; d.scrollIntoView({ block: 'center' }); } }
  }
  function ask(q, f) {
    q = String(q || '').trim(); if (!q && !f) return;
    const hit = f || answer(FQ(), q, L());
    chat.push({ me: true, t: f ? tx(f.q) : q });
    // « وين طلبي » : réponse avec l'état réel de la commande en cours
    let a = hit ? tx(hit.a) : U('dunno');
    if (hit && hit.id === 'where') { const o = (ctx.orders() || []).filter(x => x.cid === ctx.uid() && x.status >= 0 && x.status < 3).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))[0]; if (o) a = U('yours')(o.no || '') + tx(H().st[stKey(o)]) + ' ' + a; }
    chat.push({ me: false, t: a, human: !hit || hit.id === 'human' });
    if (chat.length > 30) chat.splice(0, chat.length - 30);
    help(); const i = document.getElementById('gq'); if (i) i.focus();
  }

  // ----- 3) conseils pendant la première commande -----
  const STEPS = ['svc', 'resto', 'menu', 'cart', 'confirm'];
  function coach() {
    const box = document.getElementById('gcoach'); if (!box) return;
    const first = !lsg('osgo-first') && !(ctx.orders() || []).some(o => o.cid === ctx.uid());
    const st = first && ctx.isClient() ? ctx.stage() : '';
    if (!st || !H().tips[st]) { box.hidden = true; box.innerHTML = ''; box.dataset.k = ''; return; }
    // repas : 5 étapes (service, restaurant, plats, panier, confirmation) ; taxi / livraison : 2 étapes (service, adresse)
    const n = st === 'addr' ? 2 : STEPS.indexOf(st) + 1, of = st === 'addr' ? 2 : 5;
    const k = st + L(); if (box.dataset.k === k) { box.hidden = false; return; } box.dataset.k = k;
    box.innerHTML = `${st === 'svc' ? '' : `<span class="gstep">${esc(U('step')(n, of))}</span>`}<p>${esc(tx(H().tips[st]))}</p>${st === 'confirm' || st === 'addr' ? `<button type="button" class="glink" data-g="faq" data-id="pay">💵 ${esc(tx((H().faq.find(f => f.id === 'pay') || {}).q))}</button>` : ''}<button type="button" class="gx" data-g="nocoach" aria-label="${esc(U('close'))}">✕</button>`;
    box.hidden = false;
  }

  // ----- 4) message simple à chaque changement d'état -----
  const seen = {}; let primed = false;
  function statuses() {
    const mine = (ctx.orders() || []).filter(o => o.cid === ctx.uid());
    mine.forEach(o => {
      const k = stKey(o); const was = seen[o.id]; seen[o.id] = k;
      if (!primed || was === undefined || was === k || (o.createdAt && Date.now() - o.createdAt > 6 * 3600e3)) return;
      const s = H().st[k]; if (!s) return;
      toast(`${s.ic || ''} ${o.no ? U('yours')(o.no) : ''}${tx(s)}`);
      try { if (navigator.vibrate) navigator.vibrate(120); } catch (e) {}
      notify('Speed', `${tx(s)}`, o.id + k);
      if (k === 'done') lss('osgo-first', '1');
    });
    primed = true;
  }
  let tt = null;
  function toast(msg) {
    let el = document.getElementById('gtoast'); if (!el) { el = document.createElement('div'); el.id = 'gtoast'; el.className = 'gtoast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
    el.dir = L() === 'ar' ? 'rtl' : 'ltr'; el.textContent = msg; el.hidden = false; clearTimeout(tt); tt = setTimeout(() => { el.hidden = true; }, 9000);
  }
  function notify(title, body, tag) {
    if (!document.hidden || !('Notification' in window) || Notification.permission !== 'granted') return;
    try { if (navigator.serviceWorker && navigator.serviceWorker.controller) navigator.serviceWorker.ready.then(r => r.showNotification(title, { body, tag, icon: 'icons/icon-192.png', lang: L(), dir: L() === 'ar' ? 'rtl' : 'ltr' })).catch(() => {}); else new Notification(title, { body, tag, icon: 'icons/icon-192.png' }); } catch (e) {}
  }

  // ----- bouton d'aide permanent (toutes les applications) -----
  function fab() {
    let f = document.getElementById('gfab'); const on = ctx.showFab ? ctx.showFab() : ctx.isClient();
    if (!on) { if (f) f.hidden = true; return; }
    if (!f) { f = document.createElement('button'); f.type = 'button'; f.id = 'gfab'; f.dataset.g = 'help'; document.body.appendChild(f); }
    // Speed Go : grand bouton sur l'accueil ; pendant une commande, petit bouton en haut (ne cache jamais « Confirmer »)
    const home = ctx.isClient() && ctx.stage() === 'svc', cl = home, k = L() + cl; f.className = 'gfab' + (cl ? '' : ' mini') + (ctx.fabPos ? ' ' + ctx.fabPos() : '');
    // Store, Fleet, Pro et pages de Driver : rangé dans l'en-tête, il ne flotte plus sur le contenu
    const host = ctx.fabHost && ctx.fabHost(); if (host) { f.className = 'gfab inbar'; if (f.parentNode !== host) host.prepend(f); } else if (f.parentNode !== document.body) document.body.appendChild(f); f.hidden = false;
    if (f.dataset.k !== k) { f.dataset.k = k; setTimeout(() => setBadge(badge)); f.innerHTML = cl ? `<span aria-hidden="true">❓</span> ${esc(U('help'))}` : '❓'; f.setAttribute('aria-label', U('helpT')); }
  }
  // réponse de l'assistant pour la messagerie Speed Support (même base de questions, état réel de la commande)
  function botAnswer(q) {
    const hit = answer(FQ(), q, L()); if (!hit) return null; if (hit.id === 'human') return { human: true };
    let a = tx(hit.a);
    if (hit.id === 'where') { const o = (ctx.orders() || []).filter(x => x.cid === ctx.uid() && x.status >= 0 && x.status < 3).sort((x, y) => (y.createdAt || 0) - (x.createdAt || 0))[0]; if (o) a = U('yours')(o.no || '') + tx(H().st[stKey(o)]) + ' ' + a; }
    return { txt: a };
  }
  let badge = 0;
  function setBadge(n) { badge = n; const f = document.getElementById('gfab'); if (f) { f.dataset.n = n > 0 ? String(n) : ''; f.classList.toggle('hasn', n > 0); } }
  // ----- boutons -----
  document.addEventListener('click', e => {
    // première commande envoyée : on demande (une fois) l'autorisation des notifications, pendant le geste de la personne
    if (e.target.closest('#csend') && 'Notification' in window && Notification.permission === 'default' && !lsg('osgo-nask')) { lss('osgo-nask', '1'); try { Notification.requestPermission().catch(() => {}); } catch (x) {} }
    const b = e.target.closest('[data-g]'); if (!b || b.tagName === 'INPUT') return; const g = b.dataset.g;
    if (g === 'next') tour(ti + 1); else if (g === 'prev') tour(ti - 1); else if (g === 'skip' || g === 'done') tourDone();
    else if (g === 'help') help(); else if (g === 'hclose') close('ghelp');
    else if (g === 'tour') { close('ghelp'); tour(0); }
    else if (g === 'ask') ask((document.getElementById('gq') || {}).value);
    else if (g === 'q') ask('', FQ().find(f => f.id === b.dataset.id));
    else if (g === 'faq') help(b.dataset.id);
    else if (g === 'chat') { close('ghelp'); ctx.openChat && ctx.openChat({ human: b.dataset.h === '1', transcript: b.dataset.h === '1' ? chat.slice(-8) : [] }); }
    else if (g === 'write' && ctx.openChat) { const i = document.getElementById('gq'), q = i && i.value.trim() ? i.value.trim() : ''; close('ghelp'); ctx.openChat({ human: true, transcript: chat.slice(-8), text: q }); }
    else if (g === 'write') {
      // la question (et l'échange avec l'assistant) part à l'équipe Speed Support : la réponse arrive dans le centre d'aide de l'appli
      const last = [...chat].reverse().find(m => m.me), txt = (document.getElementById('gq') || {}).value || (last && last.t) || '';
      if (ctx.ticket && txt.trim()) { b.disabled = true; Promise.resolve(ctx.ticket(txt.trim(), chat.slice(-6).map(m => (m.me ? '👤 ' : '🤖 ') + m.t).join('\n'))).then(ok => { chat.push({ me: false, t: ok ? U('sentT') : U('sentErr') }); help(); if (ok) setTimeout(() => ctx.goTickets(), 1800); }); }
      else { close('ghelp'); ctx.goTickets(); }
    }
    else if (g === 'nocoach') { lss('osgo-first', '1'); coach(); }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'gq') { e.preventDefault(); ask(e.target.value); } if (e.key === 'Escape') { close('ghelp'); } });
  document.addEventListener('change', e => { if (e.target.closest('[data-g="lite"]')) { const on = e.target.checked; lss('osgo-lite', on ? '1' : '0'); document.documentElement.classList.toggle('lite', on); } });

  return {
    // appelé à chaque affichage de Speed Go
    tick() {
      fab();
      if (!ctx.isClient()) return;
      // (navigateur piloté par les tests automatiques : le guide ne s'ouvre que si le test le demande)
      if (!lsg('osgo-tour') && !(navigator.webdriver && !lsg('osgo-tour-test')) && !document.getElementById('gtour') && !document.getElementById('secov')) tour(0);
      coach(); statuses();
    },
    help, tour, ask, toast, coach, botAnswer, setBadge
  };
}

// mode léger : téléphones anciens / Internet lent (choix de la personne, sinon détection automatique)
export function liteMode() {
  const v = lsg('osgo-lite'); if (v === '1' || v === '0') return v === '1';
  const c = navigator.connection || {}; return !!(c.saveData || ['slow-2g', '2g', '3g'].includes(c.effectiveType) || (navigator.deviceMemory && navigator.deviceMemory <= 1));
}
