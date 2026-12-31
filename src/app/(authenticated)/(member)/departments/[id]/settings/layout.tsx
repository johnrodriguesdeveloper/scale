import { redirect } from "next/navigation"
import { canManageFunctions } from "@/features/departments/functionActions"

export default async function SettingsLayout({ children, params }: LayoutProps<"/departments/[id]/settings">) {
  const { id } = await params
  if (!(await canManageFunctions(id))) redirect(`/departments/${id}`)
  return children
}
