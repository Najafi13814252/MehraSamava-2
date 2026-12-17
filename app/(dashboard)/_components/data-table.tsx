import { ReactNode } from "react"
import EmptyState from "@/components/feedback/empty-state"

export type Column<T> = { header: ReactNode; cell: (row: T) => ReactNode }

export default function DataTable<T>({
    columns, rows, empty = "موردی یافت نشد.",
}: { columns: Column<T>[]; rows: T[]; empty?: string }) {
    return (
        <div className="bg-white border border-gray-middle rounded-lg overflow-x-auto">
            <table className="w-full text-sm">
                <thead className="bg-gray-light text-foreground-2">
                    <tr>
                        {columns.map((c, i) => (
                            <th key={i} className="text-right font-medium px-4 py-3">{c.header}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-low">
                    {rows.length === 0 ? (
                        <tr><td colSpan={columns.length} className="p-4"><EmptyState title={empty} description="هنوز رکوردی برای نمایش در این فهرست وجود ندارد. اگر جست‌وجو کرده‌اید، عبارت یا فیلتر را تغییر دهید." /></td></tr>
                    ) : rows.map((row, i) => (
                        <tr key={i} className="hover:bg-gray-light/60">
                            {columns.map((c, i) => (
                                <td key={i} className="px-4 py-3">{c.cell(row)}</td>
                            ))}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    )
}
