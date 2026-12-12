# مستند تحویل فنی و نگهداری پلتفرم بانک محتوای «رسام» (HANDOVER.md)

> **نسخه معماری:** مرحله ۴۴ (Stage 44) — پایگاه داده `IndexedDB v31`  
> **زبان مستند:** فارسی (همراه با چکیده انگلیسی در انتها برای توسعه‌دهندگان بین‌المللی)  
> **هدف:** تحویل شفاف، ضدقفل‌شدگی (Anti-Lock-In) و قابل‌نگهداری برای تیم‌های توسعه، محتوا و زیرساخت آینده.

---

## ۱. نقشه معماری ۴ لایه و ماژول‌های کلیدی

پروژه از الگوی **Clean Architecture** در ۴ لایه مستقل تبعیت می‌کند و وابستگی‌ها همواره به سمت هسته (`src/core`) است:

| لایه | مسیر | مسئولیت و فایل‌های کلیدی |
| :--- | :--- | :--- |
| **هسته (Core)** | `src/core/` | مدل‌های دامنه (`domain/content.ts`, `domain/subtitles.ts`, `domain/taxonomy.ts`, `domain/searchEnhancements.ts`, `domain/survivalExport.ts`)، اینترفیس مخازن (`abstractions/*`) و سرویس‌های خالص منطق کسب‌وکار (`subtitleToolService.ts`, `contentSubtitleService.ts`, `ageRuleService.ts`, `contentIdentityService.ts`, `contentCatalogService.ts`, `searchSynonymService.ts`, `zeroResultRadarService.ts`, `smartImportParser.ts`, `survivalExportSerializer.ts`). بدون وابستگی به DOM یا React. |
| **زیرساخت (Infrastructure)** | `src/infrastructure/` | پیاده‌سازی IndexedDB و مایگریشن‌های غیرمخرب تا `v31` (`data/migrations.ts`, `data/IndexedDbDataStore.ts`, `data/IndexedDbContentSubtitleRepository.ts`, `data/IndexedDbSearchSynonymRepository.ts`, `data/IndexedDbZeroResultRadarRepository.ts`, `data/IndexedDbBackupSnapshotProvider.ts`)، تنظیمات محیطی (`config/envConfig.ts`)، زمان‌بند بقای داده (`jobs/SurvivalExportScheduler.ts`) و فایل‌استوریج (`storage/*`). |
| **رابط کاربری (Web)** | `src/web/` | کامپوننت‌های React + Tailwind با بارگذاری تنبل (Code-Splitting) در سطح صفحات و تب‌های مدیریت (از جمله تب شرطی تنبل `admin/pages/contentForm/AdminContentSubtitlesSection.tsx`، پخش‌کننده ضدتداخل `components/players/VideoPlayerBox.tsx`، و ترجمه‌های سه‌بخشی `resources/fa/public.ts`, `admin.ts`, `healthTests.ts` و `en.ts`). |
| **آزمون‌ها (Tests)** | `src/tests/` | رجیستری آزمون‌های مراحل ۱ تا ۴۴ (`stageTestRegistry.ts`) با بارگذاری تنبل هر مرحله و قابل‌اجرا در صفحه `#/health` و محیط Node (`tsx`). |

---

## ۲. جدول کامل فیلدهای `ContentItem` (نسخه `v28`) و استاندارد `[شروع قالب]`

### الف) فیلدهای `ContentItem`

| فیلد | نوع TypeScript | مقدار پیش‌فرض / توضیح | تگ استاندارد در `[شروع قالب]` |
| :--- | :--- | :--- | :--- |
| `id` | `number` | کلید اصلی خودکار | — |
| `title` | `string` | عنوان اثر (الزامی، حداکثر ۲۰۰ کاراکتر) | `[عنوان]` |
| `slug` | `string` | نامک یکتای URL | (تولید خودکار از عنوان) |
| `summary` | `string` | چکیده اثر (الزامی، حداکثر ۶۰۰ کاراکتر) | `[خلاصه]` |
| `body` | `string \| null` | متن کامل HTML پاک‌سازی‌شده | `[متن کامل]` |
| `format` | `ContentFormat` | `Video`, `Audio`, `Article`, `Image`, `Pdf`, `Presentation`, `Book`, `Film` | `[قالب]` |
| `status` | `ContentStatus` | سه‌حالته ساده: `Draft`، `Published`، `Archived` | — |
| `impactTier` | `'nab' \| 'normal'` | ساده‌سازی دوحالته اثرگذاری (همگام خودکار با `impactLevelId`) | `[اثرگذاری]` (`ناب` یا `معمولی`) |
| `impactLevelId` | `number \| null` | ارجاع سازگار با نسخه‌های قبل به جدول `impactLevels` | `[سطح اثرگذاری]` (سازگار با قبل) |
| `targetGender` | `'all' \| 'male' \| 'female'` | پیش‌فرض `'all'` (`عمومی` / `مخصوص پسر` / `مخصوص دختر`) | `[جنسیت مخاطب]` |
| `audienceLevel` | `'public' \| 'elite'` | پیش‌فرض `'public'` (`عمومی` / `نخبگانی`) | `[سطح مخاطب]` |
| `isInternational` | `boolean` | پیش‌فرض `false` — مناسب فضای بین‌الملل | `[بین‌المللی]` (`بله` / `خیر`) |
| `publishedDate` | `string \| null` | تاریخ نشر اثر (شمسی یا میلادی متنی مثل `1404/05/12`) | `[تاریخ نشر]` |
| `durationSeconds` | `number \| null` | مدت دقیق بر حسب ثانیه (نمایش `MM:SS` یا `HH:MM:SS`) | `[مدت]` (مثلاً `12:30` یا `01:05:00`) |
| `readWatchMinutes` | `number \| null` | مدت تقریبی مطالعه/تماشا بر حسب دقیقه (همگام با `durationSeconds`) | `[مدت زمان]` (مثلاً `۱۲ دقیقه`) |
| `productionYear` | `number \| null` | سال ساخت/تولید (۱۳۰۰–۱۵۰۰ یا ۱۹۰۰–۲۱۰۰؛ همگام با `FilmInfo.releaseYear`) | `[سال ساخت]` |
| `speakerName` | `string \| null` | نام گوینده/سخنران (تطبیق خودکار با شخصیت‌های موجود بدون ساخت خودکار) | `[گوینده]` |
| `reviewDueDate` | `string \| null` | تاریخ بازبینی دوره‌ای اثر (شمسی/میلادی متنی) | `[تاریخ بازبینی]` |
| `languageCode` | `ContentLanguageCode` | کد زبان محتوا (`fa`, `en`, `ar`, ...) | — |
| `thumbnailKey` | `string \| null` | کلید تصویر شاخص در استوریج | — |
| `isFeatured` | `boolean` | نمایش در آثار ویژه | — |

### ب) نمونه استاندارد بلوک `[شروع قالب]` (ورود هوشمند و آرشیو بقای داده)

```text
[شروع قالب]
[عنوان] عنوان اثر پژوهشی
[خلاصه] چکیده‌ای کوتاه و روشن درباره موضوع و مخاطب این اثر.
[قالب] مقاله
[موضوعات] اندیشه و معرفت > فلسفه
[برچسب‌ها] پژوهش، تفکر نقاد
[شخصیت‌ها] نام نویسنده یا پژوهشگر
[رده‌ی سنی] نوجوان، جوان
[جنسیت مخاطب] عمومی
[سطح مخاطب] نخبگانی
[بین‌المللی] بله
[اثرگذاری] ناب
[تاریخ نشر] 1404/05/12
[مدت] 18:45
[سال ساخت] 1404
[گوینده] نام سخنران
[تاریخ بازبینی] 1405/05/12
[منابع]
- عنوان منبع اول | https://example.org/source-1 | یادداشت علمی
[متن کامل]
پاراگراف اول متن اثر...
[پایان قالب]
```

> **نکته سازگاری:** تمام تگ‌های مرحله ۴۲ اختیاری هستند؛ قالب‌های قدیمی بدون این تگ‌ها همچنان بدون خطا پارس شده و با مقادیر پیش‌فرض امن (`targetGender='all'`, `audienceLevel='public'`, `isInternational=false`, `impactTier='normal'`) ذخیره می‌شوند.

---

## ۳. راهنمای افزودن یا مخفی‌سازی غیرمخرب فیلدها و مهاجرت آینده به PostgreSQL

### الف) افزودن فیلد جدید در IndexedDB (بدون از دست رفتن داده‌ها)
1. فیلد جدید را به‌صورت **اختیاری (`?`)** به `ContentItem` در `src/core/domain/content.ts` اضافه کنید.
2. تابع نرمال‌سازی/پیش‌فرض آن را در `src/core/services/contentIdentityService.ts` بنویسید.
3. در `src/infrastructure/data/migrations.ts` یک نسخه جدید (`version: 29` و بالاتر) تعریف کنید که صرفاً ایندکس جدید بسازد و رکوردهای موجود را با cursor و بدون حذف هیچ رکوردی backfill کند.
4. `databaseVersion` را در `src/infrastructure/config/envConfig.ts` به‌روزرسانی کنید.
5. برای مخفی‌سازی موقت یک فیلد در رابط کاربری، صرفاً نمایش آن را در تب مربوطه (`contentForm/*`) یا `ContentIdentityCard.tsx` شرطی کنید و **هرگز** ستون یا داده موجود در IndexedDB را پاک نکنید.

### ب) راهنمای مهاجرت آینده به پایگاه داده رابطه‌ای (PostgreSQL)
- لایه `src/core` صرفاً به اینترفیس‌های `src/core/abstractions/*` (`IContentRepository`, `ITaxonomyRepository`, `IAdminRepository`, `ISurvivalExportRepository`) وابسته است.
- برای انتقال به PostgreSQL کافی است پیاده‌سازی جدید مخازن (مثلاً با Drizzle یا Prisma) در لایه `src/infrastructure` جایگزین مخازن IndexedDB در `appContainer.ts` شود؛ بدون نیاز به تغییر در سرویس‌های منطق کسب‌وکار یا کامپوننت‌های UI.
- ستون‌های پیشنهادی جدول `content_items` متناظر با فیلدهای `v28`:
  - `impact_tier TEXT NOT NULL DEFAULT 'normal' CHECK (impact_tier IN ('nab','normal'))`
  - `target_gender TEXT NOT NULL DEFAULT 'all' CHECK (target_gender IN ('all','male','female'))`
  - `audience_level TEXT NOT NULL DEFAULT 'public' CHECK (audience_level IN ('public','elite'))`
  - `is_international BOOLEAN NOT NULL DEFAULT FALSE`
  - `published_date VARCHAR(32)`, `duration_seconds INTEGER`, `production_year SMALLINT`, `speaker_name VARCHAR(160)`, `review_due_date VARCHAR(32)`.
- ایندکس‌های پیشنهادی: `(status, impact_tier)`, `(status, target_gender, audience_level)`, `(status, is_international)`, `(production_year)`.

---

## ۴. راهنمای خروجی‌های بقای داده مستقل از کد (Anti-Lock-In)

تمامی داده‌های بانک محتوا در هر لحظه بدون نیاز به کد پروژه از مسیر **مدیریت ← پشتیبان‌گیری و بقای داده** در ۴ قالب استاندارد قابل استخراج هستند:

1. **اکسل چندشیتی راست‌به‌چپ (`.xls` — SpreadsheetML UTF-8):**
   - بدون هیچ کتابخانه خارجی، بازشونده مستقیم در Microsoft Excel، LibreOffice Calc و Google Sheets.
   - شامل شیت‌های `خلاصه_آرشیو`، `محتواها` (با تمام فیلدهای شناسنامه مرحله ۴۲)، `منابع_معتبر`، `فایل‌ها_و_زیرنویس`، `فیلم_و_کتاب`، `مجموعه‌ها_و_ترجمه‌ها`، `دسته‌بندی‌ها`، `بازی‌ها_نظرات_درخواست‌ها` و شیت خودکار `ادامه_متن_طولانی` برای متن‌های بالای ۳۲٬۰۰۰ کاراکتر.
   - دارای محافظت ضدتزریق فرمول اکسل (`=`, `+`, `-`, `@`) و حذف کامل اطلاعات محرمانه و PII (بدون هش گذرواژه، نشست، کلید S3، ایمیل یا تلفن).
2. **فایل جدول تخت CSV (`.csv` با UTF-8 BOM و استاندارد RFC-4180):**
   - مناسب انتقال مستقیم به PostgreSQL (`COPY FROM CSV`), Python/Pandas یا ابزارهای BI.
3. **آرشیو متنی هوشمند `[شروع قالب]` (`.txt`):**
   - هر محتوا در یک بلوک استاندارد `[شروع قالب] ... [پایان قالب]` شامل تمامی فیلدهای مرحله ۴۲ و منابع `|` ذخیره می‌شود و مستقیماً از طریق ابزار «درج هوشمند» قابل بازیابی کامل (Round-Trip) است.
4. **بسته کامل پشتیبان پایگاه داده (`.bak`):**
   - شامل تمامی جداول IndexedDB (به جز `survivalExports` و `survivalExportBlobs` برای جلوگیری از تورم بازگشتی) با حفظ کامل تمام فیلدهای جدید `ContentItem`.

> همچنین زمان‌بند خودکار بقای داده (`SurvivalExportScheduler`) هر **۳ روز** یک آرشیو اکسل خودکار ایجاد و پس از **۱۴ روز** عدم استفاده به‌صورت خودکار پاک‌سازی می‌کند.

---

## ۵. تکامل مراحل ۴۳ و ۴۳ب (رده‌بندی سنی ۳گروهه، فرهنگ مترادف‌ها و رادار جستجوهای بی‌نتیجه)

1. **یکپارچه‌سازی ۳ گروه سنی استاندارد (`IndexedDB v29`):**
   - سه گروه سنی رسمی **کودک (۴ تا ۹ سال)**، **نوجوان (۱۰ تا ۱۵ سال)** و **جوان (۱۶+ سال، شامل بزرگسالان)** جایگزین ساختار ۴تایی قبلی شده‌اند و ارجاع‌های میراث `adult` به‌صورت غیرمخرب به `youth` نگاشت می‌شوند.
   - تغییر نقش/رده از هدر حذف شده و انتخاب موقت رده سنی در بانک محتوا (`sessionStorage` + `?ages=...` / `?ages=all`) بدون تغییر پروفایل کاربر حفظ می‌شود و با بنر واضح و دکمه «بازگشت به رده سنی من» قابل ریست است.
   - قوانین **اولویت محتوای اختصاصی بر مشترک** و **عدم نشت در کمبود محتوا (Zero-Leak)** از طریق `ageRuleService` در همه صفحات (`ContentBankPage`, `HomePage`, `FilmsPortalPage`, `BooksPortalPage`, `GamesPortalPage`) یکپارچه اعمال می‌شوند؛ در زبان غیرفارسی، اولویت محتوای بین‌المللی/زیرنویس فقط در همان مجموعه مجاز سنی اعمال شده و هرگز باعث نشت سنی نمی‌شود.
2. **فرهنگ مترادف‌های جستجو (`IndexedDB v30` — جدول `searchSynonyms`):**
   - بسط هم‌معناها در زمان جستجو (Query-Time Expansion، از جمله عبارت‌های چندکلمه‌ای مثل «هوش مصنوعی» ↔ «AI» و «کارتون» ↔ «انیمیشن») بدون تورم ایندکس معکوس مرحله ۳۹.
   - مدیریت از تب تنبل **مدیریت ← دسته‌بندی‌ها ← مترادف‌های جستجو** (`taxonomy.manage`) با ابطال خودکار کش جستجو و پوشش خودکار در پشتیبان `.bak`.
3. **رادار جستجوهای بی‌نتیجه (`IndexedDB v30` — جدول `zeroResultSearches`):**
   - ثبت تجمیعی جستجوهای بی‌نتیجه (حداقل ۲ کاراکتر) با تفکیک رده سنی (`child | teen | youth | all`)، محافظت ضدتورم شامل debounce ۸۰۰ms یا ثبت صریح، پنجره ضدتکرار ۱۰ دقیقه‌ای و سقف اکید **۵۰۰ رکورد**.
   - مدیریت از تب تنبل **مدیریت ← داشبورد ← رادار جستجوهای بی‌نتیجه** (`dashboard.view`) همراه با تیک «تأمین / بررسی شد» و خروجی CSV ضدفرمول (UTF-8 BOM).

---

## ۶. سیستم حرفه‌ای مدیریت زیرنویس چندزبانه (مرحله ۴۴ — `IndexedDB v31`)

1. **ذخیره‌سازی ماندگار و غیرمخرب (`contentSubtitles`):**
   - جدول `contentSubtitles` با ایندکس یکتای `[contentId, languageCode]` متن کامل استاندارد `WebVTT` با کدگذاری UTF-8، عنوان نمایشی (`label`)، جهت خودکار (`rtl` برای `fa/ar/ur/he` و `ltr` برای سایر زبان‌ها)، تعداد خطوط (`cueCount`)، `isDefault` (حداکثر یک پیش‌فرض در هر کلیپ) و `originalFormat` را ذخیره می‌کند.
   - سازگاری کامل با زیرنویس‌های قدیمی مرحله ۳۳ (`ContentFileKind.Subtitle`) حفظ شده است.
2. **مهندسی و ایمن‌سازی `.srt` ← `.vtt` (`subtitleToolService.ts`):**
   - تشخیص خودکار کدگذاری `UTF-8` و بازگشت خودکار به `windows-1256` برای زیرنویس‌های فارسی قدیمی (با سقف حجم ۵ مگابایت).
   - تبدیل خودکار `H:MM:SS,mmm` / `HH:MM:SS,mmm` / `MM:SS,mmm`، پاک‌سازی BOM و تگ‌های ASS (`{\an8}`) و ضد-XSS سخت‌گیرانه (حفظ صرفاً `<b>`, `<i>`, `<u>`)، اعتبارسنجی ساختار و همپوشانی، شیفت زمان با کف `00:00:00.000` و فاصله حداقلی `100ms` و ایزوله‌سازی BiDi (`RLI/PDI`).
3. **پخش‌کننده ضدتداخل و ضدنشت حافظه (`VideoPlayerBox.tsx`):**
   - اولویت هوشمند انتخاب اولیه: **ترجیح ذخیره‌شده کاربر ← تطبیق با زبان رابط کاربری ← زیرنویس پیش‌فرض کلیپ**.
   - تعویض انحصاری `textTracks` (`mode = 'showing'` فقط برای ترک انتخابی و `'disabled'` برای سایر ترک‌ها)، غیرفعال‌سازی `hls.subtitleTrack = -1` در استریم HLS، آزادسازی کامل `URL.revokeObjectURL`، و تنظیمات اندازه فونت + پوشش پس‌زمینه مات برای پوشاندن زیرنویس چسبیده (Hardsub).
4. **حضور ۱۰۰٪ در پشتیبان `.bak` و خروجی‌های بقای داده مرحله ۴۰:**
   - **پشتیبان `.bak`:** جدول `contentSubtitles` جزو استورهای حذف‌شده نیست و به‌طور کامل در بسته `.bak` و بازیابی آزمایشی (`MerajAndisheh_RestoreTestDB`) منتقل می‌شود.
   - **اکسل بقای داده (شیت `زیرنویس‌ها`):** برای جلوگیری از خطای محدودیت ۳۲٬۷۶۷ کاراکتری سلول در اکسل، هر زیرنویس طولانی‌تر از **۳۰٬۰۰۰ کاراکتر** به‌صورت خودکار با ستون‌های `partIndex` و `totalParts` در ردیف‌های متوالی شکسته می‌شود. برای بازسازی زیرنویس کامل، کافی است ردیف‌های هم‌شناسه را بر اساس `partIndex` مرتب و متن ستون `متن زیرنویس (WebVTT)` را به هم بچسبانید (تابع `reconstructSubtitleFromExcelChunks`).
   - **آرشیو متنی `[شروع قالب]`:** بلوک‌های استاندارد `[زیرنویس] <lang> | <label> | <dir> | <پیش‌فرض/عادی>` پیش از `[پایان قالب]` درج می‌شوند بدون اینکه به پارس دوربرگشتی `[منابع]` یا `[متن کامل]` آسیب بزنند.
   - **معافیت از پاک‌سازی ۱۴ روزه:** پاک‌سازی خودکار ۱۴ روزه صرفاً روی آرشیوهای خروجی مصرف‌نشده (`survivalExports`) اعمال می‌شود و جدول `contentSubtitles` و فایل‌های زیرنویس ارجاع‌شده (`SURVIVAL_CLEANUP_EXEMPT_STORES`) هرگز پاک نمی‌شوند.

---

## ۷. قوانین و مرزهای غیرقابل‌تغییر پروژه (Immutable Guardrails)

1. **قفل کلیدهای سیستم:**
   - `FEATURE_FLAG_KEYS` (دقیقاً ۷ کلید) و `ALL_PERMISSION_KEYS` (دقیقاً ۱۰ کلید) نباید بدون به‌روزرسانی کامل قرارداد امنیتی و آزمون‌های مراحل ۶ و ۹ تغییر کنند.
2. **وضعیت سه‌حالته محتوا:**
   - `ContentStatus` همواره ساده و سه‌حالته (`Draft`, `Published`, `Archived`) حفظ می‌شود (بدون گردش‌کار چندمرحله‌ای تأیید ویراستاری).
3. **کلید عمداً حذف‌شده در `en.ts`:**
   - کلید `health.card.logs.title` به‌صورت عمدی در `src/web/resources/en.ts` حذف شده است تا آزمون Fallback ترجمه مرحله ۳۰ (`stage30.tests.ts`) همواره صحت بازگشت به فارسی را بسنجد.
4. **عدم همپوشانی ماژول‌های ترجمه فارسی:**
   - سه فایل `src/web/resources/fa/public.ts`، `admin.ts` و `healthTests.ts` نباید هیچ کلید تکراری با هم داشته باشند (تضمین‌شده توسط آزمون مرحله ۳۸).
5. **سیاست امنیتی CSP و نبود وابستگی‌های سنگین:**
   - متاتگ CSP در `index.html` باید همواره از آزمون `validateCspPolicy` در `securityAuditService.ts` عبور کند؛ افزودن اسکریپت‌های CDN خارجی ممنوع است.
6. **تضمین سلامت در `#/health`:**
   - پیش از هر انتشار، اجرای `npx tsc --noEmit`، `npm run build` و تمامی آزمون‌های مراحل ۱ تا ۴۴ در `#/health` الزامی است.

---

## English Executive Summary

- **Architecture:** Clean 4-layer SPA (`src/core`, `src/infrastructure`, `src/web`, `src/tests`), zero new external npm dependencies, strict CSP compliance, and lazy-loaded admin/profile tab modules.
- **Stage 42–44 Schema (`IndexedDB v31`):** Non-destructive upgrades adding 9 optional content identity fields (`v28`), 3 canonical age groups (`child` 4–9, `teen` 10–15, `youth` 16+ unifying legacy `adult`, `v29`), Search Synonyms + Zero-Result Search Radar (`v30`), and Multilingual Subtitles (`contentSubtitles`, `v31`) — all included in `.bak` archives.
- **Stage 44 Subtitles & Survival Exports:** Conditional lazy Subtitles tab in `AdminContentFormPage`, pure-core `.srt` -> `.vtt` conversion with automatic `UTF-8` / `windows-1256` detection, strict XSS/ASS sanitization, validation, timing shift, clash-free exclusive `textTracks` switching + HLS internal subtitle suppression + Blob URL revocation + hardsub scrim settings in `VideoPlayerBox`, dedicated `زیرنویس‌ها` Excel sheet with safe 30,000-char chunking (`partIndex`/`totalParts`), `[زیرنویس]` blocks in `[شروع قالب]` TXT exports, and strict exemption of active subtitles from 14-day idle survival-export cleanup.
- **Immutable Guardrails:** Keep `FEATURE_FLAG_KEYS` (7), `ALL_PERMISSION_KEYS` (10), 3-state `ContentStatus`, `health.card.logs.title` omitted in `en.ts`, zero overlap across `fa/{public,admin,healthTests}.ts`, and 100% pass rate across Stages 1–44 tests.

