'use strict';
/* بيانات المصحف — يسهل تعديلها: أضف قارئًا أو تفسيرًا بإضافة سطر واحد. */

// أول وجه لكل سورة في مصحف المدينة (604 وجهًا)
const SURAH_PAGE = [1, 2, 50, 77, 106, 128, 151, 177, 187, 208, 221, 235, 249, 255, 262, 267, 282, 293, 305, 312, 322, 332, 342, 350, 359, 367, 377, 385, 396, 404, 411, 415, 418, 428, 434, 440, 446, 453, 458, 467, 477, 483, 489, 496, 499, 502, 507, 511, 515, 518, 520, 523, 526, 528, 531, 534, 537, 542, 545, 549, 551, 553, 554, 556, 558, 560, 562, 564, 566, 568, 570, 572, 574, 575, 577, 578, 580, 582, 583, 585, 586, 587, 587, 589, 590, 591, 591, 592, 593, 594, 595, 595, 596, 596, 597, 597, 598, 598, 599, 599, 600, 600, 601, 601, 601, 602, 602, 602, 603, 603, 603, 604, 604, 604];
const juzPage = j => j === 1 ? 1 : 20 * (j - 1) + 2;

// القراء: ea = مجلد everyayah.com ، en = بديل احتياطي من cdn.islamic.network (معدل البت/النسخة)
const RECITERS = [
  { id: 'afasy', name: 'مشاري راشد العفاسي', ea: 'Alafasy_128kbps', en: '128/ar.alafasy' },
  { id: 'sudais', name: 'عبدالرحمن السديس', ea: 'Abdurrahmaan_As-Sudais_192kbps', en: '192/ar.abdurrahmaansudais' },
  { id: 'shuraim', name: 'سعود الشريم', ea: 'Saood_ash-Shuraym_128kbps', en: '64/ar.saoodshuraym' },
  { id: 'maher', name: 'ماهر المعيقلي', ea: 'Maher_AlMuaiqly_128kbps', en: '128/ar.mahermuaiqly' },
  { id: 'hudhaify', name: 'علي الحذيفي', ea: 'Hudhaify_128kbps', en: '128/ar.hudhaify' },
  { id: 'husary', name: 'محمود خليل الحصري (مرتل)', ea: 'Husary_128kbps', en: '128/ar.husary' },
  { id: 'husary_m', name: 'الحصري (المصحف المعلّم — للتعلّم)', ea: 'Husary_Muallim_128kbps' },
  { id: 'minshawi', name: 'محمد صديق المنشاوي (مرتل)', ea: 'Minshawy_Murattal_128kbps', en: '128/ar.minshawi' },
  { id: 'minshawi_j', name: 'المنشاوي (مجوّد)', ea: 'Minshawy_Mujawwad_192kbps' },
  { id: 'basit', name: 'عبدالباسط عبدالصمد (مرتل)', ea: 'Abdul_Basit_Murattal_192kbps', en: '192/ar.abdulbasitmurattal' },
  { id: 'basit_j', name: 'عبدالباسط (مجوّد)', ea: 'Abdul_Basit_Mujawwad_128kbps' },
  { id: 'shatri', name: 'أبو بكر الشاطري', ea: 'Abu_Bakr_Ash-Shaatree_128kbps', en: '128/ar.shaatree' },
  { id: 'ayyoub', name: 'محمد أيوب', ea: 'Muhammad_Ayyoub_128kbps', en: '128/ar.muhammadayyoub' },
  { id: 'jibreel', name: 'محمد جبريل', ea: 'Muhammad_Jibreel_128kbps', en: '128/ar.muhammadjibreel' },
  { id: 'ajmi', name: 'أحمد العجمي', ea: 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaab', en: '128/ar.ahmedajamy' },
  { id: 'rifai', name: 'هاني الرفاعي', ea: 'Hani_Rifai_192kbps', en: '64/ar.hanirifai' },
  { id: 'ghamdi', name: 'سعد الغامدي', ea: 'Ghamadi_40kbps' },
  { id: 'basfar', name: 'عبدالله بصفر', ea: 'Abdullah_Basfar_192kbps', en: '192/ar.abdullahbasfar' },
  { id: 'qatami', name: 'ناصر القطامي', ea: 'Nasser_Alqatami_128kbps' },
  { id: 'abbad', name: 'فارس عباد', ea: 'Fares_Abbad_64kbps' },
  { id: 'dosari', name: 'ياسر الدوسري', ea: 'Yasser_Ad-Dussary_128kbps' },
  { id: 'aljaber', name: 'علي جابر', ea: 'Ali_Jaber_64kbps' },
];

// التفاسير (مصدرها مشروع tafsir_api عبر jsDelivr)
const TAFSIRS = [
  { slug: 'ar-tafsir-muyassar', name: 'التفسير الميسّر' },
  { slug: 'ar-tafseer-al-saddi', name: 'تفسير السعدي' },
  { slug: 'ar-tafsir-ibn-kathir', name: 'تفسير ابن كثير' },
  { slug: 'ar-tafsir-al-jalalayn', name: 'تفسير الجلالين' },
  { slug: 'ar-tafsir-al-tabari', name: 'تفسير الطبري' },
  { slug: 'ar-tafseer-al-qurtubi', name: 'تفسير القرطبي' },
  { slug: 'ar-tafsir-al-baghawi', name: 'تفسير البغوي' },
  { slug: 'ar-tafsir-al-wasit', name: 'التفسير الوسيط' },
];

const THEMES = [
  ['midnight', 'الليل الذهبي', '#12233f'], ['emerald', 'الزمرّد', '#0f5c4d'], ['royal', 'الأزرق الملكي', '#123f6e'], ['violet', 'البنفسجي', '#432276'],
  ['sand', 'الرمل والبني', '#6b4a1f'], ['rose', 'الورد', '#7a2150'],
];
const FONTS = [['', 'عصري (افتراضي)'], ['cairo', 'القاهرة'], ['sans', 'تجوّل'], ['naskh', 'نسخ'], ['amiri', 'أميري']];
const SIZES = [['s', 'صغير'], ['m', 'متوسط'], ['l', 'كبير'], ['xl', 'كبير جدًا']];
