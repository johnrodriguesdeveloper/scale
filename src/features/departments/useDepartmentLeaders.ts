"use client"

import { useContext, useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { accessQuery, TabUser } from "@/components/nav/tab-queries"
import { fetchContacts } from "@/lib/contacts"
import { createClient } from "@/lib/supabase/client"
import type { DepartmentLeader } from "@/types/department-leaders"
import { useProfileSearch } from "./useProfileSearch"

export function useDepartmentLeaders(departmentId: string) {
  const supabase = createClient()
  const client = useQueryClient()
  const userId = useContext(TabUser)
  const access = useQuery(accessQuery(userId))
  const search = useProfileSearch(departmentId, "leader", true, access.data?.organization_id)
  const { data: leaders = [], isFetching: loading, refetch: fetchLeaders } = useQuery({
    queryKey: ["department", departmentId, "leaders"],
    gcTime: 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("department_leaders")
        .select("id, user_id, profiles:user_id(id, full_name, avatar_url)")
        .eq("department_id", departmentId)
        .order("created_at", { ascending: false })
        .throwOnError()
      const contacts = await fetchContacts(data.map((leader) => leader.user_id))
      return data.map((leader) => ({
        ...leader,
        profiles: { ...leader.profiles, email: contacts.get(leader.user_id)?.email },
      })) as DepartmentLeader[]
    },
  })
  const refreshLeadership = () => Promise.all([
    fetchLeaders(),
    client.invalidateQueries({ queryKey: ["department", departmentId, "details"] }),
    client.invalidateQueries({ queryKey: ["departments"] }),
  ])

  const [confirmModalVisible, setConfirmModalVisible] = useState(false)
  const [confirmConfig, setConfirmConfig] = useState({
    title: "",
    message: "",
    targetId: "",
    loading: false,
  })

  const handleAddLeader = async (userId: string) => {
    if (!departmentId) return
    try {
      const { error } = await supabase.from("department_leaders").insert({
        department_id: departmentId,
        user_id: userId,
      })

      if (error) {
        if (error.code === "23505") {
          window.alert("Este usuário já é líder deste departamento.")
        } else {
          throw error
        }
        return
      }

      search.setText("")
      await refreshLeadership()
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Não foi possível adicionar o líder.")
    }
  }

  const requestRemoveLeader = (leaderId: string, userName: string) => {
    setConfirmConfig({
      title: "Remover Líder",
      message: `Tem certeza que deseja remover ${userName} como líder deste departamento?`,
      targetId: leaderId,
      loading: false,
    })
    setConfirmModalVisible(true)
  }

  const executeRemoveLeader = async () => {
    setConfirmConfig((prev) => ({ ...prev, loading: true }))
    try {
      const { error } = await supabase
        .from("department_leaders")
        .delete()
        .eq("id", confirmConfig.targetId)

      if (error) throw error
      await refreshLeadership()
      setConfirmModalVisible(false)
    } catch {
      window.alert("Não foi possível remover o líder.")
      setConfirmModalVisible(false)
    } finally {
      setConfirmConfig((prev) => ({ ...prev, loading: false }))
    }
  }

  return {
    leaders,
    search,
    loading,
    confirmModalVisible,
    setConfirmModalVisible,
    confirmConfig,
    handleAddLeader,
    requestRemoveLeader,
    executeRemoveLeader,
  }
}
