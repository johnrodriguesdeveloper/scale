"use client"

import { useState } from "react"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { functionsQuery, invalidateAssignments } from "./queries"
import { fetchContacts } from "@/lib/contacts"
import { createClient } from "@/lib/supabase/client"
import { createFunction, deleteFunction } from "./functionActions"
import type { DepartmentMemberSetting } from "@/types/department-settings"

export function useDepartmentSettings(departmentId: string) {
  const supabase = createClient()
  const client = useQueryClient()

  const { data: functions = [] } = useQuery(functionsQuery(departmentId))
  const { data: members = [], refetch: loadMembers } = useQuery({
    queryKey: ["department", departmentId, "settings-members"],
    gcTime: 0,
    queryFn: async () => {
      const { data } = await supabase
        .from("department_members")
        .select("id, user_id, profiles!inner(id, full_name), member_functions(function_id, department_functions(id, name))")
        .eq("department_id", departmentId)
        .throwOnError()
      const contacts = await fetchContacts(data.map((member) => member.user_id))
      return data.map((member) => ({
        ...member,
        profiles: { ...member.profiles, email: contacts.get(member.user_id)?.email },
      })) as DepartmentMemberSetting[]
    },
  })
  const [newFunctionName, setNewFunctionName] = useState("")
  const [loading, setLoading] = useState(false)

  const [confirmModalVisible, setConfirmModalVisible] = useState(false)
  const [confirmConfig, setConfirmConfig] = useState({
    title: "",
    message: "",
    targetId: "",
    loading: false,
  })

  const addFunction = async () => {
    if (!newFunctionName.trim() || !departmentId) return

    setLoading(true)
    try {
      const { data, error } = await createFunction(departmentId, newFunctionName)
      if (!data) throw new Error(error)
      await client.invalidateQueries({ queryKey: ["department", departmentId, "functions"] })
      setNewFunctionName("")
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Erro ao adicionar função")
    } finally {
      setLoading(false)
    }
  }

  const requestDeleteFunction = (functionId: string, functionName: string) => {
    setConfirmConfig({
      title: "Remover Função",
      message: `Excluir a função "${functionName}"? Esta ação não pode ser desfeita.`,
      targetId: functionId,
      loading: false,
    })
    setConfirmModalVisible(true)
  }

  const executeDeleteFunction = async () => {
    if (!departmentId) return
    setConfirmConfig((prev) => ({ ...prev, loading: true }))
    try {
      const { error } = await deleteFunction(departmentId, confirmConfig.targetId)
      if (error) throw new Error(error)
      await Promise.all([
        loadMembers(),
        client.invalidateQueries({ queryKey: ["department", departmentId, "functions"] }),
        client.invalidateQueries({ queryKey: ["department", departmentId, "members"] }),
        invalidateAssignments(client),
      ])
      setConfirmModalVisible(false)
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "Erro ao remover função")
      setConfirmModalVisible(false)
    } finally {
      setConfirmConfig((prev) => ({ ...prev, loading: false }))
    }
  }

  // memberId here refers to the department_members.id (the FK member_functions.member_id expects) -
  // callers must pass member.id, not member.user_id.
  const toggleMemberFunction = async (memberId: string, functionId: string, hasFunction: boolean) => {
    try {
      if (hasFunction) {
        const { error } = await supabase
          .from("member_functions")
          .delete()
          .eq("member_id", memberId)
          .eq("function_id", functionId)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from("member_functions")
          .insert({ member_id: memberId, function_id: functionId })
        if (error) throw error
      }
      await Promise.all([loadMembers(), client.invalidateQueries({ queryKey: ["department", departmentId, "members"] })])
    } catch (err) {
      console.error(err)
    }
  }

  return {
    functions,
    members,
    newFunctionName,
    setNewFunctionName,
    loading,
    confirmModalVisible,
    setConfirmModalVisible,
    confirmConfig,
    addFunction,
    requestDeleteFunction,
    executeDeleteFunction,
    toggleMemberFunction,
  }
}
