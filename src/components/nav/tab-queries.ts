import { createContext } from "react"
import { queryOptions } from "@tanstack/react-query"
import { format } from "date-fns"

export const TabUser = createContext("")

export function accessQuery(userId: string) {
  return queryOptions({
    queryKey: ["access", userId],
    queryFn: async () => {
      const { createClient } = await import("@/lib/supabase/client")
      const { data } = await createClient().from("profiles").select("organization_id, org_role")
        .eq("user_id", userId).single().throwOnError()
      return data
    },
  })
}

export function scalesQuery(userId: string) {
  const today = format(new Date(), "yyyy-MM-dd")
  return queryOptions({
    queryKey: ["my-scales", userId, today],
    queryFn: async () => {
      const { createClient } = await import("@/lib/supabase/client")
      const { data } = await createClient()
        .from("rosters")
        .select(
          "id, schedule_date, department_id, service_day_id, department_functions(name), departments(name), service_days(name), department_members!inner(user_id)"
        )
        .eq("department_members.user_id", userId)
        .gte("schedule_date", today)
        .order("schedule_date")
        .throwOnError()
      return data
    },
  })
}

export function departmentsQuery(userId: string) {
  return queryOptions({
    queryKey: ["departments", userId],
    queryFn: async ({ client }) => {
      const { createClient } = await import("@/lib/supabase/client")
      const supabase = createClient()
      const [profile, { data: leaders }] = await Promise.all([
        client.fetchQuery(accessQuery(userId)),
        supabase.from("department_leaders").select("department_id").eq("user_id", userId).throwOnError(),
      ])
      const isMaster = profile.org_role === "master"
      const isAdmin = isMaster || profile.org_role === "admin"
      const { data: departments } = isAdmin
        ? await supabase
            .from("departments")
            .select("id, name, description")
            .eq("organization_id", profile.organization_id!)
            .is("parent_id", null)
            .order("priority_order", { ascending: false })
            .throwOnError()
        : await supabase
            .from("departments")
            .select("id, name, description, department_members!inner(user_id)")
            .eq("department_members.user_id", userId)
            .order("name")
            .throwOnError()
      const isLeader: Record<string, boolean> = {}
      for (const leader of leaders) isLeader[leader.department_id] = true
      return { departments, isLeader, isAdmin, isMaster }
    },
  })
}
