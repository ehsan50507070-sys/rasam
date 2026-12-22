# مستند تحویل فنی و نگهداری پلتفرم بانک محتوای «رسام» (HANDOVER.md)

> **نسخه معماری:** مرحله ۴۵ (Stage 45) — پایگاه داده `IndexedDB v32`  
> **زبان مستند:** فارسی (همراه با چکیده انگلیسی در انتها برای توسعه‌دهندگان بین‌المللی)  
> **هدف:** تحویل شفاف، ضدقفل‌شدگی (Anti-Lock-In) و قابل‌نگهداری برای تیم‌های توسعه، محتوا و زیرساخت آینده.

---

## ۱. نقشه معماری ۴ لایه و ماژول‌های کلیدی

پروژه از الگوی **Clean Architecture** در ۴ لایه مستقل تبعیت می‌کند و وابستگی‌ها همواره به سمت هسته (`src/core`) است:

| لایه | مسیر | مسئولیت و فایل‌های کلیدی |
| :--- | :--- | :--- |
| **هسته (Core)** | `src/core/` | مدل‌های دامنه (`domain/content.ts`, `domain/redirects.ts`, `domain/subtitles.ts`, `domain/taxonomy.ts`, `domain/searchEnhancements.ts`, `domain/survivalExport.ts`)، اینترفیس مخازن (`abstractions/*`) و سرویس‌های خالص منطق کسب‌وکار (`duplicateDetectionService.ts`, `redirectService.ts`, `trashService.ts`, `subtitleToolService.ts`, `contentSubtitleService.ts`, `ageRuleService.ts`, `contentIdentityService.ts`, `contentCatalogService.ts`, `searchSynonymService.ts`, `zeroResultRadarService.ts`, `smartImportParser.ts`, `survivalExportSerializer.ts`). بدون وابستگی به DOM یا React. |
| **زیرساخت (Infrastructure)** | `src/infrastructure/` | پیاده‌سازی IndexedDB و مایگریشن‌های غیرمخرب تا `v32` (`data/migrations.ts`, `data/IndexedDbDataStore.ts`, `data/IndexedDbContentRedirectRepository.ts`, `data/IndexedDbContentSubtitleRepository.ts`, `data/IndexedDbSearchSynonymRepository.ts`, `data/IndexedDbZeroResultRadarRepository.ts`, `data/IndexedDbBackupSnapshotProvider.ts`)، تنظیمات محیطی (`config/envConfig.ts`)، زمان‌بند بقای داده (`jobs/SurvivalExportScheduler.ts`) و فایل‌استوریج (`storage/*`). |
| **رابط کاربری (Web)** | `src/web/` | کامپوننت‌های React + Tailwind با بارگذاری تنبل (Code-Splitting) در سطح صفحات و تب‌های مدیریت (از جمله تب‌های تنبل `AdminTrashTab.tsx`, `AdminRedirectsTab.tsx`, `AdminContentSubtitlesSection.tsx`، کارت هشدار تکراری `DuplicateWarningCard.tsx`، پخش‌کننده ضدتداخل `VideoPlayerBox.tsx` و ترجمه‌های سه‌بخشی `resources/fa/public.ts`, `admin.ts`, `healthTests.ts` و `en.ts`). |
| **آزمون‌ها (Tests)** | `src/tests/` | رجیستری آزمون‌های مراحل ۱ تا ۴۵ (`stageTestRegistry.ts`) با بارگذاری تنبل هر مرحله و قابل‌اجرا در صفحه `#/health` و محیط Node (`tsx`). |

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

## ۷. تشخیص هوشمند محتوای تکراری، سطل زباله ۳۰ روزه و مدیریت ریدایرکت (مرحله ۴۵ — `IndexedDB v32`)

1. **موتور ۴معیاره تشخیص محتوای تکراری و استثنای شفاف SuperAdmin (`duplicateDetectionService.ts`):**
   - بررسی بلادرنگ (debounce ۵۰۰ms) در فرم ثبت محتوا و بررسی کامل دسته‌ای (`parseAndCheckBatchAsync`) در ورود هوشمند `[شروع قالب]` بر اساس ۴ معیار: **عنوان نرمال‌سازی‌شده فارسی** (Jaccard + Bigram Dice با آستانه ۸۲٪ و محافظت از قسمت‌های یک مجموعه مثل `قسمت ۱` در برابر `قسمت ۲`)، **نشانی منبع استانداردشده** (حذف `utm_*`/`ref`/`www.` و یکسان‌سازی `youtu.be` ↔ `youtube.com` و آپارات)، **اثرانگشت سریع فایل (`computeFastFileFingerprint`)** (SHA-256 کامل برای فایل‌های زیر ۲۵۶ کیلوبایت و نمونه‌برداری `64KiB + 64KiB + 64KiB + size + MIME` برای فایل‌های بزرگ پیش از آپلود)، و **شباهت چکیده/متن** (آستانه ۸۴٪).
   - در لایه سرویس (`contentManagementService.saveDraft`) مسدودسازی با کد `409 DUPLICATE_CONTENT_BLOCKED` اجباری است. صرفاً **SuperAdmin** (بدون تغییر در `ALL_PERMISSION_KEYS`) می‌تواند با زدن تیک استثنا و یادداشت اختیاری ثبت را مجاز کند که در فیلد `duplicateOverride` و لاگ `ADMIN_DUPLICATE_OVERRIDE_APPROVED` ثبت می‌شود.
2. **سطل زباله ۳۰ روزه غیرمخرب (`trashService.ts`) با حفظ وضعیت سه‌حالته (`ContentStatus`):**
   - وضعیت محتوا (`Draft | Published | Archived`) مطلقاً تغییر نمی‌کند؛ حذف نرم صرفاً از طریق فیلدهای `deletedAt`، `deletedBy`، `deleteReason` و `purgeAt` (۳۰ روز بعد) اعمال می‌شود.
   - محتواهای داخل سطل زباله از تمامی نماهای عمومی، جستجو، ایندکس مرحله ۳۹، سایت‌مپ و خروجی اکسل پیش‌فرض حذف می‌شوند، اما در بکاپ `.bak` به‌طور کامل نگهداری شده و فایل‌ها/کاور/زیرنویس آن‌ها از پاک‌سازی ۱۴ روزه مرحله ۴۰ (`collectProtectedTrashAssetsAsync`) **۱۰۰٪ معاف** هستند.
   - بازیابی از سطل زباله (`restoreContent`) به‌طور خودکار هر ریدایرکت خروجی از همان محتوا را حذف می‌کند تا صفحه بازیابی‌شده مجدداً هدایت نشود.
3. **ریدایرکت ایمن لینک‌ها و نقشه مهاجرت HTTP 301 در چابکان / PostgreSQL (`redirectService.ts` — جدول `contentRedirects`):**
   - قوانین ریدایرکت از خود-ریدایرکت و حلقه (`MAX_REDIRECT_HOPS = 5`) جلوگیری کرده و زنجیره‌های `A → B → C` را به‌طور خودکار به `A → C` تخت می‌کنند.
   - هنگام ورود مخاطب به لینک حذف‌شده، `ContentDetailPage` / `FilmDetailPage` / `BookDetailPage` با حفظ پارامترهای آدرس (مثل `?t=125`) و استفاده از `history.replaceState` (`navigateToHash(..., { replace: true })`) کاربر را بدون خراب کردن دکمه Back به محتوای اصلی هدایت و آمار `hitCount` و `lastHitAt` را ثبت می‌کنند.
   - **مهاجرت آینده به PostgreSQL + Node.js/Express یا Nginx (چابکان):**
     - جدول پیشنهادی: `CREATE TABLE content_redirects (id TEXT PRIMARY KEY, source_content_id TEXT NOT NULL UNIQUE, source_slug TEXT, target_content_id TEXT NOT NULL, reason TEXT, hit_count INTEGER NOT NULL DEFAULT 0, last_hit_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL, created_by TEXT NOT NULL);`
     - از تب **مدیریت ← محتواها ← مدیریت ریدایرکت‌ها** یا شیت `ریدایرکت‌ها` در اکسل بقای داده، فایل JSON/CSV قوانین ۳۰۱ را استخراج کرده و مستقیماً در middleware اکسپرس (`res.redirect(301, targetPath)`) یا نقشه `map` در Nginx (`return 301 $redirect_target;`) بارگذاری کنید.

---

## ۸. نظرسنجی مشورتی ادمین + میز پایش و ویرایش سریع ناظر (مرحله ۴۶ — `IndexedDB v33`)

1. **جدول‌های جدید `IndexedDB v33` (`polls` و `pollResponses`) و فیلدهای پایش محتوا:**
   - افزودن دو ObjectStore جدید `polls` (با ایندکس‌های `isActive`، `scope`، `targetContentId`) و `pollResponses` (با ایندکس‌های `pollId`، `contentId`، `createdAt` و ایندکس یکتای ترکیبی `by_poll_content_voter` روی `['pollId', 'contentId', 'voterKey']`) به همراه ایندکس `by_lastReviewedAt` روی `contentItems`.
   - افزودن ۳ فیلد اختیاری و غیرمخرب `lastReviewedAt?: string | null`، `lastReviewedBy?: string` و `lastReviewNote?: string` به `ContentItem` (با حفظ کامل وضعیت سه‌حالته `ContentStatus`).
2. **سیستم نظرسنجی مشورتی قابل تنظیم (`pollService.ts` + `AdminPollsPage.tsx` + `ContentAdvisoryPollBox.tsx`):**
   - ادمین با مجوز موجود `content.manage` یا `settings.manage` در مسیر تنبل `#/admin/polls` می‌تواند نظرسنجی‌های «بله/خیر» یا «تشریحی» با دامنه `all` / `format` / `content` بسازد، فعال/غیرفعال کند (بدون حذف پاسخ‌های قبلی) و خروجی CSV امن با محافظت تزریق فرمول (Formula Injection) دریافت کند.
   - **قاعده قاطع مشورتی‌بودن (Advisory-Only Invariant):** ثبت رأی منفی یا پاسخ تشریحی در نظرسنجی **هرگز** به‌صورت خودکار محتوا را حذف نمی‌کند، به سطل زباله نمی‌فرستد و وضعیت (`ContentStatus`) یا سطح اثرگذاری (`impactTier`/`impactLevelId`) را تغییر نمی‌دهد.
   - ویجت عمومی `ContentAdvisoryPollBox` فقط برای محتوای `Published` غیرحذف‌شده در صفحات جزئیات محتوا، فیلم و کتاب نمایش داده می‌شود، ورودی‌های تشریحی (۳ تا ۱۰۰۰ کاراکتر) را از تگ‌های HTML/Script پاک‌سازی و فقط به‌صورت Plain Text نمایش می‌دهد و با محدودیت نرخ ۳ ثانیه‌ای و ایندکس یکتا از رأی تکراری جلوگیری می‌کند.
3. **میز پایش و ویرایش سریع ناظر (`moderationDeskService.ts` + `AdminModerationDeskPage.tsx`):**
   - مسیر تنبل `#/admin/moderation-desk` (با مجوز `content.manage`) با ۵ تب پیش‌فرض (`همه فعال‌ها`، `منقضی / نیازمند بازبینی`، `پرچم تکراری / استثنای ادمین`، `دارای بازخورد نظرسنجی`، `بررسی‌نشده`)، صفحه‌بندی ۲۵تایی و بارگذاری دسته‌ای آمار نظرسنجی بدون N+1 Query.
   - **صف سریال‌سازی اختصاصی به ازای هر `contentId` (Anti-Race Condition Mutex):** تمامی ویرایش‌های سریع هم‌زمان روی یک محتوا به‌ترتیب صف اجرا می‌شوند، هر بار رکورد تازه را از مخزن می‌خوانند، تنها فیلدهای مجاز را تغییر می‌دهند (بدنه، فایل‌ها، زیرنویس‌ها و منابع دست‌نخورده می‌مانند)، خالی کردن همه ۳ گروه سنی کانونیکال را مسدود می‌کنند و برای محتوای داخل سطل زباله خطای `409 ITEM_IN_TRASH` برمی‌گردانند.
   - **تاریخچه نسخه‌ها (مرحله ۳۶) و واگرد ۱ کلیکی (`rollbackQuickEdit`):** هر ویرایش سریع یک اسنپ‌شات در `contentRevisions` (شامل فیلدهای مراحل ۴۲ تا ۴۶) ثبت می‌کند، ایندکس/کش جستجو (مرحله ۳۹) را به‌روز می‌کند و با دکمه واگرد فوری یا مودال تاریخچه، نسخه قبلی را همراه با ثبت نسخه جبرانی `rollback` بازمی‌گرداند.
4. **بکاپ `.bak` با سازگاری رو‌به‌عقب و اکسل بقای داده (مرحله ۴۰):**
   - هر دو جدول `polls` و `pollResponses` در بکاپ `.bak` و سندباکس `MerajAndisheh_RestoreTestDB` ذخیره و بازیابی می‌شوند. هنگام بازیابی بکاپ‌های قدیمی پیش از مرحله ۴۶ که فاقد این دو جدول هستند، جدول‌های جدید به‌صورت خودکار و ایمن خالی مقداردهی می‌شوند تا هیچ خطایی رخ ندهد.
   - ستون‌های `آخرین بررسی ناظر` (`lastReviewedAt`) و `بررسی‌کننده` (`lastReviewedBy`) به شیت `محتواها` و CSV و دو شیت RTL اختصاصی `نظرسنجی‌ها` و `پاسخ‌های_نظرسنجی` (با محافظت فرمول و سقف ۳۲٬۰۰۰ کاراکتر) به اکسل بقای داده افزوده شده‌اند.

---

## ۸.۵. تجربه کاربری مربیان و لایه Adapter پیامک OTP (مرحله ۴۷ — `DB_VERSION = 34`)

1. **مهاجرت غیرمخرب دیتابیس به نسخه ۳۴ (`DB_VERSION = 34`):**
   - `playbackProgress` با کلید ترکیبی `${viewerScope}:${contentId}` و ایندکس‌های `by_viewerScope`، `by_contentId` و `by_updatedAt` (مشمول بکاپ `.bak` و سندباکس بازیابی `MerajAndisheh_RestoreTestDB`، همراه با بازیابی سازگار با بکاپ‌های قدیمی فاقد این جدول).
   - `otpChallenges` با کلید `phoneNormalized` و ایندکس `by_expiresAt` برای نگهداری موقت هش نمکی (`SHA-256 + salt`) کدهای OTP در حالت محلی — **اکیداً مستثنی از فایل بکاپ `.bak`** (`EXCLUDED_SNAPSHOT_STORES`).
2. **تجربه کاربری مربیان در صفحات پخش و کاتالوگ:**
   - **لینک دقیقه‌ای (`?t=`):** پشتیبانی از `125`، `2m5s` و `01:02:05` در هر دو بخش Hash و Query، حفظ خودکار `?t=` در ریدایرکت‌های مرحله ۴۵ (`buildRedirectTargetHash`)، دکمه «کپی لینک دقیقه MM:SS» در `VideoPlayerBox` و `AudioPlayerBox` و اولویت مطلق `?t=` بر موقعیت Resume.
   - **ادامه تماشا (`PlaybackProgressService` و `ContinueWatchingSection`):** نادیده‌گرفتن زیر ۵ ثانیه، ذخیره بهینه با دلتای ۵ ثانیه و Flush فوری در `pause`/`ended`/`visibilitychange`/`unmount`، ثبت تکمیل در `>=95%` (یا `<=10s` مانده برای محتوای بالای ۶۰ ثانیه)، سقف LRU ۲۰۰ رکورد به ازای هر `viewerScope` و فیلتر خودکار محتواهای حذف نرم‌شده (`deletedAt`) یا غیرمنتشر.
   - **بسته پخش آفلاین مربی (`OfflineBundleService` و `OfflineBundleModal`):** تولید `rassam-<safe-slug>-offline.zip` با پیاده‌سازی سبک Store-mode ZIP بدون وابستگی خارجی، شامل فایل رسانه محلی (در صورت موجود بودن)، زیرنویس‌های هم‌نام `.vtt` و `.srt` با `UTF-8 BOM`، کارت شناسنامه قابل چاپ و بدون اسکریپت `spec-card.html` (ایمن در برابر XSS) و `metadata.json`؛ با fallback شفاف برای لینک‌های خارجی/استریم (HLS/DASH) و مسدودسازی برای `Draft` و محتوای سطل زباله.
3. **لایه پورت و آداپتور پنل پیامکی (`SmsOtpAdapter`) و ورود با موبایل OTP:**
   - **قرارداد استاندارد چابکان (`BackendHttpSmsOtpAdapter`):**
     - `POST <baseUrl>/request` با بدنه `{ phone, locale, purpose }`
     - `POST <baseUrl>/verify` با بدنه `{ phone, code }`
     - `GET <baseUrl>/health`
     - با Timeout ۱۰ ثانیه‌ای (`AbortController`) و **صفر کلید API در فرانت‌اند** (تمام کلیدهای پنل پیامکی صرفاً در `.env` سرور چابکان نگهداری می‌شوند).
   - **حالت محلی امن (`MockLocalSmsOtpAdapter`):** تولید کد ۶ رقمی با `crypto.getRandomValues`، ذخیره صرفاً به‌صورت هش نمکی `SHA-256`، Cooldown پیش‌فرض ۶۰ ثانیه، سقف ۳ درخواست در ۱۵ دقیقه، انقضای ۱۲۰ ثانیه، قفل پس از ۵ تلاش اشتباه و ابطال یک‌بارمصرف پس از تأیید.
   - **اصل کمترین دسترسی (`OtpAuthService`):** کاربران جدید ایجادشده از طریق OTP منحصراً نقش `Member` دریافت می‌کنند (هرگز `Admin`/`Staff`). تب «ورود با موبایل (کد پیامکی)» به `LoginPage.tsx` و پنل تنظیمات غیرحساس آداپتور (`AdminSmsOtpSettingsPanel`) به `AdminSettingsPage.tsx` افزوده شده‌اند.

---

## ۸.۶. سیستم ۳ تم رنگی، تنظیمات نمایش کاربر، ۳ محیط سنی و مدیریت ۱۱ جایگاه بصری (مرحله ۴۸ نهایی و یکپارچه — `DB_VERSION = 35`)

1. **سیستم ۳ تم رنگی (`data-color-theme`) و منوی تنظیمات نمایش (`DisplaySettingsPopover`):**
   - سه تم رنگی رسمی روی ریشه سند (`<html>`) با همگام‌سازی پیش از رندر (`ThemeSyncController.tsx` + `useLayoutEffect` ضد-FOUC):
     - **سفید گرم (`light_warm` — پیش‌فرض جدید):** پس‌زمینه `#ECECE6`، کارت `#F7F7F3`، حاشیه `#DCDCD3`، کنترل‌ها `#E2E2DA`، متن `#21251F`، متن فرعی `#5B6158`، اکسنت طلایی-برنزی `#947438` (`#7E612C` در هاور) و هاله نوری گرم.
     - **تیره آبی-مشکی (`dark_navy`):** حفظ کامل و بدون تغییر پالت تیره موجود سامانه (`#0F1226` / `#1A1F3D` / `#23294F` / `#F2F4FF` / `#9AA3C7` / `#7C5CFF` / `#6640F2` / `#00E0B8`).
     - **تیره سبز-طلایی (`dark_emerald`):** پس‌زمینه `#09120E`، کارت `#13241D`، حاشیه `#223B30`، کنترل `#1B3228`، متن `#EFF3EE`، متن فرعی `#9CB0A5`، اکسنت طلایی شامپاینی `#E2C07D` (`#ECCE93` در هاور و متن دکمه `#0D1813`) و هاله نوری زمردی-طلایی.
   - **تنظیمات فونت و اندازه کلمات (`displayPreferencesService.ts`):** ۳ خانواده فونت محلی (`vazirmatn`، `editorial`، `system`) و ۴ مقیاس اندازه متن (`sm: 0.92`، `md: 1.00`، `lg: 1.10`، `xl: 1.20`) از طریق متغیر `--rassam-user-font-scale` روی محتوای اصلی بدون شکستن ارتفاع هدر؛ نگاشت خودکار کلیدهای قدیمی `light -> light_warm` و `dark -> dark_navy`، مقاوم در برابر JSON خراب و Private Mode، و دکمه «بازنشانی».
   - **قانون مرحله ۴۳:** در هدر بالای سایت **هیچ** تغییر نقش یا رده سنی وجود ندارد و صرفاً دکمه فشرده «تنظیمات نمایش» قرار گرفته است.
2. **۳ محیط بصری رده‌های سنی (`data-age-theme`) و ماژول‌های SVG تنبل:**
   - موتور قطعی `resolveAgeVisualTheme` (نگاشت `adult -> youth`، ایزوله‌سازی کامل `/admin`، `/health`، `/setup`، `/account/*`، و هماهنگی هوشمند با تم‌های تیره `dark_navy`/`dark_emerald` بدون سفیدشدن پس‌زمینه).
   - بازطراحی `ChildThemeVisuals.tsx` به سبک **Paper-cut Storybook** (کتاب باز کاغذی با جوانه‌های سبز، خورشید خندان پشت ابرها، موشک‌های کاغذی در مسیر خط‌چین با ستاره‌های طلایی) به همراه `ChildCardCornerBadge`، و جداسازی کامل `ChildThemeVisuals`، `TeenThemeVisuals` و `YouthThemeVisuals` در ۳ Chunk تنبل مجزا در Vite.
   - ایزوله‌سازی کامل مطالعه عمیق مرحله ۳۵ (`[data-deep-reading="true"]`)، کاهش حرکت (`prefers-reduced-motion`) و چاپ (`@media print`) با صفر `data:image/svg+xml` در CSS.
3. **مدیریت المان‌ها و شخصیت‌های بصری در ۱۱ جایگاه سایت (`IndexedDB v35` — `visualElements`):**
   - ارتقای غیرمخرب پایگاه داده از `34` به **`DB_VERSION = 35`** با افزودن ObjectStore جدید `visualElements` (ایندکس‌های `slot`، `isActive`، `sortOrder`) و کش مرجع‌شمار `URL.createObjectURL` (`visualElementUrlCache.ts`).
   - ۱۱ جایگاه غیرمزاحم (`pointer-events: none; user-select: none; overflow-x: clip`): بالای کشوی موبایل (`mobile_drawer_top`)، کف کشوی موبایل (`mobile_drawer_bottom`) در Slide-Over Drawer واقعی موبایل، گوشه پایین شناور (`viewport_floating_corner` با `z-index: 25`)، بنر بالای خانه (`home_hero`)، میانه خانه (`home_mid`)، هدر بانک محتوا (`content_bank_header`)، ستون فیلترها (`content_bank_filters`)، گوشه کارت محتوا (`content_bank_card_corner`)، بالای صفحات جزئیات (`content_detail_header`)، بالای پرتال‌ها (`portals_header`) و فوتر سایت (`site_footer`).
   - **امنیت باینری Magic Bytes و سهمیه:** پذیرش صرفاً `image/png`، `image/webp` و `image/jpeg` تا ۳ مگابایت، **مسدودسازی قطعی فایل SVG (حتی با پسوند جعلی `.png`)**، بهینه‌سازی با `<canvas>` با حفظ کانال آلفا (`<= 512px` استیکر / `<= 1200px` بنر)، سقف ۴۰ المان و ۱۵ مگابایت کل، معافیت کامل از پاک‌سازی ۱۴ روزه مرحله ۴۰، و سریال‌سازی باینری `Blob <-> Base64` تحت امضای `SHA-256` در بکاپ `.bak` و سندباکس بازیابی (`MerajAndisheh_RestoreTestDB`).
   - **پنل مدیریت تنبل (`AdminVisualElementsManager.tsx`):** بارگذاری تنبل در `AdminSettingsPage.tsx` (با RBAC موجود `settings.manage`/`layout.manage`) شامل Drag & Drop، **شبیه‌ساز پیش‌نمایش زنده (۳ تم رنگی × کشوی موبایل / دسکتاپ)**، اسلایدرهای اندازه/فاصله/چرخش/شفافیت، قوانین هدف‌گیری و CRUD کامل.

---

## ۸.۷. بسته اصلاحات جامع پس از تست ۱۰ فازی (Post-Stage 48 QA Polish Pack — بدون تغییر در `DB_VERSION = 35`)

۱۲ ایراد رابط کاربری، منطقی و اعتبارسنجی کشف‌شده پس از مرحله ۴۸ بدون تغییر در ساختار پایگاه‌داده (`DB_VERSION = 35`) و بدون شکستن قوانین CSP یا کلیدهای قفل‌شده برطرف شدند:
1. **اعمال واقعی اندازه متن (`data-font-scale`):** انتقال مقیاس `--rassam-user-font-scale` (`0.92` / `1.00` / `1.10` / `1.20`) به ریشه `html` در `index.css` و `ageThemes.css` به‌جای مقیاس‌گذاری مضاعف روی تگ‌های داخلی، همراه با ایزوله‌سازی کامل بخش مطالعه عمیق (`[data-deep-reading="true"]`).
2. **اصلاح سرریز منوی موضوعات در حالت انگلیسی (LTR):** تبدیل موقعیت‌دهی `TopicMegaMenu.tsx` به ویژگی‌های منطقی CSS (`start-0 end-auto`، `text-start`، `ps-2 border-s` و سقف عرض `min(720px, calc(100vw - 24px))`).
3. **اصلاح سرریز هدر موبایل (`360px–480px`):** انتقال دکمه‌های علاقه‌مندی‌ها، پروفایل، تغییر رمز، خروج و ورود به کشوی منوی موبایل (`MainLayout.tsx`) و حفظ نوار هدر تک‌ردیفه و بدون سرریز افقی.
4. **نمایش خودکار در پرتال فیلم‌ها (`FilmsPortalPage`):** پشتیبانی هم‌زمان از هر دو قالب `Film` و `Video` (`isFilmPortalFormat`)، نمایش بنر شفاف تعداد محتواهای پنهان‌شده توسط فیلتر رده سنی با دکمه ۱کلیکی «نمایش همه رده‌های سنی» و قفسه fallback.
5. **نمایش خودکار در پرتال کتاب‌ها (`BooksPortalPage`):** افزودن قفسه fallback برای کتاب‌های بدون موضوع/غیرشاخص (`uncategorizedBooks`) و کنترل شفاف فیلتر سنی مشابه پرتال فیلم.
6. **نمایش عمومی مجموعه‌ها (`CollectionsPortalPage` و `AdminCollectionsPage`):** فیلتر محتواهای حذف نرم‌شده، رویداد همگام‌سازی زنده `meraj:collections-changed`، دکمه ۱کلیکی «انتشار» در جدول مدیریت مجموعه‌ها و بنر شفاف فیلتر سنی.
7. **تطابق قالب محتوا با نوع فایل اصلی (`fileValidationService.ts` + `contentPublishValidator.ts` + `ContentFormFilesTab.tsx`):** مسدودسازی آپلود و انتشار فایل‌های اصلی (`Main`/`Preview`) ناسازگار با قالب محتوا (مانند رد PDF برای فیلم/ویدیو) با کد `FILE_FORMAT_MISMATCH` / `MAIN_FILE_FORMAT_MISMATCH` و تنظیم پویای `accept`، ضمن آزاد ماندن فایل‌های پیوست (`Attachment`).
8. **تکمیل کلیدهای ترجمه انگلیسی و رفع کلید گم‌شده `catalog.filters.ageGroup`:** افزودن کلید `catalog.filters.ageGroup` در هر دو زبان و تکمیل بیش از ۱۳۰ کلید عمومی انگلیسی در `en.ts` با حفظ قطعی غیاب عمدی `health.card.logs.title`.
9. **زمان‌بند قطعی بکاپ خودکار و خروجی بقای داده (`BackupScheduler` و `SurvivalExportScheduler`):** ماندگاری مبنای زمان‌بندی هفتگی در `localStorage` و محاسبه قطعی `nextRunAtIso` از آخرین بکاپ موفق تا با رفرش صفحه (F5) زمان اجرای بعدی جابه‌جا نشود.
10. **قفسه‌های افقی تک‌ردیفه در صفحه اصلی (`HomeShelfRow.tsx`):** تبدیل شبکه چندردیفه به اسکرول افقی نرم (`snap-x snap-mandatory`) همراه با دکمه‌های ناوبری RTL/LTR در دسکتاپ.
11. **عرض ۱۰۰٪ ظرف مطالعه عمیق (`SanitizedArticleBody.tsx`):** حذف محدودیت `max-w-prose` و اعمال `w-full max-w-full box-border` برای بهره‌گیری کامل از عرض ظرف صفحه.
12. **انیمیشن روان اسلایدر اصلی (`HeroSlider.tsx`):** پیاده‌سازی لایه‌بندی Grid با گذار نرم `opacity` + `translate-x` هماهنگ با RTL/LTR، توقف هنگام hover/focus و احترام به `prefers-reduced-motion`.

---

## ۸.۸. بسته ۱ ارتقای تجربه کاربری پس از مرحله ۴۸ (UX Upgrade Pack 1 — بدون تغییر در `DB_VERSION = 35`)

پنج ارتقای کلیدی تجربه کاربری و کشف محتوا بدون تغییر در نسخه پایگاه‌داده (`DB_VERSION = 35`) و با حفظ کامل قوانین CSP و کلیدهای قفل‌شده پیاده‌سازی شد:
1. **یکدست‌سازی برچسب‌های نمایشی (`taxonomy.ts`, `seed.ts`, `ageGroupFormatters.ts`, `fa/*.ts`, `en.ts`):**
   - نام نمایشی رده سنی `youth` به «جوان و بزرگسال» (`Youth & Adult`)، عنوان مجموعه‌ها به «سیر محتوایی» (`Content Pathways`) و لینک همه محتواها در مگامنو به «مشاهده همه محتواها» (`View All Content`) یکدست شد؛ بدون تغییر در کلیدهای داخلی (`youth`، نگاشت `adult -> youth`، مسیر `/collections`، کلید Stage 30 `layout.nav.contentBank = 'Content Bank'` و خروجی بقای داده `'جوان ۱۶+'`).
2. **خلوت‌سازی ناوبری اصلی (`MainLayout.tsx`, `TopicMegaMenu.tsx`):**
   - حذف لینک مستقیم «بانک محتوا» (`#/content`) از منوی افقی دسکتاپ و ناوبری بالای کشوی موبایل؛ مسیر `#/content` در فوتر، صفحه خانه و گزینه «مشاهده همه محتواها» در مگامنو و آکاردئون موضوعات موبایل دسترس‌پذیر باقی ماند.
3. **کانال‌های رسمی رسام در فوتر و تنظیمات ادمین (`officialChannelsService.ts`, `OfficialChannelIcon.tsx`, `AdminOfficialChannelsPanel.tsx`):**
   - ذخیره JSON در جدول موجود `siteSettings` تحت کلید `Site.OfficialChannels` (صفر مهاجرت دیتابیس)، پشتیبانی از ۹ بستر (ایتا، بله، روبیکا، سروش‌پلاس، آپارات، تلگرام، اینستاگرام، یوتیوب، وب‌سایت) با آیکون‌های Inline SVG بدون CDN، اعتبارسنجی سخت‌گیرانه صرفاً `https://` (مسدودسازی `javascript:`، `data:`، `http:` و مسیرهای نسبی)، باز شدن با `target="_blank" rel="noopener noreferrer"` و مخفی‌شدن خودکار بخش در فوتر هنگام صفر بودن کانال فعال.
4. **زیرساخت فونت محلی آفلاین `.woff2` (`src/web/styles/fonts.css`, `public/fonts/README.md`):**
   - تعریف متغیرهای `--rassam-font-primary` و `--rassam-font-child-display` سازگار با CSP (`font-src 'self' data:`) و راهنمای فعال‌سازی فایل‌های `.woff2` در `public/fonts/`. فونت نمایشی کودک صرفاً روی تیترها/بنرهای محیط کودک اعمال می‌شود و متن بدنه و حالت مطالعه عمیق مرحله ۳۵ (`[data-deep-reading="true"]`) همیشه روی فونت اصلی خوانا می‌مانند.
5. **پیشنهادهای هوشمند آماده بک‌اند (`recommendationService.ts`, `RelatedTopicsBar.tsx`, `SeeAlsoSection.tsx`):**
   - طراحی الگوی Strategy (`IRecommendationProvider` + `LocalContentSimilarityStrategy`) برای تعویض بی‌دردسر با API بک‌اند در آینده.
   - **موضوعات مرتبط در جستجو و بانک محتوا (`RelatedTopicsBar`):** ترکیب ساختار درختی موضوعات (والد/فرزند/هم‌سطح) و هم‌رخدادی در محتواها/برچسب‌ها، با قاعده ضدبن‌بست (حذف قطعی موضوعات بدون محتوای منتشرشده در فیلتر سنی فعلی).
   - **بخش «در کنار این محتوا ببینید» (`SeeAlsoSection` در صفحات جزئیات محتوا، فیلم و کتاب):** امتیازدهی چندمعیاره (موضوع مشترک، برچسب، اشخاص/سخنران، قالب و امتیاز بین‌المللی در حالت انگلیسی)، نوار افقی در موبایل و شبکه در دسکتاپ، مخفی‌شدن در نبود پیشنهاد، و اجرای **خط قرمز مطلق کودک (Zero Leak)** هنگام فعال بودن فیلتر کودک یا انحصاری‌بودن محتوای فعلی برای کودک.

---

## ۸.۹. بسته ۲ ارتقای تعامل و مشارکت مخاطبان و «نذر فرهنگی» (UX Upgrade Pack 2 — بدون تغییر در `DB_VERSION = 35`)

چهار قابلیت تعامل مخاطبان، کانال‌های معتبر، نذر فرهنگی و ماژول‌های توسعه‌ای بدون تغییر در `DB_VERSION = 35`، بدون تغییر در `FEATURE_FLAG_KEYS` (همچنان ۷ کلید) و با پوشش کامل بکاپ `.bak` پیاده‌سازی شدند:
1. **مرکز مشارکت مخاطبان (`#/requests` — `ContentRequestsPage.tsx`):**
   - ارتقای صفحه درخواست محتوا به ساختار ۴ تب واکنش‌گرا: (۱) **درخواست محتوا** (حفظ کامل جریان مرحله ۱۷)، (۲) **ارسال محتوا به ادمین** (`SubmitContentTab.tsx` — عنوان، منبع، موضوع، رده سنی با برچسب «جوان و بزرگسال»، لینک امن `https://` و/یا آپلود اختیاری `.mp4/.webm/.mp3/.pdf` با اعتبارسنجی Magic Bytes و سقف‌های `Upload.MaxVideoMb`/`Upload.MaxOtherMb` + میان‌بر اختیاری ایتای ادمین با کلید `Extension.AdminEitaaUrl`)، (۳) **معرفی کانال** (`SuggestChannelTab.tsx` — ۹ پلتفرم، پذیرش لینک `https://` یا `@handle` ایمن)، و (۴) **کانال‌های معتبر** (`TrustedChannelsTab.tsx` — فیلتر بستر و جستجو، صرفاً در صورت فعال بودن `Extension.TrustedChannelsEnabled`).
2. **صفحه مستقل «نذر فرهنگی» (`#/cultural-vow` — `CulturalVowPage.tsx`):**
   - کنترل‌شده توسط کلید `Extension.CulturalVowEnabled` (به‌صورت پیش‌فرض فعال؛ حضور پویا در منوی دسکتاپ، کشوی موبایل و فوتر).
   - دو تب **نذر مشارکتی (غیرمالی)** (ثبت مهارت‌های چندانتخابی، زمان در دسترس و یادداشت) و **نذر مالی (حمایت)** (متن توضیح قابل‌ویرایش، شماره کارت/شبا/صاحب حساب با دکمه کپی ۱کلیکی، لینک اختیاری `https://` درگاه رسمی و فرم گزارش واریز).
   - **آداپتور درگاه پرداخت آماده بک‌اند (`src/core/services/paymentGatewayAdapter.ts`):** تعریف قرارداد `PaymentGatewayAdapter` (`initiateDonation`, `verifyDonation`) و پیاده‌سازی `OfflineStubPaymentAdapter` (`isOnlineEnabled = false`) بدون هیچ‌گونه کلید/توکن در کد کلاینت، آماده جایگزینی با مسیرهای سرور چابکان.
3. **مدیریت پنل ادمین و بخش «ماژول‌های توسعه‌ای» (`AdminRequestsPage.tsx`, `AdminParticipationTabs.tsx`, `AdminExtensionModulesPanel.tsx`, `AdminSettingsPage.tsx`):**
   - پنل مدیریت ۵تبه در `AdminRequestsPage`: درخواست‌های محتوا، محتواهای ارسالی کاربران (پخش/پیش‌نمایش، دانلود و حذف فایل پیوست + تغییر وضعیت و یادداشت)، کانال‌های پیشنهادی کاربران (با دکمه ۱کلیکی **«تأیید و افزودن به کانال‌های معتبر»**)، مدیریت کامل CRUD کانال‌های معتبر، و مدیریت نذر فرهنگی (فیلتر مشارکتی/مالی و وضعیت پیگیری).
   - کارت مستقل **«ماژول‌های توسعه‌ای»** و **«تنظیمات بخش نذر مالی»** در `AdminSettingsPage` با ذخیره‌سازی امن در جدول موجود `siteSettings` (`Extension.TrustedChannelsEnabled`، `Extension.CulturalVowEnabled`، `Extension.AdminEitaaUrl`، `Extension.TrustedChannels`، `CulturalVow.FinanceConfig`).
4. **ذخیره‌سازی بدون مهاجرت دیتابیس و ایزوله‌سازی کامل (`requests.ts`, `contentRequestService.ts`, `audienceParticipationService.ts`):**
   - افزودن فیلدهای اختیاری `recordType` و `payloadJson` روی `ContentRequestItem` در استور موجود `contentRequests` (شمول خودکار در `.bak` و سندباکس بازیابی)، همراه با فیلتر قطعی `isStandardContentRequest` در `ContentRequestService` تا هیچ رکورد مشارکتی در سهمیه یا فهرست درخواست‌های مرحله ۱۷ تداخل ایجاد نکند.
5. **اصلاحیه تکمیلی بسته ۲ (UX Pack 2 Patch — بدون تغییر در `DB_VERSION = 35`):**
   - **قفل ورود یکپارچه (UI + لایه سرویس):** هر ۴ فرم ثبت/ارسال در `#/requests` (تب‌های درخواست محتوا، ارسال محتوا و معرفی کانال) و `#/cultural-vow` (فرم نذر مشارکتی و گزارش واریز مالی) برای مهمان پشت کامپوننت `ParticipationLoginGate` قرار می‌گیرند و پس از ورود به همان تب (`?tab=...`) بازمی‌گردند؛ در عین حال تب «کانال‌های معتبر» و اطلاعات نمایشی/حساب بانکی/دکمه‌های کپی نذر مالی برای مهمان باز می‌مانند. در لایه سرویس (`AudienceParticipationService`) هر ۴ متد ثبت برای مهمان خطای `401 AUTH_REQUIRED` برمی‌گردانند و برای عضو احرازهویت‌شده `userId: actor.id` را ثبت می‌کنند.
   - **آیکون اختصاصی ۹ پیام‌رسان + آیکون سفارشی ادمین (`PlatformIcon.tsx`, `platformIconService.ts`, `CustomPlatformIconPicker.tsx`):** کامپوننت واحد `PlatformIcon` با ۹ SVG آفلاین مجزا (ایتا، بله، روبیکا، سروش‌پلاس، آپارات، تلگرام، اینستاگرام، یوتیوب، وب‌سایت) و پشتیبانی از `customIconDataUrl` اختیاری با Fallback خودکار. ادمین در مدیریت «کانال‌های رسمی فوتر» و «کانال‌های معتبر» می‌تواند آیکون سفارشی صرفاً PNG/WebP/JPEG (بررسی Magic Bytes، منع قطعی SVG حتی با پسوند جعلی، سقف ۲۰۰ کیلوبایت و کوچک‌سازی Canvas تا ۹۶×۹۶) آپلود یا به حالت پیش‌فرض بازنشانی کند.
   - **بهینه‌سازی جایگاه «نذر فرهنگی»:** حذف لینک «نذر فرهنگی» از نوار منوی افقی هدر دسکتاپ (`MainLayout.tsx`) برای خلوت‌ماندن هدر، حفظ لینک در فوتر و کشوی موبایل، و افزودن بنر دعوت به «نذر فرهنگی و مشارکت در رسام» در پایین `HomePage.tsx` (کاملاً وابسته به `Extension.CulturalVowEnabled`).
6. **اصلاحیه ۲ بسته ۲ (UX Pack 2 Patch 2 — بدون تغییر در `DB_VERSION = 35` و `ALL_PERMISSION_KEYS = 10`):**
   - **چندانتخابی شدن رده سنی کانال‌ها (`ageGroups`):** افزودن آرایه `ageGroups: ('child' | 'teen' | 'youth')[]` با سازگاری عقب‌رو کامل (`adult -> ['youth']`، `all`/خالی -> `['child', 'teen', 'youth']` و رده تکی -> `[رده]`) در `extensionSettingsService.ts` و `audienceParticipationService.ts`؛ جایگزینی سلکت تکی با کامپوننت چک‌باکس چندانتخابی `ChannelAgeGroupCheckboxes` + دکمه «همه رده‌های سنی» در فرم‌های «معرفی کانال» و «مدیریت کانال‌های معتبر» (رد آرایه خالی با خطای `400 AGE_GROUPS_REQUIRED`) و انتقال کامل آرایه `ageGroups` در دکمه ۱کلیکی «تأیید و افزودن به کانال‌های معتبر».
   - **خط قرمز کودک (Zero-Leak) در فهرست عمومی «کانال‌های معتبر» (`TrustedChannelsTab.tsx`):** نمایش برچسب همه رده‌های انتخاب‌شده (یا «مناسب همه رده‌های سنی» هنگام انتخاب هر ۳ رده) و فیلتر قطعی کانال‌ها در زمان فعال بودن فیلتر سنی کودک (`child`) به‌طوری‌که تنها کانال‌های شامل `'child'` نمایش یابند.
   - **صفحه و منوی مستقل «نذر فرهنگی» در پنل ادمین (`#/admin/cultural-vow` — `AdminCulturalVowPage.tsx`):** خروج مدیریت نذر فرهنگی از تب‌های `AdminRequestsPage.tsx` (بازگشت به ۴ تب متمرکز بر درخواست و محتوا/کانال) و انتقال به مسیر تنبل `#/admin/cultural-vow` با آیتم مستقل در سایدبار (`adminNavConfig.ts` و `AdminLayout.tsx`)، کارت‌های آمار KPI، ۲ تب مجزا (نذر مشارکتی و گزارش واریز مالی)، فیلتر وضعیت، یادداشت ادمین، دکمه میان‌بر به تنظیمات مالی در `#/admin/settings` و بنر هشدار غیرمسدودکننده هنگام غیرفعال بودن نمایش عمومی — صرفاً با مجوزهای موجود `['requests.manage', 'settings.manage']` بدون هیچ تغییری در `ALL_PERMISSION_KEYS`.

---

## ۸.۱۰. بسته ۳ بازسازی‌شده: سوالات متداول (FAQ)، پرسش از کارشناس، دسته‌بندی‌های ۱۰۰٪ در اختیار ادمین و پایه هوش مصنوعی (UX Upgrade Pack 3 — بدون تغییر در `DB_VERSION = 35`)

سیستم یکپارچه **سوالات متداول (FAQ)** و **پرسش شخصی از کارشناس** همراه با دسته‌بندی‌های کاملاً داینامیک در اختیار ادمین و زیرساخت ماژولار آداپتور هوش مصنوعی (خاموش به‌صورت پیش‌فرض و عاری از کلید API در کلاینت) بدون تغییر در `DB_VERSION = 35`، `FEATURE_FLAG_KEYS` (۷ کلید) و `ALL_PERMISSION_KEYS` (۱۰ کلید) بازسازی و مستقر شد:
1. **مدل و سرویس سه‌موجودیتی (`src/core/services/expertQaService.ts`):**
   - **دسته‌بندی‌ها (`QaCategory`):** ذخیره در جدول موجود `siteSettings` تحت کلید `ExpertQa.Categories` با مقدار پیش‌فرض کاملاً خالی (`[]`) — بدون هیچ دسته‌بندی کدنویسی‌شده. حذف دسته‌بندی به‌صورت امن (`categoryId -> undefined`) روی پرسش‌ها و سوالات متداول متصل اعمال می‌شود.
   - **سوالات متداول (`FaqItem` — `recordType: 'expert_faq'` در `contentRequests`):** مدیریت‌شده ۱۰۰٪ توسط ادمین با اتصال اختیاری به محتوا (`contentId`)، ترتیب نمایش، وضعیت فعال/غیرفعال و **خط قرمز صفر نشت کودک** در `listPublicFaqsAsync` (در فیلتر `child` فقط FAQهای فعال شامل `'child'` در `ageGroups` برگردانده می‌شوند).
   - **پرسش‌های شخصی کاربران (`ExpertQuestion` — `recordType: 'expert_qa'` در `contentRequests`):** ذاتاً شخصی میان کاربر و کارشناس (حذف کامل مفهوم عمومی/خصوصی از مدل و UI)، با قفل ورود در لایه سرویس (`401 AUTH_REQUIRED` برای مهمان/غیرفعال در `submitQuestionAsync` و `listMyQuestionsAsync`) و ایزوله‌سازی کامل هر دو نوع رکورد از درخواست‌های محتوا، ارسال محتوا، کانال‌ها و نذر فرهنگی (شمول خودکار در `.bak`).
   - **افزودن بدون‌نام به سوالات متداول (`promoteQuestionToFaqAsync`):** ادمین می‌تواند هر پرسش پاسخ‌داده‌شده را با ویرایش متن و انتخاب رده‌های سنی به یک `FaqItem` مستقل و بدون هیچ مشخصه هویتی کاربر تبدیل کند.
2. **صفحه عمومی «سوالات متداول و پرسش از کارشناس» (`#/ask-expert` — `AskExpertPage.tsx`) و ناوبری خلوت:**
   - لینک `#/ask-expert` از نوار منوی افقی هدر دسکتاپ حذف شد و صرفاً در **فوتر سایت** و **کشوی منوی موبایل** (در صورت روشن بودن `Extension.ExpertQaEnabled`) نمایش داده می‌شود.
   - ساختار ۳ تبه واکنش‌گرا: (۱) **سوالات متداول (آکاردئون)** با جستجو، فیلتر دسته‌بندی (صرفاً در صورت وجود حداقل یک دسته‌بندی تعریف‌شده توسط ادمین) و لینک محتوای مرتبط، (۲) **پرسش از کارشناس** (پشت `ParticipationLoginGate` و بدون گزینه عمومی/خصوصی)، و (۳) **سوالات من** (پشت `ParticipationLoginGate`).
3. **باکس سوالات مرتبط و پرسش درباره هر محتوا (`ContentExpertQaSection.tsx` در `ContentDetailPage`، `FilmDetailPage` و `BookDetailPage`):**
   - نمایش آکاردئون جمع‌وجور سوالات متداول متصل به همان اثر (با فیلتر امن کودک) + فرم بازشونده طرح پرسش شخصی (پشت `ParticipationLoginGate` برای مهمان) بدون هیچ سوئیچ عمومی/خصوصی.
   - حفظ کامل تب اختیاری **«دستیار هوشمند این محتوا (به‌زودی)»** هنگام روشن بودن `Extension.AiAssistantPlaceholderEnabled` (پیش‌فرض خاموش) با نمایش سهمیه روزانه (`Extension.AiDailyQuotaPerUser`) و صفر تماس شبکه خارجی.
4. **میز مدیریت ۳ تبه در پنل ادمین (`#/admin/expert-qa` — `AdminExpertQaPage.tsx`):**
   - آیتم مستقل در سایدبار ادمین با شمارنده زنده سؤالات «در انتظار پاسخ» و دسترسی صرفاً با مجوزهای موجود `['requests.manage', 'comments.moderate']`.
   - سه تب منظم: (۱) **پرسش‌های کاربران** (KPI، فیلتر وضعیت/دسته در صورت وجود، پاسخ‌دهی، بستن، حذف و دکمه **«افزودن به سوالات متداول»** با مودال ویرایش متن و رده سنی بدون نام کاربر)، (۲) **مدیریت سوالات متداول (FAQ)** (ایجاد/ویرایش/فعال-غیرفعال/حذف + انتخابگر محتوای مرتبط و چک‌باکس چندانتخابی رده سنی)، و (۳) **مدیریت دسته‌بندی‌ها** (افزودن، تغییر نام، جابه‌جایی بالا/پایین و حذف امن).
5. **پایه آداپتور هوش مصنوعی (`src/core/services/aiAssistantAdapter.ts`) و تنظیمات توسعه‌ای (`AdminExtensionModulesPanel.tsx`):**
   - حفظ کامل قرارداد `AiAssistantAdapter`، پیاده‌سازی آفلاین `OfflineStubAiAdapter` (`mode: 'stub_disabled'`) و تنظیمات کلیدهای `Extension.ExpertQaEnabled`، `Extension.AiAssistantPlaceholderEnabled` و `Extension.AiDailyQuotaPerUser` (۱ تا ۵۰، پیش‌فرض ۳) در کارت «ماژول‌های توسعه‌ای» داخل `AdminSettingsPage.tsx`.

---

## ۸.۱۱. ماژول توسعه‌ای کلاب رسام — بخش ۴-الف (هسته، دفترکل سکه، ۵ مسیر واقعی کسب سکه و حضور روزانه ۷روزه — بدون تغییر در `DB_VERSION = 35`)

گام اول از ماژول توسعه‌ای **کلاب رسام** با معماری آماده اتصال به بک‌اند چابکان و بدون هیچ تغییری در `DB_VERSION = 35`، `FEATURE_FLAG_KEYS` (۷ کلید) و `ALL_PERMISSION_KEYS` (۱۰ کلید) پیاده‌سازی شد:
1. **هسته کلاب و آداپتور آماده بک‌اند (`clubBackendAdapter.ts`, `clubService.ts`):**
   - تعریف قرارداد `ClubBackendAdapter` و پیاده‌سازی پیش‌نمایش محلی `LocalPreviewClubAdapter` (`mode: 'local_preview'`) برای ذخیره رکوردهای `club_ledger` و `club_daily_streak` داخل استور موجود `contentRequests` (شمول خودکار در `.bak` و ایزوله‌سازی کامل از درخواست‌ها، ارسال‌ها، کانال‌ها، نذرها و پرسش‌وپاسخ‌ها).
   - مدیریت متمرکز قوانین در `siteSettings` تحت کلید `Extension.Club.RulesConfig` و کلید فعال‌سازی `Extension.ClubModuleEnabled` با مقدار پیش‌فرض **`false`** (تا زمان روشن‌کردن توسط ادمین در تنظیمات، لینک `#/club` در هدر، کشوی موبایل و فوتر پنهان است و هیچ سکه‌ای ثبت نمی‌شود).
   - تضمین یکتایی idempotent با `dedupKey`، محاسبه موجودی منحصراً از جمع `delta` تراکنش‌های دفترکل و تفکیک سقف خودکار روزانه (`dailyTotalCoinCap`) از پاداش‌های تأیید ادمین.
2. **اتصال واقعی و ضدتقلب هر ۵ مسیر کسب سکه:**
   - **مشاهده/مطالعه محتوا (`useClubContentReward.ts`, `VideoPlayerBox.tsx`, `AudioPlayerBox.tsx`, `ContentDetailPage.tsx`, `FilmDetailPage.tsx`, `BookDetailPage.tsx`):** برای ویدیو/فیلم/صوت شمارش زمان پخش واقعی (`!paused && !seeking` با رد پرش جلو/عقب) تا رسیدن به درصد `minMediaWatchPercent` (پیش‌فرض ۶۰٪)؛ و برای مقاله/کتاب/PDF/تصویر/اسلاید و رسانه خارجی بدون مدت، شمارش ثانیه‌های حضور فعال (`visibilityState === 'visible'`) تا `minNonMediaViewSeconds` (پیش‌فرض ۳۰ ثانیه) با کلید یکتای `content_view:{userId}:{contentId}`.
   - **تکمیل بازی آموزشی (`GamePlayPage.tsx`):** کاملاً مستقل از سیستم امتیاز و جدول رتبه‌بندی بازی؛ مشروط به حضور فعال حداقل `minGameDurationSeconds` (پیش‌فرض ۳۰ ثانیه) و یکتاسازی به ازای هر `sessionId` (`game_complete:{userId}:{gameId}:{sessionId}`) با سقف روزانه بازی.
   - **تأیید ارسال محتوا (`AdminParticipationTabs.tsx`):** اعطای خودکار و یک‌بارمصرف سکه هنگام تغییر وضعیت ارسال کاربر به `'approved'` (`content_submission:{submissionId}`)، معاف از سقف روزانه خودکار.
   - **تأیید نذر فرهنگی غیرمالی (`AdminCulturalVowPage.tsx`):** اعطای یک‌بارمصرف سکه منحصراً برای نذرهای `kind === 'participation'` با وضعیت `'accepted'` یا `'completed'` (`cultural_vow_participation:{vowId}`)، معاف از سقف روزانه؛ نذرهای مالی (`kind === 'donation'`) در لایه سرویس با خطای قطعی `400 FINANCIAL_VOW_NOT_ELIGIBLE` مسدود می‌شوند.
   - **امتیاز حضور روزانه ۷روزه (`ClubPage.tsx`):** محاسبه بر اساس تاریخ تقویمی (`YYYY-MM-DD`) با آرایه ۷تایی قابل ویرایش توسط ادمین (`dailyStreakRewards`، پیش‌فرض `[5, 10, 15, 20, 25, 35, 50]`)، جلوگیری از دریافت تکراری در یک روز و بازنشانی خودکار به روز اول پس از روز هفتم یا ایجاد وقفه تقویمی.
3. **رابط کاربری عمومی (`#/club` — `ClubPage.tsx`, `ClubRewardToast.tsx`) و میز مدیریت (`#/admin/club` — `AdminClubPage.tsx`):**
   - صفحه عمومی `#/club` با گیت ورود مهمان (`ParticipationLoginGate`)، کارت‌های خلاصه موجودی/حضور متوالی/سقف روزانه و ۳ تب (تقویم ۷روزه، راه‌های کسب سکه با قوانین زنده ادمین و دفترکل تراکنش‌ها + بخش آماده جوایز مراحل ۴-ب و ۴-ج) همراه با Toast غیرمزاحم هنگام دریافت سکه.
   - صفحه مستقل `#/admin/club` در سایدبار ادمین با مجوزهای موجود `['settings.manage', 'requests.manage']` (۲ تب: ویرایش کامل قوانین و جدول جستجو/فیلترپذیر دفترکل تراکنش‌ها) و کلید روشن/خاموش «ماژول کلاب رسام» در `AdminExtensionModulesPanel.tsx`.

---

## ۸.۱۲. ماژول توسعه‌ای کلاب رسام — بخش ۴-ب (فروشگاه کلاب، مدیریت سفارش‌ها/جوایز و گردونه شانس SVG — بدون تغییر در `DB_VERSION = 35`)

گام دوم از ماژول توسعه‌ای **کلاب رسام** روی زیرساخت بخش ۴-الف بدون هیچ تغییری در `DB_VERSION = 35`، `FEATURE_FLAG_KEYS` (۷ کلید)، `ALL_PERMISSION_KEYS` (۱۰ کلید) و بدون افزودن لینک به هدر اصلی پیاده‌سازی شد:
1. **تنظیمات و قراردادهای توسعه‌ای (`extensionSettingsService.ts`, `clubBackendAdapter.ts`, `clubService.ts`):**
   - افزودن کلیدهای `Extension.Club.StoreEnabled`، `Extension.Club.StoreItems` (پیش‌فرض کاملاً خالی `[]`) و `Extension.Club.WheelConfig` (پیش‌فرض `segments: []` بدون هیچ داده ساختگی پیش‌فرض).
   - افزودن دو نوع رکورد ایزوله `club_order` و `club_wheel_spin` در `ParticipationRecordType` (ایزوله ۱۰۰٪ از درخواست‌ها، ارسال‌ها، کانال‌ها، نذرها، پرسش‌وپاسخ‌ها و دفترکل سکه) و ۴ نوع تراکنش جدید در دفترکل: `store_purchase`، `order_refund`، `wheel_spin_cost` و `wheel_coin_reward`.
   - آماده‌سازی کامل قرارداد `ClubBackendAdapter` با متدهای `purchaseStoreItem`، `listUserOrders`، `listAllOrders`، `updateOrderStatus`، `getWheelUserStatus` و `spinWheel` (تصمیم‌گیری وزن‌دار سمت سرور/آداپتور) آماده اتصال مستقیم به بک‌اند چابکان.
2. **امنیت تصویر کالاهای فروشگاه (`clubStoreImageService.ts`):**
   - بررسی قطعی باینری Magic Bytes برای تصاویر آپلودی کالاهای فروشگاه (`PNG`، `WebP`، `JPEG` حداکثر ۵۱۲ کیلوبایت، مقیاس خودکار تا ۴۸۰px) و مسدودسازی قاطع فایل‌های `.svg`/`.svgz` و پیلودهای SVG/XML جعلی با نام `.png`.
3. **تب فروشگاه، تب گردونه شانس SVG و بخش «سفارش‌ها و جوایز من» در `#/club` (`ClubWheelSvg.tsx`, `ClubPage.tsx`):**
   - **فروشگاه کلاب:** شبکه واکنش‌گرای کالاهای فعال، بررسی موجودی سکه و کالا، مودال تأیید خرید با یادداشت اختیاری تحویل، کسر اتمیک سکه و ثبت سفارش در صف تحویل.
   - **گردونه شانس تماماً آفلاین SVG (`ClubWheelSvg.tsx`):** ترسیم دقیق قطاع‌های دایره‌ای با کنتراست خودکار متن، انیمیشن نرم CSS (`cubic-bezier`) و پشتیبانی کامل از `prefers-reduced-motion`؛ مدیریت سهمیه رایگان روزانه، تأیید صریح قبل از چرخش پولی با سکه، و پشتیبانی از ۳ نوع جایزه (سکه فوری، جایزه ویژه با ثبت خودکار سفارش در صف تحویل، و پوچ).
   - **تاریخچه و جوایز من:** نمایش لیست سفارش‌های فروشگاه و جوایز غیرسکه‌ای گردونه (همراه با وضعیت، منبع، یادداشت کاربر و پیام/کد تحویل مدیریت) بالای دفترکل کامل تراکنش‌های سکه.
4. **۳ تب جدید در میز مدیریت `#/admin/club` (`AdminClubStoreTab.tsx`, `AdminClubWheelTab.tsx`, `AdminClubOrdersTab.tsx`, `AdminClubPage.tsx`):**
   - **مدیریت فروشگاه:** کلید فعال/غیرفعال‌سازی فروشگاه و CRUD کامل کالاها همراه با آپلود ایمن تصویر.
   - **مدیریت گردونه شانس:** تنظیم سیاست چرخش رایگان/پولی، دکمه اختیاری و دستی «بارگذاری الگوی پیشنهادی»، ویرایشگر خانه‌ها با نمایش درصد احتمال زنده و پیش‌نمایش زنده SVG کنار فرم.
   - **سفارش‌ها و تحویل جوایز (با شمارنده در انتظار تحویل):** فیلتر بر اساس منبع/وضعیت/جستجو، ثبت پیام یا کد تحویل قابل مشاهده برای کاربر، ثبت تحویل و لغو سفارش همراه با بازگشت یک‌بارمصرف (idempotent) سکه (`order_refund:{orderId}`) و بازگشت یک‌بارمصرف موجودی کالا.
5. **اصلاحیه تکمیلی بخش ۴-ب کلاب رسام (تفکیک نوع تحویل فروشگاه، رفع انیمیشن گردونه و شانس مجدد واقعی — بدون تغییر در `DB_VERSION = 35`):**
   - **سه نوع تحویل محصول در فروشگاه (`deliveryType`):** پشتیبانی از تحویل فوری کد تخفیف/لایسنس (`instant_code` در دو حالت «کد عمومی ثابت» و «استخر کدهای یکتا» با همگام‌سازی خودکار موجودی، برداشت FIFO در هر خرید و بازگشت کد در صورت لغو سفارش)، تحویل فوری فایل دیجیتال (`instant_file` با آپلود مستقیم `.pdf/.mp3/.mp4/.zip/.png/.jpg` تا ۲۵ مگابایت از طریق `IFileStorage` و بررسی Magic Bytes + منع قطعی `.svg`/XML و/یا لینک خارجی صرفاً `https://` و دانلود مجاز منحصراً برای خریدار یا ادمین)، و تحویل دستی/فیزیکی (`manual_delivery` به‌عنوان پیش‌فرض سازگار عقب‌رو برای کالاهای قبلی). تحویل فوری بلافاصله سفارش را با وضعیت `delivered` ثبت می‌کند و کد (با دکمه کپی ۱کلیکی) یا دکمه دانلود/لینک فایل هم در پنجره موفقیت خرید و هم به‌صورت دائمی در بخش «تاریخچه و جوایز من» قابل دسترسی است.
   - **شانس مجدد واقعی گردونه (`extra_spin`) در برابر پوچ (`empty`):** تفکیک کامل نوع جایزه به ۴ حالت (`coins`، `custom_prize`، `extra_spin` و `empty`)؛ برخورد به `extra_spin` به‌صورت واقعی `+۱` چرخش رایگان اضافه به سهمیه همان روز کاربر می‌افزاید (با سقف ایمن ۵ چرخش جایزه در روز `CLUB_WHEEL_MAX_DAILY_EXTRA_SPINS` برای جلوگیری از حلقه بی‌نهایت)، در حالی که `empty` بدون پاداش و بدون چرخش اضافه ثبت می‌شود.
   - **تضمین انیمیشن چرخش روان گردونه (`ClubWheelSvg.tsx` و `ClubPage.tsx`):** نگهداری نشانگر بالای گردونه خارج از لایه چرخان `.wheel-rotator`، اعمال چرخش با `double-requestAnimationFrame` و گذار نرم `4200ms cubic-bezier(0.12, 0.82, 0.18, 1)` (با احترام به `prefers-reduced-motion`)، و بازخوانی بی‌صدا (`loadClubState(true)`) پس از پایان انیمیشن تا کامپوننت گردونه هرگز حین یا بعد از چرخش Unmount نشود.

---

## ۸.۱۳. ماژول توسعه‌ای کلاب رسام — بخش ۴-ج (قرعه‌کشی‌های چندبرنده و سیستم پیامک دوگانه آنی/زمان‌بندی‌شده — بدون تغییر در `DB_VERSION = 35`)

گام سوم و پایانی ماژول توسعه‌ای **کلاب رسام** روی زیرساخت بخش‌های ۴-الف و ۴-ب بدون هیچ تغییری در `DB_VERSION = 35`، `FEATURE_FLAG_KEYS` (۷ کلید)، `ALL_PERMISSION_KEYS` (۱۰ کلید) و بدون افزودن لینک به هدر اصلی پیاده‌سازی شد:
1. **قرعه‌کشی‌های چندبرنده (عمومی برای همه رده‌های سنی) (`extensionSettingsService.ts`, `clubBackendAdapter.ts`, `clubService.ts`):**
   - نگهداری پیکربندی و فهرست قرعه‌کشی‌ها زیر کلید `Extension.Club.Lotteries` با پیش‌فرض کاملاً خالی (`lotteries: []`) و کلید فعال/غیرفعال‌سازی `lotteriesEnabled`.
   - ثبت بلیت‌ها (`club_lottery_ticket`) در مخزن `contentRequests` با ایزوله‌سازی ۱۰۰٪ از درخواست‌ها، مشارکت‌ها، نذرها، پرسش‌وپاسخ، دفترکل و سفارش‌ها (به‌صورت خودکار شامل بکاپ `.bak`).
   - خرید شانس با کسر اتمیک سکه (`lottery_ticket_purchase`)، رعایت سقف هر کاربر (`maxTicketsPerUser` یا بدون سقف)، اجرای قرعه‌کشی وزن‌دار **بدون تکرار** (`Weighted Sampling Without Replacement`) با انتخاب دقیقاً `min(winnerCount, uniqueParticipants)` برنده یکتا، ثبت خودکار سفارش جایزه (`source: 'lottery'`, `coinCost: 0`, `status: 'pending_delivery'`) برای هر برنده، و لغو قرعه‌کشی همراه با بازگشت یک‌بارمصرف (`idempotent`) سکه شرکت‌کنندگان (`lottery_ticket_refund`).
   - اعتبارسنجی باینری Magic Bytes تصویر اختیاری قرعه‌کشی (`PNG`/`WebP`/`JPEG`) و مسدودسازی قاطع `.svg`/XML.
2. **سیستم پیامک دوگانه آنی و زمان‌بندی‌شده متصل به آداپتور مرحله ۴۷ (`smsOtpAdapter.ts`, `mockLocalSmsOtpAdapter.ts`, `otpAuthService.ts`, `clubService.ts`):**
   - اتصال مستقیم به سرویس پیامک موجود پروژه (`OtpAuthService` / `SmsOtpAdapter` با متد `dispatchNotificationBatchAsync`) بدون ساخت سرویس پیامک موازی و بدون هیچ کلید API در فرانت‌اند.
   - تفکیک دقیق مخاطبان: کمپین **اطلاع‌رسانی قرعه‌کشی** (`lottery_announcement`) برای کل اعضای فعال دارای حساب کاربری و کمپین **نتیجه قرعه‌کشی** (`lottery_result` — صرفاً برای قرعه‌کشی‌های `drawn`) منحصراً برای شرکت‌کنندگان همان قرعه‌کشی؛ نمایش پیش‌نمایش زنده تعداد کل/موبایل معتبر/فاقد موبایل همراه با شماره‌های پوشش‌داده‌شده (`0912***4567`).
   - ویرایشگر آزاد متن پیامک در اختیار ادمین با دکمه‌های درج سریع `{title}`، `{prize}` و `{drawDate}` و شمارشگر زنده کاراکتر و صفحه پیامک فارسی، همراه با انتخاب **ارسال آنی** (`sent_preview`) یا **زمان‌بندی‌شده** (`scheduled_for_server` با امکان ویرایش متن/زمان و لغو).
3. **رابط کاربری عمومی و میز مدیریت (`ClubLotteriesTabPanel.tsx`, `ClubPage.tsx`, `AdminClubLotteriesTab.tsx`, `AdminClubSmsTab.tsx`, `AdminClubOrdersTab.tsx`, `AdminClubPage.tsx`):**
   - افزودن تب **«قرعه‌کشی‌ها»** در `#/club` (قرعه‌کشی‌های فعال، مودال تأیید تعداد شانس و کسر سکه، نمایش برندگان قرعه‌کشی‌های برگزارشده و نشان ویژه برنده با میان‌بر به «تاریخچه و جوایز من»).
   - افزودن تب‌های **«قرعه‌کشی‌ها»** و **«پیامک قرعه‌کشی»** در `#/admin/club` (شامل میان‌بر مستقیم ارسال پیامک از کارت هر قرعه‌کشی و افزودن فیلتر منبع «جایزه قرعه‌کشی کلاب» در تب سفارش‌ها).

## ۸.۱۴. تکمیل سیستم یکپارچه تحویل جوایز کلاب رسام (تحویل فوری در گردونه و قرعه‌کشی + فرم آدرس/کد پستی و کد رهگیری — بدون تغییر در `DB_VERSION = 35`)

چرخه عملیاتی تحویل جوایز در کل ماژول کلاب رسام (فروشگاه، گردونه شانس و قرعه‌کشی‌ها) با حفظ ۱۰۰٪ سازگاری عقب‌رو برای رکوردهای پیشین (پیش‌فرض `manual_delivery`) و بدون هیچ تغییری در `DB_VERSION = 35`، `FEATURE_FLAG_KEYS` (۷ کلید) و `ALL_PERMISSION_KEYS` (۱۰ کلید) تکمیل و یکپارچه شد:
1. **تحویل فوری (`instant_code` و `instant_file`) در گردونه شانس و قرعه‌کشی‌ها (`clubBackendAdapter.ts`, `clubService.ts`, `AdminPrizeDeliveryFields.tsx`, `AdminClubWheelTab.tsx`, `AdminClubLotteriesTab.tsx`):**
   - افزودن پیکربندی یکپارچه `PrizeDeliveryConfig` به خانه‌های `custom_prize` گردونه و به تعریف قرعه‌کشی‌ها با پشتیبانی از «کد عمومی ثابت»، «استخر کدهای یکتا»، آپلود فایل دیجیتال با اعتبارسنجی Magic Bytes و منع قاطع `.svg` و لینک امن `https://`.
   - در گردونه شانس، با هر بار برنده شدن خانه `unique_pool` یک کد مصرف و ذخیره می‌شود و در صورت اتمام کدها (`isWheelSegmentExhausted`) خانه به‌طور خودکار از انتخاب چرخش حذف می‌گردد (همراه با نشان هشدار «کدها تمام شد» در پنل ادمین).
   - در قرعه‌کشی‌های چندبرنده با حالت `unique_pool`، اعتبارسنجی حداقل تعداد کد یکتا برابر با `winnerCount` اعمال شده و هنگام اجرای قرعه‌کشی برای هر برنده یک کد اختصاصی تحویل آنی (`status: 'delivered'`, `deliveredAt`) ثبت می‌شود.
2. **فرم ساختاریافته و اجباری آدرس و تماس + وضعیت `awaiting_address` (`ClubShippingAddressFormFields.tsx`, `ClubPage.tsx`):**
   - خرید کالاهای `manual_delivery` در فروشگاه کلاب مستلزم تکمیل فرم ساختاریافته گیرنده (نام و نام خانوادگی، موبایل نرمال‌شده ایران، استان/شهر اختیاری، نشانی کامل و کد پستی ۱۰ رقمی) است و سفارش مستقیماً در وضعیت `pending_delivery` ثبت می‌شود.
   - برنده شدن جوایز `manual_delivery` در گردونه و قرعه‌کشی، سفارش را در وضعیت جدید **`awaiting_address`** («نیاز به ثبت آدرس تحویل») ایجاد می‌کند؛ صاحب سفارش از طریق `submitOrderShippingInfoAsync` (با بررسی مالکیت `403 FORBIDDEN` و قفل ویرایش پس از تحویل/لغو `ORDER_NOT_EDITABLE`) آدرس خود را ثبت/ویرایش کرده و سفارش به `pending_delivery` منتقل می‌شود.
3. **ارتقای میز تحویل جوایز ادمین و نمایش کد رهگیری به کاربر (`AdminClubOrdersTab.tsx`, `AdminClubPage.tsx`, `ClubPage.tsx`):**
   - افزودن فیلتر وضعیت `awaiting_address` و شمارش آن در نشان توجه تب «سفارش‌ها و تحویل جوایز».
   - غنی‌سازی هر سفارش در میز ادمین با اطلاعات تماس حساب کاربری (`email`/`mobile`)، نمایش کامل `shippingInfo` به همراه دکمه ۱کلیکی «کپی مشخصات پستی»، و فیلد اختصاصی **`trackingOrDeliveryCode`** («کد رهگیری پستی / کد تحویل») + ثبت زمان `deliveredAt` که در بخش «تاریخچه و جوایز من» با دکمه کپی فوری به کاربر نمایش داده می‌شود.

## ۸.۱۵. پیشنهاد زنده موضوعات هنگام تایپ در جستجو (Search Autocomplete — بدون تغییر در `DB_VERSION = 35`)

قابلیت پیشنهاد زنده موضوعات هنگام تایپ در تمام کادرهای جستجوی سایت (هدر دسکتاپ، جستجوی موبایل، صفحه بانک محتوا `#/content` و صفحه جستجو `#/search`) بدون حذف نوار «موضوعات مرتبط» در صفحه نتایج و بدون هیچ تغییری در `DB_VERSION = 35`، `FEATURE_FLAG_KEYS` (۷ کلید) و `ALL_PERMISSION_KEYS` (۱۰ کلید) پیاده‌سازی شد:
1. **موتور پیشنهاد زنده موضوعات (`src/core/services/recommendationService.ts`):**
   - افزودن متد `suggestTopicsForQuery` و الگوریتم خالص `computeTopicSuggestionsForQuery` با شرط شروع **حداقل ۲ کاراکتر نرمال‌شده** (نرمال‌سازی کامل فارسی/عربی `ک/ك`، `ی/ي`، اعراب، نیم‌فاصله و ارقام از طریق `SearchNormalizer`).
   - تفکیک نتایج به ۲ گروه بدون هم‌پوشانی: **`directMatches`** (حداکثر ۵ مورد با اولویت `startsWith` > ابتدای کلمه > `includes` و همراهی `parentTitle` برای زیرموضوع‌ها) و **`relatedSuggestions`** (حداکثر ۴ مورد از درخت موضوعی و هم‌رخدادی در محتواهای منتشرشده).
   - اعمال قاطع **قانون ضد بن‌بست** (حذف موضوعات دارای ۰ محتوای منتشرشده) و **قانون صفر نشت کودک** (در حالت `child` فقط موضوعات دارای حداقل ۱ محتوای `Published` غیرحذف‌شده با تگ `child` پیشنهاد می‌شوند).
2. **کامپوننت مشترک و دسترس‌پذیر (`src/web/components/TopicSearchInput.tsx`, `HeaderSearchBox.tsx`, `CatalogExplorerView.tsx`):**
   - طراحی کادر جستجوی مشترک با `debounce` سبک (`135ms`)، هایلایت ۱۰۰٪ امن React بدون `dangerouslySetInnerHTML`، ناوبری کامل کیبورد (`ArrowDown`/`ArrowUp`/`Enter`/`Escape`)، دکمه پاک‌سازی سریع (`×`)، فوتر ثابت «جستجوی متنی در همه محتواها» و ویژگی‌های استاندارد ARIA (`combobox`/`listbox`/`option`) سازگار با ۳ تم رنگی و RTL/LTR.

## ۸.۱۶. بازطراحی جستجوی زنده دو‌بخشی («محتوا» + «محتوای پیشنهادی») و یکپارچه‌سازی نام نمایشی برند «رسام» (بدون تغییر در `DB_VERSION = 35`)

در اصلاح یکپارچه پایانی (بدون هیچ تغییری در `DB_VERSION = 35`، نام فنی IndexedDB، سندباکس بازیابی `MerajAndisheh_RestoreTestDB`، امضای `.bak`، `FEATURE_FLAG_KEYS` و `ALL_PERMISSION_KEYS`):
1. **موتور و لیست کشویی دو‌بخشی جستجوی زنده (`src/core/services/recommendationService.ts`, `src/web/components/TopicSearchInput.tsx`, `HeaderSearchBox.tsx`, `CatalogExplorerView.tsx`):**
   - افزودن متد `suggestContentSearch` و الگوریتم خالص `computeContentSearchSuggestions` (با حفظ کامل `suggestTopicsForQuery` برای سازگاری عقب‌رو و حفظ کامل `<RelatedTopicsBar />` در صفحه بانک محتوا).
   - نمایش دقیقاً ۲ بخش پس از تایپ ≥۲ کاراکتر نرمال‌شده (با `debounce` ۱۲۰ میلی‌ثانیه):
     - **بخش ۱ — «محتوا» (`directContents`، حداکثر ۵ مورد):** تطابق مستقیم محتواهای منتشرشده و غیرحذف‌شده روی ۴ محور عنوان (با اولویت دقیق `+100` > ابتدا `+75` > ابتدای کلمه `+55` > شامل `+40`)، موضوع متصل (`+25`)، شخصیت/سخنران (`+25`)، کلیدواژه/برچسب (`+25`) و چکیده (`+10`) همراه با هایلایت امن عنوان، نشان قالب و مسیر مستقیم جزئیات (`#/films/:slug`، `#/books/:slug`، `#/content/:slug`).
     - **بخش ۲ — «محتوای پیشنهادی» (`recommendedContents`، حداکثر ۴ مورد با هم‌پوشانی صفر):** آثار مرتبط دارای امتیاز ارتباط > ۰ از موضوع مشترک (`+30`)، خانواده موضوعی والد/فرزند/هم‌سطح (`+20`)، شخصیت مشترک (`+20`) و برچسب مشترک (`+15`).
   - اعمال قاطع **قانون صفر نشت کودک** پیش از امتیازدهی هر دو بخش (در حالت `child` حتی با تایپ دقیق عنوان یک محتوای غیرکودک، هیچ نتیجه‌ای در هیچ‌یک از دو بخش نشت نمی‌کند) همراه با حالت خالی کوتاه و فوتر ثابت «جستجوی کامل برای «{query}» در همه محتواها».
2. **تغییر نام نمایشی برند به «رسام» / `Rassam` با مهاجرت خودکار امن:**
   - افزودن تابع `normalizeLegacyBrandSiteTitle` در `src/core/services/settingsManagementService.ts` برای تبدیل خودکار مقادیر پیش‌فرض قدیمی ذخیره شده (`معراج اندیشه` → `رسام` و `Meraj Andisheh` → `Rassam`) در خوانش عمومی و پنل تنظیمات بدون دست‌زدن به عناوین سفارشی ثبت‌شده توسط ادمین.
   - یکپارچه‌سازی نام نمایشی در `index.html` (بدون تغییر CSP)، `public/manifest.webmanifest`، `public/pwa-icon.svg`، `src/infrastructure/data/seed.ts`، `stage18LayoutSeed.ts`، `AuthContext.tsx`، `storyService.ts`، `survivalExportService.ts` و فایل‌های ترجمه `fa/public.ts`، `fa/admin.ts` و `en.ts`.
   - ثبت آزمون رگرسیون جامع `stage48.contentSearchAutocompleteAndRassamBrand` در `src/tests/stages/stage48.test.ts`.

---

## ۹. قوانین و مرزهای غیرقابل‌تغییر پروژه (Immutable Guardrails)

1. **قفل کلیدهای سیستم:**
   - `FEATURE_FLAG_KEYS` (دقیقاً ۷ کلید) و `ALL_PERMISSION_KEYS` (دقیقاً ۱۰ کلید) نباید بدون به‌روزرسانی کامل قرارداد امنیتی و آزمون‌های مراحل ۶ و ۹ تغییر کنند.
2. **وضعیت سه‌حالته محتوا:**
   - `ContentStatus` همواره ساده و سه‌حالته (`Draft`, `Published`, `Archived`) حفظ می‌شود (سطل زباله ۳۰ روزه صرفاً از فیلدهای `deletedAt`/`purgeAt` استفاده می‌کند).
3. **کلید عمداً حذف‌شده در `en.ts`:**
   - کلید `health.card.logs.title` به‌صورت عمدی در `src/web/resources/en.ts` حذف شده است تا آزمون Fallback ترجمه مرحله ۳۰ (`stage30.tests.ts`) همواره صحت بازگشت به فارسی را بسنجد.
4. **عدم همپوشانی ماژول‌های ترجمه فارسی:**
   - سه فایل `src/web/resources/fa/public.ts`، `admin.ts` و `healthTests.ts` نباید هیچ کلید تکراری با هم داشته باشند (تضمین‌شده توسط آزمون مرحله ۳۸).
5. **سیاست امنیتی CSP و نبود وابستگی‌های سنگین:**
   - متاتگ CSP در `index.html` باید همواره از آزمون `validateCspPolicy` در `securityAuditService.ts` عبور کند؛ افزودن اسکریپت‌های CDN خارجی ممنوع است.
6. **تضمین سلامت در `#/health`:**
   - پیش از هر انتشار، اجرای `npx tsc --noEmit`، `npm run build` و تمامی آزمون‌های مراحل ۱ تا ۴۸ در `#/health` الزامی است.

---

## ۱۰. جمع‌بندی نهایی آمادگی اتصال به بک‌اند چابکان (مراحل ۱ تا ۴۸)

پلتفرم بانک محتوای **«رسام» (Rassam / MerajAndisheh)** در پایان مرحله ۴۸ نهایی و یکپارچه با معماری پاک ۴لایه و الگوی Ports & Adapters آماده اتصال تدریجی به زیرساخت ابری **چابکان (Node.js/Express + PostgreSQL + Object Storage + پنل پیامکی)** است:

1. **لایه‌های آماده تعویض بدون تغییر در رابط کاربری (Drop-in Adapters):**
   - **احراز هویت و پیامک OTP (`src/core/ports/smsOtpAdapter.ts`):** تعویض حالت `mock_local` با `backend_http` از پنل تنظیمات ادمین و پیاده‌سازی ۳ مسیر سرور (`POST /api/auth/otp/request`، `POST /api/auth/otp/verify`، `GET /api/auth/otp/health`) با نگهداری کلید پنل پیامکی صرفاً در `.env` سرور چابکان.
   - **دیتابیس رابطه‌ای PostgreSQL (نسخه قرارداد `DB_VERSION = 35`):** کلیه موجودیت‌های دامنه در `src/core/domain/` (`ContentItem` با فیلدهای هویتی مراحل ۴۲–۴۶، `contentSubtitles`، `contentRedirects`، `polls`/`pollResponses`، `playbackProgress`، `visualElements`، `contentRevisions` و `auditLogs`) دارای شناسه، زمان UTC و جداول معادل آماده مهاجرت هستند؛ جدول موقت `otpChallenges` صرفاً سمت سرور/Redis مدیریت شده و هرگز وارد بکاپ `.bak` نمی‌شود.
   - **ذخیره‌سازی فایل، استریم تطبیقی و بسته آفلاین:** `IFileStorage` و پخش‌کننده تطبیقی مرحله ۳۴ آماده اتصال به Object Storage سازگار با S3 چابکان و لینک‌های امضاشده HLS/DASH هستند؛ المان‌های بصری `visualElements` نیز در فاز بک‌اند به‌راحتی به URLهای Object Storage نگاشت می‌شوند.
   - **مهاجرت لینک‌های ۳۱۰/۳۰۱ و بقای داده:** فایل‌های `.bak` دارای امضای SHA-256 (شامل باینری‌های `visualElements` در قالب Base64)، سندباکس تست بازیابی (`MerajAndisheh_RestoreTestDB`)، خروجی اکسل چندشیت RTL و خروجی JSON/CSV قوانین ریدایرکت ۳۰۱ مسیر مهاجرت بدون ریزش داده را تضمین می‌کنند.
2. **کارایی، امنیت و تجربه چندسنی در تولید:**
   - بارگذاری تنبل مسیرهای ادمین/پروفایل/تست‌ها، ماژول‌های ترجمه فارسی، پنل مدیریت المان‌های بصری (`AdminVisualElementsManager`) و ۳ ماژول SVG محیط‌های سنی (`ChildThemeVisuals`، `TeenThemeVisuals`، `YouthThemeVisuals`) باعث حداقل حجم باندل اولیه می‌شود.
   - سیاست CSP سخت‌گیرانه، بررسی Magic Bytes و مسدودسازی قطعی آپلود SVG، پاک‌سازی XSS، حفاظت ضدتزریق فرمول CSV/Excel، اصل کمترین دسترسی (`Member` برای ثبت‌نام OTP)، کنتراست WCAG 2.1 AA در هر ۳ تم رنگی و پوشش کامل آزمون‌های رگرسیون مراحل ۱ تا ۴۸ آمادگی استقرار تولیدی را تضمین می‌کنند.

---

## English Executive Summary

- **Architecture:** Clean 4-layer SPA (`src/core`, `src/infrastructure`, `src/web`, `src/tests`), zero new external npm dependencies, strict CSP compliance, and lazy-loaded admin/profile/test/visual modules.
- **Stage 42–48 Schema (`IndexedDB v35`):** Non-destructive upgrades adding 9 optional content identity fields (`v28`), 3 canonical age groups (`v29`), Search Synonyms + Zero-Result Search Radar (`v30`), Multilingual Subtitles (`contentSubtitles`, `v31`), Soft-Delete Trash metadata + Safe Redirects (`contentRedirects`, `v32`), Admin-Configurable Advisory Polls (`polls`, `pollResponses`) + Moderator review stamps (`v33`), Stage 47 Educator Resume Playback (`playbackProgress`) + Ephemeral SMS OTP Challenges (`otpChallenges`, strictly excluded from `.bak`) (`v34`), and Stage 48 Admin Visual Elements (`visualElements` store with `slot`, `isActive`, `sortOrder` indexes, Blob↔Base64 `.bak` support, and Stage 40 cleanup exemption) (`v35`).
- **Stage 48 Final Unified Visual & Display System:** 3 color themes (`light_warm`, exact-preserved `dark_navy`, `dark_emerald`), 3 font families, 4 text scales (`DisplaySettingsPopover` with zero header age-switcher), 3 age-adaptive environments (`child` Paper-cut Storybook, `teen`, `youth` incl. `adult -> youth`) with 3 separately code-split lazy inline SVG modules, Stage 35 Deep-Reading & print isolation, real Mobile Slide-Over Drawer, and 11 non-blocking admin-managed visual placement slots with binary Magic Bytes validation (strict SVG upload ban) and a 3-theme Live Preview Simulator.
- **Chabokan Backend Readiness (Stages 1–48):** Ports & Adapters ready for PostgreSQL, S3 Object Storage/HLS, Express/Nginx 301 redirect maps, and Chabokan SMS OTP HTTP endpoints (`/api/auth/otp/{request,verify,health}`) with zero frontend secrets.
- **Immutable Guardrails:** Keep `FEATURE_FLAG_KEYS` (7), `ALL_PERMISSION_KEYS` (10), 3-state `ContentStatus`, `health.card.logs.title` omitted in `en.ts`, zero overlap across `fa/{public,admin,healthTests}.ts`, zero age-switcher in `<header>`, and 100% pass rate across Stages 1–48 tests.




