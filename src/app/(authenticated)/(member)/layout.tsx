import { redirect } from "next/navigation"
import { getAuthenticatedClient } from "@/lib/supabase/server"
import { MemberQueries } from "@/components/nav/member-queries"

export default async function MemberLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { supabase, user } = await getAuthenticatedClient()
  const { data } = await supabase
    .from("department_members")
    .select("id")
    .eq("user_id", user.id)
    .limit(1)

  if (!data?.length) {
    redirect("/onboarding")
  }

  return <MemberQueries key={user.id} userId={user.id}>{children}</MemberQueries>
}
