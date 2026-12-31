"use client"

import { useContext, useMemo, useRef, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDate,
  getDay,
  isSameDay,
  parse,
  startOfMonth,
  subMonths,
} from "date-fns"
import { createClient } from "@/lib/supabase/client"
import { TabUser } from "@/components/nav/tab-queries"
import { getTargetMonthDate } from "@/utils/getTargetMonthDate"
import type { AvailabilityException, AvailabilityRoutine, ExpandedCalendarItem } from "@/types/availability"
import type { ServiceDay } from "@/types/schedule"
import { availabilityExceptionsQuery, availabilityRoutineQuery, serviceDaysQuery } from "./queries"

const emptyServiceDays: ServiceDay[] = []
const emptyRoutine: AvailabilityRoutine[] = []
const emptyExceptions: AvailabilityException[] = []

export const fullDayNames = [
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
]

export function useAvailability() {
  const supabase = createClient()
  const client = useQueryClient()
  const userId = useContext(TabUser)
  const minDate = getTargetMonthDate()

  const [currentMonth, setCurrentMonth] = useState(minDate)
  const [saving, setSaving] = useState<{ [key: string]: boolean }>({})
  // Serialize writes: routine changes can delete exceptions for several months.
  const writeInFlight = useRef(false)
  const isSaving = Object.values(saving).some(Boolean)
  const routineOptions = availabilityRoutineQuery(userId)
  const exceptionsOptions = availabilityExceptionsQuery(userId, currentMonth)
  const services = useQuery(serviceDaysQuery)
  const routine = useQuery({ ...routineOptions, enabled: !!userId && !isSaving })
  const exceptions = useQuery({ ...exceptionsOptions, enabled: !!userId && !isSaving })
  const serviceDays = services.data ?? emptyServiceDays
  const availability = routine.data ?? emptyRoutine
  const monthExceptions = exceptions.data ?? emptyExceptions
  const loading = services.isPending || routine.isPending || exceptions.isPending
  const error = services.isError || routine.isError || exceptions.isError

  const refetch = () => Promise.all([services.refetch(), routine.refetch(), exceptions.refetch()])

  const expandedCalendar = useMemo(() => {
    if (!serviceDays.length) return []
    const start = startOfMonth(currentMonth)
    const end = endOfMonth(currentMonth)
    const daysInterval = eachDayOfInterval({ start, end })
    const calendarItems: ExpandedCalendarItem[] = []

    daysInterval.forEach((date) => {
      const dayOfWeek = getDay(date)
      const daysServices = serviceDays.filter((s) => s.day_of_week === dayOfWeek)

      daysServices.forEach((service) => {
        const routine = availability.find((r) => r.service_day_id === service.id)
        const isRoutineAvailable = routine ? routine.is_available !== false : true

        const dateStr = format(date, "yyyy-MM-dd")
        const exception = monthExceptions.find(
          (e) =>
            e.specific_date === dateStr && (e.service_day_id === service.id || e.service_day_id === null),
        )

        const finalStatus = exception ? exception.is_available !== false : isRoutineAvailable

        calendarItems.push({
          date,
          dateStr,
          service,
          isAvailable: finalStatus,
          isException: !!exception,
          key: `${dateStr}-${service.id}`,
        })
      })
    })

    return calendarItems
  }, [availability, monthExceptions, currentMonth, serviceDays])

  const handleToggleRoutine = async (serviceDayId: string, value: boolean) => {
    if (!userId || writeInFlight.current || loading || error) return
    const targetService = serviceDays.find((sd) => sd.id === serviceDayId)
    if (!targetService) return
    writeInFlight.current = true
    setSaving({ [serviceDayId]: true })
    const targetDayOfWeek = targetService.day_of_week
    const todayStr = format(new Date(), "yyyy-MM-dd")
    let previousRoutine: AvailabilityRoutine[] | undefined
    let previousExceptions: [readonly unknown[], AvailabilityException[] | undefined][] = []

    try {
      await client.cancelQueries({ queryKey: ["availability", userId] })
      previousRoutine = client.getQueryData(routineOptions.queryKey)
      previousExceptions = client.getQueriesData<AvailabilityException[]>({
        queryKey: ["availability", userId, "exceptions"],
      })
      client.setQueryData(routineOptions.queryKey, (prev = []) => [
        ...prev.filter((entry) => entry.service_day_id !== serviceDayId),
        { user_id: userId, service_day_id: serviceDayId, is_available: value },
      ])
      client.setQueriesData<AvailabilityException[]>(
        { queryKey: ["availability", userId, "exceptions"] },
        (prev) => prev?.filter((entry) =>
          entry.specific_date < todayStr ||
          getDay(parse(entry.specific_date, "yyyy-MM-dd", new Date())) !== targetDayOfWeek
        ),
      )

      await supabase
        .from("availability_routine")
        .upsert(
          { user_id: userId, service_day_id: serviceDayId, is_available: value },
          { onConflict: "user_id,service_day_id" }
        )
        .throwOnError()

      const { data: futureExceptions } = await supabase
        .from("availability_exceptions")
        .select("specific_date")
        .eq("user_id", userId)
        .gte("specific_date", todayStr)
        .throwOnError()

      if (futureExceptions && futureExceptions.length > 0) {
        const datesToDelete = futureExceptions
          .filter((e) => {
            const exceptionDate = parse(e.specific_date, "yyyy-MM-dd", new Date())
            return getDay(exceptionDate) === targetDayOfWeek
          })
          .map((e) => e.specific_date)

        if (datesToDelete.length > 0) {
          await supabase
            .from("availability_exceptions")
            .delete()
            .eq("user_id", userId)
            .in("specific_date", datesToDelete)
            .throwOnError()
        }
      }
    } catch {
      if (previousRoutine) client.setQueryData(routineOptions.queryKey, previousRoutine)
      for (const [key, data] of previousExceptions) client.setQueryData(key, data)
      window.alert("Não foi possível sincronizar a rotina.")
    } finally {
      // The routine write may have succeeded even when exception cleanup failed.
      await Promise.all([
        client.invalidateQueries({ queryKey: ["availability", userId] }),
        client.invalidateQueries({ queryKey: ["roster-availability"] }),
      ])
      writeInFlight.current = false
      setSaving({})
    }
  }

  const handleToggleException = async (item: ExpandedCalendarItem, newValue: boolean) => {
    if (!userId || writeInFlight.current || loading || error) return
    writeInFlight.current = true
    const itemKey = item.key
    setSaving({ [itemKey]: true })
    // Capture the item's month, never the month visible when the write finishes.
    const options = availabilityExceptionsQuery(userId, item.date)
    let previous: AvailabilityException[] | undefined

    try {
      await client.cancelQueries({ queryKey: options.queryKey })
      previous = client.getQueryData(options.queryKey)
      const optimisticException: AvailabilityException = {
        user_id: userId,
        specific_date: item.dateStr,
        service_day_id: item.service.id,
        is_available: newValue,
      }

      client.setQueryData(options.queryKey, (prev = []) => {
        const filtered = prev.filter(
          (e) => !(e.specific_date === item.dateStr && e.service_day_id === item.service.id)
        )
        return [...filtered, optimisticException]
      })

      await supabase
        .from("availability_exceptions")
        .upsert(optimisticException, {
          onConflict: "user_id,specific_date,service_day_id",
        })
        .throwOnError()
    } catch {
      if (previous) client.setQueryData(options.queryKey, previous)
      window.alert("Não foi possível salvar.")
    } finally {
      await Promise.all([
        client.invalidateQueries({ queryKey: options.queryKey }),
        client.invalidateQueries({ queryKey: ["roster-availability"] }),
      ])
      writeInFlight.current = false
      setSaving({})
    }
  }

  const handlePrevMonth = () => setCurrentMonth((month) => subMonths(month, 1))
  const handleNextMonth = () => setCurrentMonth((month) => addMonths(month, 1))

  return {
    currentMonth,
    serviceDays,
    availability,
    expandedCalendar,
    loading,
    error,
    refetch,
    saving,
    isSaving,
    isAtMinDate: isSameDay(startOfMonth(currentMonth), minDate),
    dayOfMonth: getDate(new Date()),
    handlePrevMonth,
    handleNextMonth,
    handleToggleException,
    handleToggleRoutine,
  }
}
