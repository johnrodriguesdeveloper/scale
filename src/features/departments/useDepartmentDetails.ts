"use client"

import { useContext, useEffect } from "react"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { TabUser } from "@/components/nav/tab-queries"
import { preloadWhenIdle } from "@/lib/preload"
import { createClient } from "@/lib/supabase/client"
import * as actions from "./functionActions"
import { departmentQuery, functionsQuery, hierarchyQuery, invalidateAssignments, membersQuery, queryStatus } from "./queries"

export function useDepartmentDetails(id: string) {
  const router = useRouter()
  const client = useQueryClient()
  const supabase = createClient()
  const details = useQuery(departmentQuery(id, useContext(TabUser)))
  const functions = useQuery(functionsQuery(id))
  const members = useQuery(membersQuery(id))
  const children = useQuery(hierarchyQuery(id))
  const department = details.data?.department
  const canEditFunctions = !!details.data?.canManage
  const parentId = department?.parent_id
  const parent = useQuery({
    queryKey: ["department", parentId, "name"],
    enabled: !!parentId,
    queryFn: async () => {
      const { data } = await supabase.from("departments").select("id, name").eq("id", parentId!).single().throwOnError()
      return data
    },
  })

  useEffect(() => {
    if (!department || !members.data || !functions.data) return
    const rows = members.data
    return preloadWhenIdle(async () => {
      router.prefetch(`/departments/${id}/members`)
      if (!canEditFunctions) return
      router.prefetch(`/departments/${id}/roster`)
      const { prefetchRoster } = await import("@/features/roster/queries")
      await prefetchRoster(client, id, new Date(), rows.map((m) => m.user_id))
    })
  }, [client, router, id, department, canEditFunctions, members.data, functions.data])

  const handleBack = () => router.push(parentId ? `/departments/${parentId}` : "/departments")

  const removeMember = async (memberId: string) => {
    await supabase.from("rosters").delete().eq("member_id", memberId)
    await supabase.from("department_members").delete().eq("id", memberId)
    await Promise.all([members.refetch(), invalidateAssignments(client)])
  }

  const deleteSubDepartment = async (subDeptId: string) => {
    const { error } = await supabase.from("departments").delete().eq("id", subDeptId)
    if (error) throw error
    client.removeQueries({ queryKey: ["department", subDeptId] })
    await Promise.all([children.refetch(), client.invalidateQueries({ queryKey: ["departments"] }), invalidateAssignments(client)])
  }

  const deleteFunction = async (funcId: string) => {
    const { error } = await actions.deleteFunction(id, funcId)
    if (error) throw new Error(error)
    client.setQueryData(functionsQuery(id).queryKey, (prev) => prev?.filter((f) => f.id !== funcId))
    await Promise.all([members.refetch(), invalidateAssignments(client)])
  }

  const createFunction = async (name: string) => {
    const { data, error } = await actions.createFunction(id, name)
    if (!data) throw new Error(error)
    client.setQueryData(functionsQuery(id).queryKey, (prev) =>
      [...(prev ?? []), data].sort((a, b) => a.name.localeCompare(b.name, "pt-BR")))
  }

  const editFunction = async (functionId: string, form: FormData) => {
    const { data, error } = await actions.updateFunction(id, functionId, form)
    if (!data) throw new Error(error)
    client.setQueryData(functionsQuery(id).queryKey, (prev) => prev?.map((f) => f.id === data.id ? data : f)
      .sort((a, b) => a.name.localeCompare(b.name, "pt-BR")))
    await client.invalidateQueries({ queryKey: ["my-scales"] })
  }

  const createSubDepartment = async (name: string) => {
    if (!name.trim() || !department) throw new Error("Nome inválido")
    const { error } = await supabase.from("departments").insert({
      name: name.trim(),
      parent_id: id,
      organization_id: department.organization_id,
      availability_deadline_day: department.availability_deadline_day || 20,
      priority_order: 99,
    })
    if (error) throw error
    await children.refetch()
  }

  return {
    ...queryStatus(details, functions, members, children),
    department,
    parentDepartment: parent.data,
    subDepartments: children.data ?? [],
    members: members.data ?? [],
    functions: functions.data ?? [],
    isAdmin: details.data?.isAdmin,
    isMaster: details.data?.isMaster,
    departmentLeaders: details.data?.departmentLeaders ?? [],
    handleBack,
    removeMember,
    deleteSubDepartment,
    deleteFunction,
    createFunction,
    canEditFunctions,
    editFunction,
    createSubDepartment,
  }
}
