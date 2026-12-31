"use client"

import { useContext, useState } from "react"
import { accessQuery, TabUser } from "@/components/nav/tab-queries"
import { useRouter } from "next/navigation"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import type { FeedbackModalProps } from "@/types/ui"

export function useCreateDepartment() {
  const router = useRouter()
  const client = useQueryClient()
  const supabase = createClient()

  const [name, setName] = useState("")
  const [priority, setPriority] = useState("")
  const [deadlineDay, setDeadlineDay] = useState("")
  const { data: profile } = useQuery(accessQuery(useContext(TabUser)))
  const organizationId = profile?.organization_id
  const [loading, setLoading] = useState(false)
  const isMaster = profile?.org_role === "master"

  const [modalConfig, setModalConfig] = useState<Omit<FeedbackModalProps, "onClose">>({
    visible: false,
    type: "success",
    title: "",
    message: "",
  })

  const showModal = (type: "success" | "error", title: string, message: string) => {
    setModalConfig({ visible: true, type, title, message })
  }

  const handleCloseModal = () => {
    setModalConfig((prev) => ({ ...prev, visible: false }))
    if (modalConfig.type === "success") {
      router.replace("/departments")
      router.refresh()
    }
  }

  const handleSave = async () => {
    if (!name.trim())
      return showModal("error", "Campo Obrigatório", "Por favor, preencha o nome do departamento.")

    const priorityNum = parseInt(priority)
    if (isNaN(priorityNum) || priorityNum < 1)
      return showModal("error", "Prioridade Inválida", "A prioridade deve ser um número (ex: 1, 2, 3).")

    const deadlineNum = parseInt(deadlineDay)
    if (isNaN(deadlineNum) || deadlineNum < 1 || deadlineNum > 31)
      return showModal("error", "Data Inválida", "O dia limite deve ser entre 1 e 31.")

    if (!organizationId) return showModal("error", "Erro", "Organização não encontrada.")
    if (!isMaster)
      return showModal("error", "Permissão Negada", "Apenas usuários Master podem criar departamentos.")

    setLoading(true)
    try {
      const { error } = await supabase.from("departments").insert({
        organization_id: organizationId,
        name: name.trim(),
        priority_order: priorityNum,
        availability_deadline_day: deadlineNum,
      })

      if (error) throw error
      await client.invalidateQueries({ queryKey: ["departments"] })
      showModal("success", "Sucesso!", "Departamento criado com sucesso.")
    } catch (error) {
      showModal(
        "error",
        "Erro ao Criar",
        error instanceof Error ? error.message : "Ocorreu um erro inesperado."
      )
    } finally {
      setLoading(false)
    }
  }

  return {
    name,
    setName,
    priority,
    setPriority,
    deadlineDay,
    setDeadlineDay,
    loading,
    modalConfig,
    handleSave,
    handleCloseModal,
  }
}
