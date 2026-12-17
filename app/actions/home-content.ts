"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/admin"

const stepSchema = z.object({
    title: z.string().trim().min(2, "عنوان قدم را وارد کنید.").max(120, "عنوان قدم خیلی طولانی است."),
    description: z.string().trim().min(2, "توضیح قدم را وارد کنید.").max(600, "توضیح قدم خیلی طولانی است."),
})

const faqSchema = z.object({
    question: z.string().trim().min(2, "متن سؤال را وارد کنید.").max(300, "متن سؤال خیلی طولانی است."),
    answer: z.string().trim().min(2, "پاسخ سؤال را وارد کنید.").max(2000, "پاسخ سؤال خیلی طولانی است."),
})

function revalidateHome() {
    revalidatePath("/admin-panel/how-it-works")
    revalidatePath("/admin-panel/faqs")
    revalidatePath("/")
}

export async function createStep(input: unknown) {
    await requireAdmin()

    const parsed = stepSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false as const, message: parsed.error.issues[0].message }
    }

    const last = await prisma.howItWorksStep.findFirst({
        orderBy: { position: "desc" },
        select: { position: true },
    })
    const position = (last?.position ?? 0) + 1

    await prisma.howItWorksStep.create({ data: { ...parsed.data, position } })

    revalidateHome()
    return { ok: true as const }
}

export async function updateStep(id: string, input: unknown) {
    await requireAdmin()

    const parsed = stepSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false as const, message: parsed.error.issues[0].message }
    }

    try {
        await prisma.howItWorksStep.update({ where: { id }, data: parsed.data })
    } catch {
        return { ok: false as const, message: "این قدم دیگر وجود ندارد." }
    }

    revalidateHome()
    return { ok: true as const }
}

export async function deleteStep(id: string) {
    await requireAdmin()

    try {
        await prisma.howItWorksStep.delete({ where: { id } })
    } catch {
        return { ok: false as const, message: "این قدم دیگر وجود ندارد." }
    }

    revalidateHome()
    return { ok: true as const }
}

export async function createFaq(input: unknown) {
    await requireAdmin()

    const parsed = faqSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false as const, message: parsed.error.issues[0].message }
    }

    const last = await prisma.faq.findFirst({
        orderBy: { position: "desc" },
        select: { position: true },
    })
    const position = (last?.position ?? 0) + 1

    await prisma.faq.create({ data: { ...parsed.data, position } })

    revalidateHome()
    return { ok: true as const }
}

export async function updateFaq(id: string, input: unknown) {
    await requireAdmin()

    const parsed = faqSchema.safeParse(input)
    if (!parsed.success) {
        return { ok: false as const, message: parsed.error.issues[0].message }
    }

    try {
        await prisma.faq.update({ where: { id }, data: parsed.data })
    } catch {
        return { ok: false as const, message: "این سؤال دیگر وجود ندارد." }
    }

    revalidateHome()
    return { ok: true as const }
}

export async function deleteFaq(id: string) {
    await requireAdmin()

    try {
        await prisma.faq.delete({ where: { id } })
    } catch {
        return { ok: false as const, message: "این سؤال دیگر وجود ندارد." }
    }

    revalidateHome()
    return { ok: true as const }
}
