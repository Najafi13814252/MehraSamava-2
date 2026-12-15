"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/admin"
import { FREE_CATEGORY_ID } from "@/lib/categories"

const categorySchema = z.object({
    name: z.string().trim().min(2, "نام دسته‌بندی را وارد کنید.").max(60, "نام دسته‌بندی خیلی طولانی است."),
})

export async function createCategory(input: unknown) {
    await requireAdmin()

    const parsed = categorySchema.safeParse(typeof input === "string" ? { name: input } : input)
    if (!parsed.success) {
        return { ok: false as const, message: parsed.error.issues[0].message }
    }

    const existing = await prisma.category.findUnique({ where: { name: parsed.data.name } })
    if (existing) {
        return { ok: false as const, message: "این دسته‌بندی از قبل وجود دارد." }
    }

    await prisma.category.create({ data: { name: parsed.data.name } })

    revalidatePath("/admin-panel/categories")
    revalidatePath("/library")
    return { ok: true as const }
}

export async function deleteCategory(id: string) {
    await requireAdmin()

    if (id === FREE_CATEGORY_ID) {
        return { ok: false as const, message: "دسته‌بندی رایگان قابل حذف نیست." }
    }

    await prisma.category.delete({ where: { id } })

    revalidatePath("/admin-panel/categories")
    revalidatePath("/library")
    return { ok: true as const }
}
