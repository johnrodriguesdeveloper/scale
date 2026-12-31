import { queryOptions, type QueryClient } from "@tanstack/react-query"
import { endOfMonth, format } from "date-fns"
import { serviceDaysQuery } from "@/features/availability/queries"
import { createClient } from "@/lib/supabase/client"

// Keep PostgREST's in(...) URLs short even for large teams.
async function forMembers<T>(ids: string[], load: (batch: string[]) => PromiseLike<{ data: T[] }>) {
  const rows: T[] = []
  for (let i = 0; i < ids.length; i += 80) {
    const { data } = await load(ids.slice(i, i + 80))
    rows.push(...data)
  }
  return rows
}

export function rosterQueries(id: string, date: Date, userIds: string[]) {
  const month = format(date, "yyyy-MM")
  const start = `${month}-01`
  const end = format(endOfMonth(date), "yyyy-MM-dd")
  const ids = [...new Set(userIds)].sort()
  const routine = queryOptions({
    queryKey: ["roster-availability", id, "routine", ids],
    queryFn: () => forMembers(ids, (batch) => createClient().from("availability_routine")
      .select("user_id, service_day_id, is_available").in("user_id", batch).throwOnError()),
  })
  const exceptions = queryOptions({
    queryKey: ["roster-availability", id, month, ids],
    queryFn: () => forMembers(ids, (batch) => createClient().from("availability_exceptions")
      .select("user_id, service_day_id, specific_date, is_available").in("user_id", batch)
      .gte("specific_date", start).lte("specific_date", end).throwOnError()),
  })
  const assignments = queryOptions({
    queryKey: ["assignments", month, id, ids],
    queryFn: async () => {
      const db = createClient()
      const [{ data: entries }, conflicts] = await Promise.all([
        db.from("rosters").select("id, function_id, member_id, service_day_id, schedule_date")
          .eq("department_id", id).gte("schedule_date", start).lte("schedule_date", end).throwOnError(),
        // A member may be scheduled in another department at the same service.
        forMembers(ids, (batch) => db.from("rosters")
          .select("schedule_date, service_day_id, department_members!inner(user_id)")
          .in("department_members.user_id", batch)
          .gte("schedule_date", start).lte("schedule_date", end).throwOnError()),
      ])
      return { entries, conflicts }
    },
  })
  return { routine, exceptions, assignments }
}

export async function prefetchRoster(client: QueryClient, id: string, date: Date, userIds: string[]) {
  const queries = rosterQueries(id, date, userIds)
  await Promise.all([
    client.prefetchQuery(serviceDaysQuery),
    client.prefetchQuery(queries.routine),
    client.prefetchQuery(queries.exceptions),
    client.prefetchQuery(queries.assignments),
  ])
}
