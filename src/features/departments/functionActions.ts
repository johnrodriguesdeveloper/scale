"use server"

import { getAuthenticatedClient } from "@/lib/supabase/server"

async function authorizedClient(departmentId: string) {
  const { supabase, user } = await getAuthenticatedClient()

  const [{ data: leader }, { data: profile }, { data: department }] = await Promise.all([
    supabase.from("department_leaders").select("id").eq("department_id", departmentId).eq("user_id", user.id).maybeSingle(),
    supabase.from("profiles").select("org_role, organization_id").eq("user_id", user.id).single(),
    supabase.from("departments").select("organization_id").eq("id", departmentId).single(),
  ])
  const admin = profile?.organization_id && profile.organization_id === department?.organization_id &&
    (profile.org_role === "admin" || profile.org_role === "master")
  return leader || admin ? supabase : null
}

const denied = "Você não tem permissão para gerenciar funções neste departamento."

export async function canManageFunctions(departmentId: string) {
  return !!(await authorizedClient(departmentId))
}

export async function createFunction(departmentId: string, name: string) {
  if (typeof name !== "string" || !name.trim()) return { error: "Informe o nome da função." }
  const supabase = await authorizedClient(departmentId)
  if (!supabase) return { error: denied }
  const { data, error } = await supabase
    .from("department_functions")
    .insert({ department_id: departmentId, name: name.trim() })
    .select("id, name, description")
    .single()
  if (error?.code === "23505") return { error: "Já existe uma função com esse nome." }
  if (!data) return { error: "Não foi possível criar a função." }
  return { data }
}

export async function deleteFunction(departmentId: string, functionId: string) {
  const supabase = await authorizedClient(departmentId)
  if (!supabase) return { error: denied }
  const { data, error } = await supabase
    .from("department_functions")
    .delete()
    .eq("department_id", departmentId)
    .eq("id", functionId)
    .select("id")
    .single()
  if (error?.code === "23503") return { error: "A função ainda está vinculada a membros ou escalas." }
  if (!data) return { error: "Não foi possível excluir a função." }
  return { data }
}

export async function updateFunction(departmentId: string, functionId: string, form: FormData) {
  const supabase = await authorizedClient(departmentId)
  if (!supabase) return { error: denied }
  const name = form.get("name")
  const description = form.get("description")
  if (typeof name !== "string" || !name.trim() || typeof description !== "string") {
    return { error: "Informe o nome da função." }
  }

  const { data, error } = await supabase
    .from("department_functions")
    .update({ name: name.trim(), description: description.trim() || null })
    .eq("department_id", departmentId)
    .eq("id", functionId)
    .select("id, name, description")
    .single()

  if (error?.code === "23505") return { error: "Já existe uma função com esse nome." }
  if (!data) return { error: "Não foi possível salvar. Confira sua permissão e tente novamente." }
  return { data }
}
