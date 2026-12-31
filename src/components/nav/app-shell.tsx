"use client"

import { MemberLink as Link } from "./member-link"
import { useContext, useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { preloadWhenIdle } from "@/lib/preload"
import { TabUser, departmentsQuery, scalesQuery } from "./tab-queries"
import { navItems } from "./nav-items"
import { cn } from "@/lib/utils"

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const userId = useContext(TabUser)
  const client = useQueryClient()

  useEffect(() => {
    if (pathname !== "/") return
    return preloadWhenIdle(
      async () => {
        router.prefetch("/my-scales")
        await client.prefetchQuery(scalesQuery(userId))
      },
      async () => {
        router.prefetch("/departments")
        await client.prefetchQuery(departmentsQuery(userId))
      },
      async () => {
        router.prefetch("/availability")
        const { prefetchAvailability } = await import("@/features/availability/queries")
        await prefetchAvailability(client, userId)
      },
      async () => router.prefetch("/settings")
    )
  }, [client, pathname, router, userId])

  return (
    <div className="min-h-full md:flex">
      <aside className="hidden md:flex md:w-64 md:flex-col md:border-r md:border-border md:p-4">
        <div className="mb-6 px-2 text-lg font-bold">Escala Verbo</div>
        <nav className="flex flex-col gap-1">
          {navItems.map((item) => {
            const isActive = pathname === item.href
            const Icon = item.icon
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="size-5" />
                {item.label}
              </Link>
            )
          })}
        </nav>
      </aside>

      <main className="flex-1 pb-20 md:pb-0">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-background md:hidden">
        {navItems.map((item) => {
          const isActive = pathname === item.href
          const Icon = item.icon
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-1 flex-col items-center gap-1 py-2.5 text-xs font-medium",
                isActive ? "text-primary" : "text-muted-foreground"
              )}
            >
              <Icon className="size-5" />
              {item.label}
            </Link>
          )
        })}
      </nav>
    </div>
  )
}
