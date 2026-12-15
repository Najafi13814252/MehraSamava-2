"use server"

import { revalidatePath } from "next/cache"
import { prisma } from "@/lib/prisma"
import { requireAdmin } from "@/lib/auth/admin"
import { adminAuthVersion } from "@/lib/auth/admin-security"

const ROLES = ["USER", "ADMIN"] as const

export async function updateUserRole(userId: string, role: "USER" | "ADMIN") {
    const admin = await requireAdmin()

    if (!ROLES.includes(role)) {
        return { ok: false as const, message: "نقش انتخاب‌شده معتبر نیست." }
    }
    if (userId === admin.id) {
        return { ok: false as const, message: "نمی‌توانید نقش حساب خودتان را تغییر دهید." }
    }

    const target = await prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, mobile: true },
    })
    if (!target) {
        return { ok: false as const, message: "کاربر یافت نشد." }
    }

    await prisma.$transaction([
        prisma.user.update({ where: { id: userId }, data: { role } }),
        prisma.session.updateMany({
            where: { userId },
            data: { adminAuthVersion: role === "ADMIN" ? adminAuthVersion(target.mobile) : null },
        }),
    ])

    revalidatePath("/admin-panel/users")
    return { ok: true as const }
}
