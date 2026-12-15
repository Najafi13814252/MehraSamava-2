"use client"

import { useState, useTransition } from "react"
import { updateUserRole } from "@/app/actions/user"

export default function RoleSelect({
    userId,
    role,
    disabled = false,
}: {
    userId: string
    role: "USER" | "ADMIN"
    disabled?: boolean
}) {
    const [value, setValue] = useState<"USER" | "ADMIN">(role)
    const [pending, start] = useTransition()

    return (
        <select
            aria-label="نقش کاربر"
            className="bg-gray-light border border-gray-middle rounded-lg py-1.5 px-2 outline-none focus:border-gray-400 text-sm disabled:opacity-60"
            value={value}
            disabled={pending || disabled}
            onChange={(e) => {
                const next = e.target.value as "USER" | "ADMIN"
                const prev = value
                setValue(next)
                start(async () => {
                    const r = await updateUserRole(userId, next)
                    if (!r.ok) {
                        setValue(prev)
                        alert(r.message)
                    }
                })
            }}
        >
            <option value="USER">کاربر</option>
            <option value="ADMIN">مدیر</option>
        </select>
    )
}
