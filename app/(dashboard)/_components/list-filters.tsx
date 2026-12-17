import Form from "next/form"
import { Button } from "@/components/ui/button"

export default function ListFilters({
    action, q, placeholder, status, statuses, hidden,
}: {
    action: string
    q: string
    placeholder: string
    status?: string
    statuses?: { value: string; label: string }[]
    hidden?: Record<string, string | undefined>
}) {
    const field =
        "bg-white border border-gray-middle rounded-lg py-2 px-3 outline-none focus:border-gray-400 text-sm"

    return (
        <Form action={action} className="flex flex-wrap gap-2 mb-4">
            <input name="q" defaultValue={q} placeholder={placeholder} className={field + " w-full sm:w-72"} />
            {statuses && (
                <select name="status" defaultValue={status ?? ""} className={field}>
                    <option value="" className="font-arad">همه‌ی وضعیت‌ها</option>
                    {statuses.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                </select>
            )}
            {hidden && Object.entries(hidden).map(([name, value]) =>
                value ? <input key={name} type="hidden" name={name} value={value} /> : null
            )}
            <Button type="submit">جست‌وجو</Button>
        </Form>
    )
}