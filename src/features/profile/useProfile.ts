"use client"

import { useContext, useEffect, useState } from "react"
import { TabUser } from "@/components/nav/tab-queries"
import { useRouter } from "next/navigation"
import { useQueryClient } from "@tanstack/react-query"
import { fetchContacts } from "@/lib/contacts"
import { createClient } from "@/lib/supabase/client"
import type { FeedbackModalProps } from "@/types/ui"
import type { UserProfile } from "@/types/profile"

export function useProfile() {
  const router = useRouter()
  const client = useQueryClient()
  const supabase = createClient()
  const userId = useContext(TabUser)

  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  const [editingName, setEditingName] = useState("")
  const [editingPhone, setEditingPhone] = useState("")
  const [editingBirthDate, setEditingBirthDate] = useState("")

  const [modalConfig, setModalConfig] = useState<Omit<FeedbackModalProps, "onClose">>({
    visible: false,
    type: "success",
    title: "",
    message: "",
  })

  useEffect(() => {
    const controller = new AbortController()
    Promise.all([
      supabase.from("profiles").select("full_name, avatar_url").eq("user_id", userId)
        .abortSignal(controller.signal).single().throwOnError(),
      fetchContacts([userId]),
    ])
      .then(([{ data: names }, contacts]) => ({
        ...names,
        phone: contacts.get(userId)?.phone ?? null,
        birth_date: contacts.get(userId)?.birth_date ?? null,
      }), () => null)
      .then((data) => {
        if (controller.signal.aborted) return
        setLoading(false)
        if (!data) return
        setProfile(data)
        setEditingName(data.full_name || "")
        setEditingPhone(data.phone || "")

        if (data.birth_date) {
          const [year, month, day] = data.birth_date.split("-")
          setEditingBirthDate(`${day}/${month}/${year}`)
        }
      })
    return () => controller.abort()
  }, [supabase, userId])

  const handleDateChange = (text: string) => {
    let cleaned = text.replace(/\D/g, "")
    if (cleaned.length >= 8) cleaned = cleaned.substring(0, 8)
    let formatted = cleaned
    if (cleaned.length > 2) formatted = `${cleaned.slice(0, 2)}/${cleaned.slice(2)}`
    if (cleaned.length > 4)
      formatted = `${cleaned.slice(0, 2)}/${cleaned.slice(2, 4)}/${cleaned.slice(4)}`
    setEditingBirthDate(formatted)
  }

  const handlePhoneChange = (text: string) => {
    let cleaned = text.replace(/\D/g, "")
    if (cleaned.length > 11) cleaned = cleaned.substring(0, 11)
    let formatted = cleaned
    if (cleaned.length > 2) formatted = `(${cleaned.slice(0, 2)}) ${cleaned.slice(2)}`
    if (cleaned.length > 7)
      formatted = `(${cleaned.slice(0, 2)}) ${cleaned.slice(2, 7)}-${cleaned.slice(7)}`
    setEditingPhone(formatted)
  }

  const showModal = (type: "success" | "error", title: string, message: string) => {
    setModalConfig({ visible: true, type, title, message })
  }

  const closeModal = () => {
    setModalConfig((prev) => ({ ...prev, visible: false }))
  }

  const handleSaveProfile = async () => {
    setSaving(true)
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      if (!user) return

      let isoDate: string | null = null
      if (editingBirthDate.length === 10) {
        const [day, month, year] = editingBirthDate.split("/")
        isoDate = `${year}-${month}-${day}`
      }

      const { error } = await supabase
        .from("profiles")
        .update({
          full_name: editingName.trim(),
          phone: editingPhone.trim(),
          birth_date: isoDate,
        })
        .eq("user_id", user.id)

      if (error) throw error
      await client.invalidateQueries({
        predicate: ({ queryKey: [scope, detail, list] }) =>
          (scope === "department" && list === "members") || (scope === "my-scales" && detail === "team"),
      })
      showModal("success", "Sucesso!", "Seus dados foram atualizados com sucesso.")
    } catch (error) {
      showModal(
        "error",
        "Erro",
        error instanceof Error ? error.message : "Falha ao salvar as alterações."
      )
    } finally {
      setSaving(false)
    }
  }

  const handleLogout = async () => {
    await supabase.auth.signOut()
    router.replace("/login")
    router.refresh()
  }

  const getInitials = (name: string) => {
    return name
      .split(" ")
      .map((w) => w[0])
      .join("")
      .toUpperCase()
      .slice(0, 2)
  }

  return {
    profile,
    loading,
    saving,
    editingName,
    setEditingName,
    editingPhone,
    editingBirthDate,
    modalConfig,
    handleDateChange,
    handlePhoneChange,
    handleSaveProfile,
    handleLogout,
    getInitials,
    closeModal,
  }
}
