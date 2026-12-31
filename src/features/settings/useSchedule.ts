"use client"

import { useQuery, useQueryClient } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { serviceDaysQuery } from "@/features/availability/queries"

export function useSchedule() {
  const supabase = createClient()
  const client = useQueryClient()
  const { data: serviceDays = [], isPending: loading } = useQuery(serviceDaysQuery)

  const invalidateSchedule = () => Promise.all([
    client.invalidateQueries({ queryKey: serviceDaysQuery.queryKey }),
    client.invalidateQueries({ queryKey: ["availability"] }),
    client.invalidateQueries({ queryKey: ["roster-availability"] }),
    client.invalidateQueries({ queryKey: ["assignments"] }),
    client.invalidateQueries({ queryKey: ["my-scales"] }),
  ])

  const saveServiceDay = async (dayOfWeek: number, name: string, editingId?: string) => {
    if (!name.trim()) throw new Error("Digite o nome do evento")

    if (editingId) {
      const { error } = await supabase
        .from("service_days")
        .update({ day_of_week: dayOfWeek, name: name.trim() })
        .eq("id", editingId)

      if (error) throw new Error("Não foi possível atualizar o evento")
    } else {
      const { error } = await supabase
        .from("service_days")
        .insert({ day_of_week: dayOfWeek, name: name.trim() })

      if (error) throw new Error("Não foi possível adicionar o evento")
    }

    await invalidateSchedule()
  }

  const deleteServiceDay = async (id: string) => {
    const { error } = await supabase.from("service_days").delete().eq("id", id)

    if (error) throw new Error("Não foi possível excluir o evento")
    await invalidateSchedule()
  }

  return {
    serviceDays,
    loading,
    saveServiceDay,
    deleteServiceDay,
  }
}
