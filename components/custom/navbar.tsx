import Image from "next/image"
import Link from "next/link"
import { Suspense } from "react"
import { getCurrentUser } from "@/lib/auth/session"
import { buttonVariants } from "@/components/ui/button"
import { HugeiconsIcon } from "@hugeicons/react"
import { ShoppingBag03Icon, User } from "@hugeicons/core-free-icons"

export default function Navbar() {
    return <header className="site-header"><div className="page-shell flex flex-wrap items-center justify-between gap-x-5 gap-y-2 py-3">
        <Link href="/" aria-label="خط صوتی؛ صفحه اصلی" className="flex shrink-0 items-center gap-2"><Image src="/mehra-logo.svg" width={42} height={42} alt="مهرا" loading="eager" /><span className="font-bold text-primary">خط صوتی</span></Link>
        <nav aria-label="منوی اصلی" className="order-3 flex w-full items-center justify-center gap-6 border-t border-gray-light pt-2 text-sm sm:order-0 sm:w-auto sm:border-0 sm:pt-0"><Link href="/">خانه</Link><Link href="/library">کتاب‌ها</Link><Link href="/contest">مسابقه</Link></nav>
        <Suspense fallback={<Link href="/login" className={buttonVariants({ variant: "outline" })}>ورود | ثبت‌نام</Link>}><AccountLinks /></Suspense>
    </div></header>
}

async function AccountLinks() {
    const user = await getCurrentUser()
    if (!user) return <Link href="/login" className={buttonVariants({ variant: "outline" })}>ورود | ثبت‌نام</Link>
    return (
        <nav aria-label="حساب کاربری" className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
            <Link href="/cart">
                <HugeiconsIcon icon={ShoppingBag03Icon} className="size-6 text-foreground-1" />
            </Link>
            <Link href="/profile" aria-label="حساب کاربری" className="hidden sm:block">
                <HugeiconsIcon icon={User} className="size-6 text-foreground-1" />
            </Link>
            {user.role === "ADMIN" &&
                <Link className="text-primary" href="/admin-panel">مدیریت</Link>}
        </nav>
    )
}
