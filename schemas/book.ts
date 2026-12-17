import { z } from "zod"

export const chapterSchema = z.object({
    id: z.string().optional(),
    title: z.string().trim().min(1, "عنوان فصل را وارد کنید").max(150),
    audioKey: z.string().regex(/^audio\/[\w-]+\.(mp3|m4a|wav)$/, "فایل صوتی فصل آپلود نشده است"),
    audioName: z.string().max(255),
    duration: z.number().int().min(0),
})

export const bookSchema = z.object({
    title: z.string().trim().min(2, "عنوان را وارد کنید").max(150),
    description: z.string().trim().min(10, "توضیحات را کامل‌تر بنویسید"),
    author: z.string().trim().min(2, "نام نویسنده را وارد کنید"),
    narrator: z.string().trim().min(2, "نام گوینده را وارد کنید"),
    publisher: z.string().trim().min(2, "نام ناشر را وارد کنید"),
    audioPublishing: z.string().trim().min(2, "نام ناشر صوتی را وارد کنید"),
    price: z.number().int().min(0).max(214748364),            // تومان
    discount: z.number().int().min(0).max(100),
    period: z.number().int().min(1),
    priority: z.number().int().min(0).max(9999).optional(),
    isPublished: z.boolean(),
    imageUrl: z.string().regex(/^\/api\/files\/images\/[\w-]+\.(jpg|png|webp)$/, "جلد کتاب آپلود نشده است"),
    imageKey: z.string().regex(/^images\/[\w-]+\.(jpg|png|webp)$/),
    chapters: z.array(chapterSchema).min(1, "حداقل یک فصل لازم است").max(60),
    categoryIds: z.array(z.string().trim().min(1)).max(20).optional(),
})

export type BookInput = z.infer<typeof bookSchema>
export type ChapterInput = z.infer<typeof chapterSchema>