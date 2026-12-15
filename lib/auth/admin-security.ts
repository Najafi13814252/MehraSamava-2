import "server-only"
import { createHash } from "node:crypto"

function adminMobiles(): string[] {
    return (process.env.ADMIN_PHONE_NUMBERS ?? process.env.ADMIN_PHONE_NUMBER ?? "")
        .split(",")
        .map(v => v.trim())
        .filter(Boolean)
}

export function isAdminMobile(mobile: string): boolean {
    return adminMobiles().includes(mobile)
}

export function adminAuthVersion(mobile: string): string | null {
    if (!isAdminMobile(mobile)) return null
    return createHash("sha256").update(`admin-allowlist-v1:${mobile}`).digest("hex")
}
