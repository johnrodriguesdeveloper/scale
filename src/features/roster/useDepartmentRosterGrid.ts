"use client"

import { useContext, useEffect, useMemo, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { addMonths, eachDayOfInterval, endOfMonth, format, getDay, startOfMonth, subMonths } from "date-fns"
import { TabUser } from "@/components/nav/tab-queries"
import { serviceDaysQuery } from "@/features/availability/queries"
import { departmentQuery, functionsQuery, invalidateAssignments, membersQuery, queryStatus } from "@/features/departments/queries"
import { preloadWhenIdle } from "@/lib/preload"
import { createClient } from "@/lib/supabase/client"
import type { RosterGridEntry } from "@/types/department-roster"
import { prefetchRoster, rosterQueries } from "./queries"

export function useDepartmentRosterGrid(departmentId: string) {
  const client = useQueryClient()
  const supabase = createClient()
  const [currentMonth, setCurrentMonth] = useState(() => startOfMonth(new Date()))
  const [showMemberSelect, setShowMemberSelect] = useState(false)
  const [selectedCell, setSelectedCell] = useState<{
    functionId: string
    functionName: string
    serviceId: string
    date: Date
    currentRosterId?: string
  } | null>(null)
  const [saving, setSaving] = useState(false)
  const details = useQuery(departmentQuery(departmentId, useContext(TabUser)))
  const canManage = !!details.data?.canManage
  const members = useQuery({ ...membersQuery(departmentId), enabled: canManage })
  const functions = useQuery({ ...functionsQuery(departmentId), enabled: canManage })
  const services = useQuery({ ...serviceDaysQuery, enabled: canManage })
  const ids = useMemo(() => members.data?.map((m) => m.user_id) ?? [], [members.data])
  const queries = useMemo(() => rosterQueries(departmentId, currentMonth, ids), [departmentId, currentMonth, ids])
  const enabled = !!members.data && canManage
  const routine = useQuery({ ...queries.routine, enabled })
  const exceptions = useQuery({ ...queries.exceptions, enabled })
  const assignments = useQuery({ ...queries.assignments, enabled })
  const { failed, loading, retry } = queryStatus(details, functions, members, services, routine, exceptions, assignments)

  useEffect(() => {
    if (!enabled || loading || failed) return
    return preloadWhenIdle(() => prefetchRoster(client, departmentId, addMonths(currentMonth, 1), ids))
  }, [client, currentMonth, departmentId, enabled, failed, ids, loading])

  const gridColumns = useMemo(() => {
    const days = eachDayOfInterval({ start: currentMonth, end: endOfMonth(currentMonth) })
    return days.flatMap((date) => (services.data ?? [])
      .filter((service) => service.day_of_week === getDay(date))
      .map((service) => ({ date, dateStr: format(date, "yyyy-MM-dd"), service })))
  }, [currentMonth, services.data])

  const rosterByCell = useMemo(() => {
    const names = new Map(members.data?.map((m) => [m.id, m.profiles?.full_name]))
    const cells = new Map<string, RosterGridEntry>()
    for (const entry of assignments.data?.entries ?? []) {
      const key = `${entry.function_id}:${entry.schedule_date}:${entry.service_day_id}`
      if (!cells.has(key)) cells.set(key, { ...entry, member_name: names.get(entry.member_id ?? "") || "Escalado" })
    }
    return cells
  }, [assignments.data, members.data])

  const getRosterInCell = (functionId: string, dateStr: string, serviceId: string) =>
    rosterByCell.get(`${functionId}:${dateStr}:${serviceId}`)

  const getFilteredMembers = () => {
    if (!showMemberSelect || !selectedCell || !enabled || loading || failed) return []
    const { date, serviceId, functionId } = selectedCell
    const dateStr = format(date, "yyyy-MM-dd")
    const busy = new Set(assignments.data?.conflicts
      .filter((row) => row.schedule_date.startsWith(dateStr) && row.service_day_id === serviceId)
      .map((row) => row.department_members?.user_id))
    const available = new Map<string, boolean>()
    for (const row of exceptions.data ?? []) {
      if (!available.has(row.user_id) && row.specific_date.startsWith(dateStr) && (!row.service_day_id || row.service_day_id === serviceId)) {
        available.set(row.user_id, !!row.is_available)
      }
    }
    for (const row of routine.data ?? []) {
      if (!available.has(row.user_id) && row.service_day_id === serviceId) available.set(row.user_id, !!row.is_available)
    }
    return (members.data ?? []).filter((m) => !busy.has(m.user_id) && available.get(m.user_id) !== false &&
      m.member_functions.some((mf) => mf.function_id === functionId))
  }

  const handleAddMember = async (memberDbId: string) => {
    if (!selectedCell || !enabled) return
    setSaving(true)
    try {
      const rows = supabase.from("rosters")
      const { error } = selectedCell.currentRosterId
        ? await rows.update({ member_id: memberDbId }).eq("id", selectedCell.currentRosterId).eq("department_id", departmentId).select("id").single()
        : await rows.insert({
            department_id: departmentId,
            function_id: selectedCell.functionId,
            member_id: memberDbId,
            service_day_id: selectedCell.serviceId,
            schedule_date: format(selectedCell.date, "yyyy-MM-dd"),
          })
      if (error) throw error
      setShowMemberSelect(false)
      await invalidateAssignments(client, format(selectedCell.date, "yyyy-MM"))
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Erro ao escalar membro.")
    } finally {
      setSaving(false)
    }
  }

  const handleRemoveDirectly = async (rosterId: string) => {
    if (!enabled) return
    setSaving(true)
    try {
      const { error } = await supabase.from("rosters").delete().eq("id", rosterId).eq("department_id", departmentId)
      if (error) throw error
      setShowMemberSelect(false)
      await invalidateAssignments(client, format(currentMonth, "yyyy-MM"))
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Erro ao remover da escala.")
    } finally {
      setSaving(false)
    }
  }

  return {
    departmentName: details.data?.department.name,
    denied: !!details.data && !details.data.canManage,
    failed,
    retry,
    currentMonth,
    loading,
    gridColumns,
    functions: functions.data ?? [],
    showMemberSelect,
    setShowMemberSelect,
    selectedCell,
    setSelectedCell,
    saving,
    prevMonth: () => setCurrentMonth((month) => subMonths(month, 1)),
    nextMonth: () => setCurrentMonth((month) => addMonths(month, 1)),
    getRosterInCell,
    getFilteredMembers,
    handleAddMember,
    handleRemoveDirectly,
  }
}
