import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { checkMobileSchema } from "@/schemas/auth"
import { readJson, requestError } from "@/lib/security/request"
import { limitRequest } from "@/lib/security/rate-limit"

// Used by the login form to skip the name step for existing accounts.
export async function POST(request: Request) {
    try {
        const body = await readJson(request)
        const validation = checkMobileSchema.safeParse(body)
        if (!validation.success) {
            return NextResponse.json(
                { success: false, message: "اطلاعات وارد شده معتبر نیست", errors: validation.error.flatten() },
                { status: 400 }
            )
        }

        const { mobile } = validation.data
        await limitRequest(request, "check-mobile", mobile, 20, 60_000)

        const user = await prisma.user.findUnique({
            where: { mobile },
            select: { id: true },
        })

        return NextResponse.json(
            { exists: Boolean(user) },
            { headers: { "Cache-Control": "no-store" } }
        )
    } catch (error) {
        return requestError(error) ?? NextResponse.json({ success: false, message: "درخواست نامعتبر است." }, { status: 400 })
    }
}
