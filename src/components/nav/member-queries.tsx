"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { TabUser } from "./tab-queries"

export function MemberQueries({ children, userId }: { children: React.ReactNode; userId: string }) {
  const router = useRouter()
  const [client] = useState(() => new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, gcTime: 60_000, retry: false } },
  }))

  useEffect(() => {
    const subscription = import("@/lib/supabase/client").then(({ createClient }) =>
      createClient().auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_OUT" || (session && session.user.id !== userId)) {
          client.clear()
          router.refresh()
        }
      }).data.subscription
    )
    return () => { void subscription.then((listener) => listener.unsubscribe()) }
  }, [client, router, userId])

  return (
    <QueryClientProvider client={client}>
      <TabUser value={userId}>{children}</TabUser>
    </QueryClientProvider>
  )
}
