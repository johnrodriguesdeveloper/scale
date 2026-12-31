"use client"

import { useContext, useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { departmentsQuery, TabUser } from "@/components/nav/tab-queries"
import { createClient } from "@/lib/supabase/client"
import { preloadWhenIdle } from "@/lib/preload"
import { departmentQuery, functionsQuery, hierarchyQuery, membersQuery, invalidateAssignments } from "./queries"

export function useDepartments() {
  const client = useQueryClient()
  const router = useRouter()
  const userId = useContext(TabUser)
  const query = departmentsQuery(userId)
  const { data, isPending, isLoadingError, refetch } = useQuery(query)
  const [selected, setSelected] = useState<string>()
  const target = data?.departments.find((d) => d.id === selected)?.id ?? data?.departments[0]?.id

  useEffect(() => {
    if (!target) return
    const timer = setTimeout(() => {
      cancel = preloadWhenIdle(async () => {
        router.prefetch(`/departments/${target}`)
        await Promise.all([
          client.prefetchQuery(departmentQuery(target, userId)),
          client.prefetchQuery(functionsQuery(target)),
          client.prefetchQuery(hierarchyQuery(target)),
          client.prefetchQuery(membersQuery(target)),
        ])
      })
    }, selected ? 120 : 350)
    let cancel: (() => void) | undefined
    return () => {
      clearTimeout(timer)
      cancel?.()
    }
  }, [client, target, selected, router, userId])

  const deleteDepartment = async (departmentId: string) => {
    const { error } = await createClient().from("departments").delete().eq("id", departmentId)
    if (error) throw new Error("Verifique se há membros ou escalas vinculadas antes de excluir.")

    client.setQueryData(query.queryKey, (prev) => prev && ({
      ...prev,
      departments: prev.departments.filter((d) => d.id !== departmentId),
    }))
    client.removeQueries({ queryKey: ["department", departmentId] })
    await invalidateAssignments(client)
  }

  return {
    departments: data?.departments ?? [],
    loading: isPending,
    isLoadingError,
    refetch,
    isAdmin: data?.isAdmin,
    isMaster: data?.isMaster,
    isLeader: data?.isLeader ?? {},
    setSelected,
    deleteDepartment,
  }
}
