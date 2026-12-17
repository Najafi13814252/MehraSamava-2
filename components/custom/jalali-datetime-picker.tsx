// components/custom/jalali-datetime-picker.tsx
"use client"

import { memo, useSyncExternalStore } from "react"
import DatePicker, { DateObject } from "react-multi-date-picker"
import TimePicker from "react-multi-date-picker/plugins/time_picker"
import persian from "react-date-object/calendars/persian"
import persian_fa from "react-date-object/locales/persian_fa"

type Props = {
    /** مقدار به‌صورت رشته‌ی ISO (مثلاً 2026-12-20T09:00:00.000Z) یا رشته‌ی خالی */
    value: string
    onChange: (iso: string) => void
    placeholder?: string
}

const subscribe = () => () => {}
const clientSnapshot = () => true
const serverSnapshot = () => false

export default memo(function JalaliDateTimePicker({ value, onChange, placeholder = "انتخاب تاریخ و ساعت" }: Props) {
    // جلوگیری از ناهماهنگی hydration به‌خاطر اختلاف منطقه‌ی زمانی سرور و مرورگر
    const mounted = useSyncExternalStore(subscribe, clientSnapshot, serverSnapshot)

    const inputClass =
        "bg-gray-light border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400 text-sm w-full"

    if (!mounted) {
        return <input readOnly className={inputClass} placeholder={placeholder} />
    }

    const current = value
        ? new DateObject({ date: new Date(value), calendar: persian, locale: persian_fa })
        : null

    return (
        <DatePicker
            value={current}
            onChange={(d) => {
                const date = Array.isArray(d) ? d[0] : d
                onChange(date ? (date as DateObject).toDate().toISOString() : "")
            }}
            calendar={persian}
            locale={persian_fa}
            format="YYYY/MM/DD - HH:mm"
            plugins={[<TimePicker key="time" position="bottom" hideSeconds />]}
            calendarPosition="bottom-right"
            containerClassName="w-full"
            inputClass={inputClass}
            placeholder={placeholder}
            editable={false}
        />
    )
})
