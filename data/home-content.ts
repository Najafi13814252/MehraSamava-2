import "server-only"

import { prisma } from "@/lib/prisma"

export async function getHowItWorksSteps() {
    return prisma.howItWorksStep.findMany({
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
            id: true,
            title: true,
            description: true,
        },
    })
}

export async function getFaqs() {
    return prisma.faq.findMany({
        orderBy: [{ position: "asc" }, { createdAt: "asc" }],
        select: {
            id: true,
            question: true,
            answer: true,
        },
    })
}
