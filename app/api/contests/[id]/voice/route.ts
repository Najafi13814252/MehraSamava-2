import { assertSameOrigin, readForm, requestError } from "@/lib/security/request"
import { limitRequest } from "@/lib/security/rate-limit"

import { NextRequest, NextResponse } from "next/server"

import { getCurrentUser } from "@/lib/auth/session"
import { assertCanParticipate } from "@/lib/contest"
import { prisma } from "@/lib/prisma"
import {
    deleteUploads,
    saveUpload,
    UploadError,
} from "@/lib/storage"

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const user = await getCurrentUser()

    if (!user) {
        return NextResponse.json(
            { message: "ابتدا وارد حساب کاربری شوید." },
            { status: 401 }
        )
    }

    const { id: contestId } = await params

    try {
        await assertCanParticipate(user.id, contestId)
    } catch (error) {
        return NextResponse.json(
            {
                message:
                    error instanceof Error
                        ? error.message
                        : "امکان شرکت در مسابقه وجود ندارد.",
            },
            { status: 403 }
        )
    }

    let form: FormData
    try {
        assertSameOrigin(request)
        await limitRequest(request, "voice-upload", user.id, 6, 600_000)
        form = await readForm(request, 21 * 1024 * 1024)
    } catch (error) {
        return requestError(error) ?? NextResponse.json({ message: "درخواست نامعتبر است." }, { status: 400 })
    }

    const file = form.get("file")

    if (!(file instanceof File)) {
        return NextResponse.json(
            { message: "فایل صوتی ارسال نشده است." },
            { status: 400 }
        )
    }

    const existing = await prisma.contestEntry.findUnique({
        where: {
            contestId_userId: {
                contestId,
                userId: user.id,
            },
        },
        include: {
            winner: true,
        },
    })

    if (existing?.quizAt) {
        return NextResponse.json(
            {
                message:
                    "شما قبلاً با پاسخ به سؤالات در این مسابقه شرکت کرده‌اید و امکان ارسال صوت ندارید.",
            },
            { status: 409 }
        )
    }

    if (existing?.winner) {
        return NextResponse.json(
            {
                message:
                    "پس از برنده شدن امکان تغییر فایل صوتی وجود ندارد.",
            },
            { status: 409 }
        )
    }

    let uploaded: Awaited<ReturnType<typeof saveUpload>>

    try {
        uploaded = await saveUpload(file, "voice")
    } catch (error) {
        if (error instanceof UploadError) {
            return NextResponse.json(
                { message: error.message },
                { status: 400 }
            )
        }

        console.error("Contest voice upload error:", error)

        return NextResponse.json(
            { message: "خطا در آپلود فایل صوتی." },
            { status: 500 }
        )
    }

    try {
        const previousKey = await prisma.$transaction(
            async (tx) => {
                await assertCanParticipate(user.id, contestId, tx)
                const current = await tx.contestEntry.findUnique({
                    where: {
                        contestId_userId: {
                            contestId,
                            userId: user.id,
                        },
                    },
                    include: {
                        winner: true,
                    },
                })

                if (current?.quizAt) {
                    throw new Error(
                        "شما قبلاً در آزمون این مسابقه شرکت کرده‌اید."
                    )
                }

                if (current?.winner) {
                    throw new Error(
                        "پس از برنده شدن امکان تغییر فایل صوتی وجود ندارد."
                    )
                }

                if (current) {
                    await tx.contestEntry.update({
                        where: { id: current.id },
                        data: {
                            voiceUrl: uploaded.url,
                            voiceKey: uploaded.key,
                            voiceStatus: "PENDING",
                        },
                    })
                } else {
                    await tx.contestEntry.create({
                        data: {
                            contestId,
                            userId: user.id,
                            voiceUrl: uploaded.url,
                            voiceKey: uploaded.key,
                            voiceStatus: "PENDING",
                        },
                    })
                }
                return current?.voiceKey
            },
            {
                isolationLevel: "Serializable",
            }
        )
        if (previousKey) await deleteUploads([previousKey])
    } catch (error) {
        await deleteUploads([uploaded.key])

        if (error instanceof Error && (error.message.includes("قبلاً") || error.message.includes("مسابقه") || error.message.includes("کتاب"))) {
            return NextResponse.json(
                { message: error.message },
                { status: 409 }
            )
        }

        console.error("Contest entry save error:", error)

        return NextResponse.json(
            { message: "ثبت فایل صوتی انجام نشد." },
            { status: 500 }
        )
    }

    return NextResponse.json({
        success: true,
        message: "فایل صوتی با موفقیت ارسال شد.",
    })
}
