import { queryOptions, type QueryClient, type UseQueryResult } from "@tanstack/react-query"
import { createClient } from "@/lib/supabase/client"
import { accessQuery } from "@/components/nav/tab-queries"

export function queryStatus(...resources: UseQueryResult[]) {
  const errors = resources.filter((q) => q.isError)
  return {
    loading: resources.some((q) => q.isPending),
    failed: errors.length > 0,
    retry: () => errors.forEach((q) => void q.refetch()),
  }
}

export function departmentQuery(id: string, userId: string) {
  return queryOptions({
    queryKey: ["department", id, "details", userId],
    queryFn: async ({ client }) => {
      const db = createClient()
      const [{ data: department }, profile, { data: leaders }] = await Promise.all([
        db.from("departments").select("id, name, description, availability_deadline_day, parent_id, organization_id")
          .eq("id", id).single().throwOnError(),
        client.fetchQuery(accessQuery(userId)),
        db.from("department_leaders").select("user_id").eq("department_id", id).throwOnError(),
      ])
      const departmentLeaders = leaders.map((leader) => leader.user_id)
      const isLeader = departmentLeaders.includes(userId)
      const sameOrg = !!profile?.organization_id && profile.organization_id === department.organization_id
      const isMaster = sameOrg && profile.org_role === "master"
      const isAdmin = isMaster || (sameOrg && profile.org_role === "admin")
      return { department, departmentLeaders, isMaster, isAdmin, canManage: isLeader || isAdmin }
    },
  })
}

export function hierarchyQuery(id: string) {
  return queryOptions({
    queryKey: ["department", id, "children"],
    queryFn: async () => {
      const { data } = await createClient().from("departments").select("id, name, description, parent_id")
        .eq("parent_id", id).order("name").throwOnError()
      return data
    },
  })
}

export function functionsQuery(id: string) {
  return queryOptions({
    queryKey: ["department", id, "functions"],
    queryFn: async () => {
      const { data } = await createClient().from("department_functions").select("id, name, description")
        .eq("department_id", id).order("name").throwOnError()
      return data
    },
  })
}

export function membersQuery(id: string) {
  return queryOptions({
    queryKey: ["department", id, "members"],
    queryFn: async () => {
      const { data } = await createClient().from("department_members")
        .select("id, user_id, profiles:user_id(full_name), member_functions(function_id)")
        .eq("department_id", id).throwOnError()
      return data.flatMap((member) => member.id ? [{ ...member, id: member.id }] : [])
    },
  })
}

export async function invalidateAssignments(client: QueryClient, month?: string) {
  const keys = [["my-scales"], month ? ["assignments", month] : ["assignments"]]
  await Promise.all(keys.map(async (queryKey) => {
    // A prefetch started before the write must not make the old result fresh again.
    await client.cancelQueries({ queryKey })
    await client.invalidateQueries({ queryKey })
  }))
}
