import Badge from "./badge"

const map = {
    PAID: { tone: "success", label: "موفق" },
    PENDING: { tone: "neutral", label: "در انتظار" },
    FAILED: { tone: "danger", label: "ناموفق" },
    CANCELLED: { tone: "neutral", label: "لغوشده" },
    UNKNOWN: { tone: "warning", label: "نامشخص" },
} as const

export type PaymentStatusValue = keyof typeof map
export const paymentStatuses = (Object.keys(map) as PaymentStatusValue[]).map((value) => ({
    value, label: map[value].label,
}))

export default function PaymentStatusBadge({ status }: { status: PaymentStatusValue }) {
    const { tone, label } = map[status]
    return <Badge tone={tone}>{label}</Badge>
}