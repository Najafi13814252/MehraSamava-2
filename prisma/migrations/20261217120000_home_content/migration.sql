-- CreateTable
CREATE TABLE "HowItWorksStep" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HowItWorksStep_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Faq" (
    "id" TEXT NOT NULL,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Faq_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "HowItWorksStep_position_idx" ON "HowItWorksStep"("position");

-- CreateIndex
CREATE INDEX "Faq_position_idx" ON "Faq"("position");

-- Seed current homepage content
INSERT INTO "HowItWorksStep" ("id", "title", "description", "position") VALUES
    ('seed-step-1', 'کتابتان را انتخاب کنید', 'معرفی، گوینده، مدت و قیمت کتاب‌ها را ببینید.', 1),
    ('seed-step-2', 'در مسیر گوش بدهید', 'بعد از خرید، فصل‌های کتاب در کتابخانهٔ شما هستند.', 2),
    ('seed-step-3', 'در مسابقه شرکت کنید', 'شرایط دوره را ببینید و روش شرکتتان را انتخاب کنید.', 3);

INSERT INTO "Faq" ("id", "question", "answer", "position") VALUES
    ('seed-faq-1', 'چطور کتاب را دریافت کنم؟', 'کتاب را به سبد اضافه کنید، با شماره موبایل وارد شوید و پرداخت را انجام دهید. پس از تأیید پرداخت، از بخش کتابخانه من به فصل‌ها دسترسی دارید.', 1),
    ('seed-faq-2', 'آیا برای دیدن کتاب‌ها باید وارد شوم؟', 'خیر. معرفی کتاب‌ها بدون ورود قابل مشاهده است؛ برای خرید، پخش نسخهٔ کامل و ثبت شرکت در مسابقه باید وارد شوید.', 2),
    ('seed-faq-3', 'اگر پرداخت نامشخص ماند چه کنم؟', 'تراکنش را در حساب کاربری و تاریخچه پرداخت‌ها بررسی کنید. اگر مبلغ کسر شده، تا روشن‌شدن وضعیت از پرداخت مجدد خودداری کنید.', 3),
    ('seed-faq-4', 'چطور در مسابقه شرکت کنم؟', 'ابتدا کتاب مربوط به دوره را بخرید. در صفحهٔ مسابقه، زمان و شرایط را ببینید؛ سپس ارسال صوت یا پاسخ به سؤال‌ها را انتخاب کنید. پس از ثبت نهایی، تغییر روش ممکن نیست.', 4);
