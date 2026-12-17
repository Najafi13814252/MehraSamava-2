"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/admin"

const categorySchema = z.object({
    name: z.string().trim().min(2, "نام دسته‌بندی را وارد کنید.").max(60, "نام دسته‌بندی خیلی طولانی است."),
})

function parseName(input: unknown) {
    const parsed = categorySchema.safeParse(typeof input === "string" ? { name: input } : input)
    if (!parsed.success) {
        return { ok: false as const, message: parsed.error.issues[0].message }
    }
    return { ok: true as const, name: parsed.data.name }
}

export async function createCategory(input: unknown) {
    await requireAdmin()

    const parsed = parseName(input)
    if (!parsed.ok) return parsed

    const existing = await prisma.category.findUnique({ where: { name: parsed.name } })
    if (existing) {
        return { ok: false as const, message: "این دسته‌بندی از قبل وجود دارد." }
    }

    await prisma.category.create({ data: { name: parsed.name } })

    revalidatePath("/admin-panel/categories")
    revalidatePath("/library")
    return { ok: true as const }
}

export async function updateCategory(id: string, input: unknown) {
    await requireAdmin()

    if (!id) return { ok: false as const, message: "دسته‌بندی پیدا نشد." }

    const parsed = parseName(input)
    if (!parsed.ok) return parsed

    const existing = await prisma.category.findUnique({ where: { name: parsed.name } })
    if (existing && existing.id !== id) {
        return { ok: false as const, message: "این دسته‌بندی از قبل وجود دارد." }
    }

    await prisma.category.update({ where: { id }, data: { name: parsed.name } })

    revalidatePath("/admin-panel/categories")
    revalidatePath("/library")
    return { ok: true as const }
}

export async function deleteCategory(id: string) {
    await requireAdmin()

    await prisma.category.delete({ where: { id } })

    revalidatePath("/admin-panel/categories")
    revalidatePath("/library")
    return { ok: true as const }
}
