import { queryOptions, type QueryClient } from "@tanstack/react-query"
import { endOfMonth, format, startOfMonth } from "date-fns"
import { createClient } from "@/lib/supabase/client"
import type { AvailabilityException, AvailabilityRoutine } from "@/types/availability"
import type { ServiceDay } from "@/types/schedule"
import { getTargetMonthDate } from "@/utils/getTargetMonthDate"

export const serviceDaysQuery = queryOptions({
  queryKey: ["service-days"],
  queryFn: async ({ signal }): Promise<ServiceDay[]> => {
    const { data } = await createClient()
      .from("service_days")
      .select("id, name, day_of_week")
      .order("day_of_week")
      .abortSignal(signal)
      .throwOnError()
    return data
  },
})

export function availabilityRoutineQuery(userId: string) {
  return queryOptions({
    queryKey: ["availability", userId, "routine"],
    enabled: !!userId,
    queryFn: async ({ signal }): Promise<AvailabilityRoutine[]> => {
      const { data } = await createClient()
        .from("availability_routine")
        .select("user_id, service_day_id, is_available")
        .eq("user_id", userId)
        .abortSignal(signal)
        .throwOnError()
      return data
    },
  })
}

export function availabilityExceptionsQuery(userId: string, month: Date) {
  return queryOptions({
    queryKey: ["availability", userId, "exceptions", format(month, "yyyy-MM")],
    enabled: !!userId,
    queryFn: async ({ signal }): Promise<AvailabilityException[]> => {
      const { data } = await createClient()
        .from("availability_exceptions")
        .select("user_id, service_day_id, specific_date, is_available")
        .eq("user_id", userId)
        .gte("specific_date", format(startOfMonth(month), "yyyy-MM-dd"))
        .lte("specific_date", format(endOfMonth(month), "yyyy-MM-dd"))
        .abortSignal(signal)
        .throwOnError()
      return data
    },
  })
}

export async function prefetchAvailability(client: QueryClient, userId: string) {
  if (!userId) return
  await Promise.all([
    client.prefetchQuery(serviceDaysQuery),
    client.prefetchQuery(availabilityRoutineQuery(userId)),
    client.prefetchQuery(availabilityExceptionsQuery(userId, getTargetMonthDate())),
  ])
}
