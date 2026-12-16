import { readJson, requestError } from "@/lib/security/request"
import { limitRequest } from "@/lib/security/rate-limit"
import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"

import { prisma } from "@/lib/prisma"
import { getCurrentUser } from "@/lib/auth/session"
import { assertCanParticipate } from "@/lib/contest"

const bodySchema = z.object({
    answers: z.record(
        z.string(),
        z.number().int().min(0).max(3)
    ),
})

export async function POST(
    req: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const { id } = await params

    const user = await getCurrentUser()

    if (!user) {
        return NextResponse.json(
            { message: "ابتدا وارد حساب کاربری شوید." },
            { status: 401 }
        )
    }

    let json: unknown

    try {
        json = await readJson(req)
        await limitRequest(req, "quiz-submit", user.id, 20)
    } catch (error) {
        const response = requestError(error)
        if (response) return response
        return NextResponse.json(
            { message: "اطلاعات ارسالی نامعتبر است." },
            { status: 400 }
        )
    }

    const body = bodySchema.safeParse(json)

    if (!body.success) {
        return NextResponse.json(
            { message: "پاسخ‌ها نامعتبر هستند." },
            { status: 400 }
        )
    }

    try {
        await assertCanParticipate(user.id, id)

        const questions = await prisma.question.findMany({
            where: { contestId: id },
            orderBy: { position: "asc" },
        })

        if (questions.length === 0) {
            return NextResponse.json(
                { message: "سؤالی برای این مسابقه تعریف نشده است." },
                { status: 400 }
            )
        }

        const answers = body.data.answers

        const questionIds = questions.map((q) => q.id)
        const answerIds = Object.keys(answers)

        if (
            answerIds.length !== questionIds.length ||
            questionIds.some((id) => answers[id] === undefined)
        ) {
            return NextResponse.json(
                { message: "به تمام سؤالات پاسخ دهید." },
                { status: 400 }
            )
        }

        const score = questions.filter(
            (q) => answers[q.id] === q.correctIndex
        ).length

        await prisma.$transaction(
            async (tx) => {
                await assertCanParticipate(user.id, id, tx)
                const existing = await tx.contestEntry.findUnique({
                    where: {
                        contestId_userId: {
                            contestId: id,
                            userId: user.id,
                        },
                    },
                })

                if (existing) {
                    if (existing.voiceUrl) {
                        throw new Error(
                            "شما قبلاً با ارسال فایل صوتی در این مسابقه شرکت کرده‌اید."
                        )
                    }

                    if (existing.quizAt) {
                        throw new Error(
                            "شما قبلاً در آزمون این مسابقه شرکت کرده‌اید."
                        )
                    }
                }

                await tx.contestEntry.create({
                    data: {
                        contestId: id,
                        userId: user.id,
                        answers,
                        score,
                        quizAt: new Date(),
                    },
                })
            },
            {
                isolationLevel: "Serializable",
            }
        )

        return NextResponse.json({
            success: true,
            message: "پاسخ‌ها با موفقیت ثبت شدند.",
        })
    } catch (error) {
        const message = error instanceof Error
            ? error.message
            : "خطا در ثبت پاسخ‌ها."

        if (
            message.includes("قبلاً") ||
            message.includes("مسابقه") ||
            message.includes("کتاب")
        ) {
            return NextResponse.json(
                { message },
                { status: 403 }
            )
        }

        console.error("Contest quiz error:", error)

        return NextResponse.json(
            { message: "ثبت پاسخ‌ها انجام نشد." },
            { status: 500 }
        )
    }
}