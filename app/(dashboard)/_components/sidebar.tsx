"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { HugeiconsIcon } from "@hugeicons/react"
import {
  Home01Icon, Image01Icon, UserMultipleIcon,
  Book02Icon, Gift,
  CreditCardIcon, Folder01Icon,
  Route01Icon, QuestionIcon,
  Logout,
} from "@hugeicons/core-free-icons"
import { cn } from "@/lib/cn"

const items = [
  { href: "/admin-panel", label: "نمای کلی", icon: Home01Icon },
  { href: "/admin-panel/banners", label: "بنرها", icon: Image01Icon },
  { href: "/admin-panel/how-it-works", label: "نقشه راه", icon: Route01Icon },
  { href: "/admin-panel/faqs", label: "سوالات متداول", icon: QuestionIcon },
  { href: "/admin-panel/users", label: "کاربران", icon: UserMultipleIcon },
  { href: "/admin-panel/payments", label: "پرداخت‌ها", icon: CreditCardIcon },
  { href: "/admin-panel/books", label: "کتاب‌ها", icon: Book02Icon },
  { href: "/admin-panel/categories", label: "دسته‌بندی‌ها", icon: Folder01Icon },
  { href: "/admin-panel/contests", label: "مسابقه و قرعه‌کشی", icon: Gift },
  { href: "/library", label: "خروج از پنل", icon: Logout },
]

export default function Sidebar({ adminName }: { adminName: string }) {
  const pathname = usePathname()
  const [mobileMenu, setMobileMenu] = useState({ pathname, open: false })
  const mobileOpen = mobileMenu.pathname === pathname && mobileMenu.open
  const setMobileOpen = (open: boolean) => setMobileMenu({ pathname, open })

  useEffect(() => {
    if (!mobileOpen) return

    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileMenu({ pathname, open: false })
    }

    document.addEventListener("keydown", closeOnEscape)
    return () => document.removeEventListener("keydown", closeOnEscape)
  }, [mobileOpen, pathname])

  const renderNavigation = () => (
    <nav className="flex-1 overflow-y-auto p-3 space-y-1">
      {items.map(({ href, label, icon }) => {
        const active =
          href === "/admin-panel" ? pathname === href : pathname.startsWith(href)

        return (
          <Link
            key={href}
            href={href}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "flex items-center gap-x-2 rounded-lg px-3 py-2.5 text-sm duration-150",
              active
                ? "bg-primary/10 text-primary font-semibold border-r-4 border-primary"
                : "text-foreground-1 hover:bg-gray-light"
            )}
          >
            <HugeiconsIcon icon={icon} className="size-5 shrink-0" />
            {label}
          </Link>
        )
      })}
    </nav>
  )

  const renderBrand = () => (
    <Link
      href="/admin-panel"
      onClick={() => setMobileOpen(false)}
      className="flex items-center gap-x-2 p-4 border-b border-gray-middle"
    >
      <Image src="/mehra-logo.svg" width={40} height={40} alt="logo" />
      <span className="font-bold text-sm">پنل مدیریت باشگاه</span>
    </Link>
  )

  return (
    <>
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex fixed top-0 right-0 z-30 h-screen w-64 flex-col bg-white border-l border-gray-middle">
        {renderBrand()}
        {renderNavigation()}
        <div className="p-3 border-t border-gray-middle text-xs text-foreground-2">
          {adminName}
        </div>
      </aside>

      {/* Mobile header */}
      <header className="lg:hidden fixed inset-x-0 top-0 z-40 flex h-16 items-center justify-between border-b border-gray-middle bg-white px-4">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="باز کردن منوی مدیریت"
          aria-expanded={mobileOpen}
          aria-controls="admin-mobile-sidebar"
          className="inline-flex size-10 items-center justify-center rounded-lg text-2xl text-foreground-1 hover:bg-gray-light"
        >
          <span aria-hidden="true">☰</span>
        </button>
        <Link href="/admin-panel" className="flex items-center gap-2">
          <span className="text-sm font-bold">پنل مدیریت باشگاه</span>
          <Image src="/mehra-logo.svg" width={34} height={34} alt="لوگو" />
        </Link>
      </header>

      {/* Mobile backdrop */}
      {mobileOpen && (
        <button
          type="button"
          aria-label="بستن منو"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden fixed inset-0 z-50 cursor-default bg-black/40"
        />
      )}

      {/* Mobile drawer */}
      <aside
        id="admin-mobile-sidebar"
        aria-label="منوی مدیریت"
        aria-hidden={!mobileOpen}
        className={cn(
          "lg:hidden fixed inset-y-0 right-0 z-60 flex w-[min(18rem,85vw)] flex-col border-l border-gray-middle bg-white shadow-xl transition-transform duration-300",
          mobileOpen ? "translate-x-0" : "translate-x-full pointer-events-none"
        )}
      >
        <div className="flex items-center justify-between border-b border-gray-middle">
          {renderBrand()}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="بستن منو"
            className="ml-3 inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-2xl text-foreground-2 hover:bg-gray-light"
          >
            <span aria-hidden="true">×</span>
          </button>
        </div>
        {renderNavigation()}
        <div className="border-t border-gray-middle p-4 text-xs text-foreground-2">
          {adminName}
        </div>
      </aside>
    </>
  )
}
