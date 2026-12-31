"use client"

import { useContext, useMemo } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { TabUser } from "@/components/nav/tab-queries"
import { departmentQuery, functionsQuery, invalidateAssignments, membersQuery, queryStatus } from "./queries"
import { createClient } from "@/lib/supabase/client"

export function useMemberList(departmentId: string) {
  const supabase = createClient()
  const client = useQueryClient()
  const details = useQuery(departmentQuery(departmentId, useContext(TabUser)))
  const functions = useQuery(functionsQuery(departmentId))
  const list = useQuery(membersQuery(departmentId))
  const rows = list.data
  const loadMembers = () => {
    // The add dialog lists only people outside the department.
    client.removeQueries({ queryKey: ["department", departmentId, "candidates"] })
    return list.refetch()
  }
  const members = useMemo(() => {
    const leaders = new Set(details.data?.departmentLeaders)
    const byId = new Map(functions.data?.map((f) => [f.id, f]))
    return (rows ?? []).map((row) => ({
      ...row,
      member_functions: row.member_functions.flatMap(({ function_id }) => {
        const func = byId.get(function_id)
        return func ? [{ department_functions: func }] : []
      }),
    })).sort((a, b) => Number(leaders.has(b.user_id)) - Number(leaders.has(a.user_id)) ||
      (a.profiles?.full_name || "").localeCompare(b.profiles?.full_name || ""))
  }, [rows, functions.data, details.data])

  const addMember = async (userId: string, functionIds: string[]) => {
    const { data: newMember, error: memError } = await supabase
      .from("department_members")
      .insert({ department_id: departmentId, user_id: userId, dept_role: "member" })
      .select()
      .single()

    if (memError) throw new Error(memError.message)

    if (functionIds.length > 0) {
      const functionsToInsert = functionIds.map((funcId) => ({
        member_id: newMember.id as string,
        function_id: funcId,
      }))

      const { error: funcError } = await supabase.from("member_functions").insert(functionsToInsert)

      if (funcError) {
        await loadMembers()
        throw new Error(funcError.message)
      }
    }

    await loadMembers()
  }

  const addFunctionsToMember = async (memberId: string, functionIds: string[]) => {
    if (functionIds.length === 0) return

    const functionsToInsert = functionIds.map((funcId) => ({
      member_id: memberId,
      function_id: funcId,
    }))

    const { error } = await supabase.from("member_functions").insert(functionsToInsert)

    if (error) {
      if (error.code === "23505") throw new Error("O membro já possui uma das funções selecionadas.")
      throw new Error(error.message)
    }

    await loadMembers()
  }

  const removeMember = async (memberId: string) => {
    await supabase.from("rosters").delete().eq("member_id", memberId)
    await supabase.from("member_functions").delete().eq("member_id", memberId)
    await supabase.from("department_members").delete().eq("id", memberId)
    await Promise.all([loadMembers(), invalidateAssignments(client)])
  }

  const removeFunctionFromMember = async (memberId: string, functionId: string) => {
    await supabase
      .from("member_functions")
      .delete()
      .eq("member_id", memberId)
      .eq("function_id", functionId)
    await loadMembers()
  }

  return {
    members,
    departmentLeaders: details.data?.departmentLeaders ?? [],
    ...queryStatus(list, details, functions),
    canEdit: details.data?.canManage,
    availableFunctions: functions.data ?? [],
    addMember,
    addFunctionsToMember,
    removeMember,
    removeFunctionFromMember,
  }
}
