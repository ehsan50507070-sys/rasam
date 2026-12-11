# مستند تحویل فنی و نگهداری پلتفرم بانک محتوای «رسام» (HANDOVER.md)

> **نسخه معماری:** مرحله ۴۲ (Stage 42) — پایگاه داده `IndexedDB v28`  
> **زبان مستند:** فارسی (همراه با چکیده انگلیسی در انتها برای توسعه‌دهندگان بین‌المللی)  
> **هدف:** تحویل شفاف، ضدقفل‌شدگی (Anti-Lock-In) و قابل‌نگهداری برای تیم‌های توسعه، محتوا و زیرساخت آینده.

---

## ۱. نقشه معماری ۴ لایه و ماژول‌های کلیدی

پروژه از الگوی **Clean Architecture** در ۴ لایه مستقل تبعیت می‌کند و وابستگی‌ها همواره به سمت هسته (`src/core`) است:

| لایه | مسیر | مسئولیت و فایل‌های کلیدی |
| :--- | :--- | :--- |
| **هسته (Core)** | `src/core/` | مدل‌های دامنه (`domain/content.ts`, `domain/taxonomy.ts`, `domain/survivalExport.ts`)، اینترفیس مخازن (`abstractions/*`) و سرویس‌های خالص منطق کسب‌وکار (`contentIdentityService.ts`, `contentManagementService.ts`, `contentCatalogService.ts`, `smartImportParser.ts`, `survivalExportSerializer.ts`). بدون وابستگی به DOM یا React. |
| **زیرساخت (Infrastructure)** | `src/infrastructure/` | پیاده‌سازی IndexedDB و مایگریشن‌های غیرمخرب (`data/migrations.ts`, `data/IndexedDbDataStore.ts`, `data/IndexedDbBackupSnapshotProvider.ts`)، تنظیمات محیطی (`config/envConfig.ts`)، زمان‌بند بقای داده (`jobs/SurvivalExportScheduler.ts`) و فایل‌استوریج (`storage/*`). |
| **رابط کاربری (Web)** | `src/web/` | کامپوننت‌های React + Tailwind با بارگذاری تنبل (Code-Splitting) در سطح صفحات و تب‌های مدیریت (مرحله ۴۱: `admin/pages/contentForm/*`, `admin/pages/layout/*`, `admin/pages/portals/*`, `pages/profile/*`) و ترجمه‌های سه‌بخشی (`resources/fa/public.ts`, `admin.ts`, `healthTests.ts` و `en.ts`). |
| **آزمون‌ها (Tests)** | `src/tests/` | رجیستری آزمون‌های مراحل ۱ تا ۴۲ (`stageTestRegistry.ts`) با بارگذاری تنبل هر مرحله و قابل‌اجرا در صفحه `#/health` و محیط Node (`tsx`). |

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

## ۵. قوانین و مرزهای غیرقابل‌تغییر پروژه (Immutable Guardrails)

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
   - پیش از هر انتشار، اجرای `npx tsc --noEmit`، `npm run build` و تمامی آزمون‌های مراحل ۱ تا ۴۲ در `#/health` الزامی است.

---

## English Executive Summary

- **Architecture:** Clean 4-layer SPA (`src/core`, `src/infrastructure`, `src/web`, `src/tests`), zero new external npm dependencies, strict CSP compliance, and Stage 41 lazy-loaded admin/profile tab modules.
- **Stage 42 Schema (`IndexedDB v28`):** Non-destructive upgrade adding 9 optional content identity fields (`targetGender`, `publishedDate`, `durationSeconds`, `isInternational`, `audienceLevel`, `productionYear`, `reviewDueDate`, `speakerName`, `impactTier`) with automatic 2-tier impact (`nab` / `normal`) synchronization against legacy `impactLevelId`.
- **Smart Import & Anti-Lock-In Survival Exports:** All 9 fields are supported in `[شروع قالب]` Smart Import templates and synced across Stage 40 RTL Excel (`.xls`), RFC-4180 CSV, Smart-Import `.txt` archives (full round-trip), and `.bak` full snapshots — with zero secrets/PII exported.
- **Future PostgreSQL Migration:** Swap IndexedDB repository implementations behind `src/core/abstractions/*` in `appContainer.ts` without modifying core business logic or UI components.
- **Immutable Guardrails:** Keep `FEATURE_FLAG_KEYS` (7), `ALL_PERMISSION_KEYS` (10), 3-state `ContentStatus`, `health.card.logs.title` omitted in `en.ts`, zero overlap across `fa/{public,admin,healthTests}.ts`, and 100% pass rate across Stages 1–42 tests.
