"use client"

import { useQuery } from "@tanstack/react-query"
import { Loader2, MessageCircle, Users } from "lucide-react"
import { format, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import { QueryError } from "@/components/query-error"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog"
import { fetchContacts } from "@/lib/contacts"
import { createClient } from "@/lib/supabase/client"
import type { Scale } from "@/types/my-scales"

function openWhatsApp(phone: string, name: string) {
  const message = `Olá ${name}, vi que estamos escalados juntos!`
  window.open(`https://wa.me/55${phone.replace(/\D/g, "")}?text=${encodeURIComponent(message)}`, "_blank")
}

export function TeamModal({ visible, scale, onClose }: { visible: boolean; scale: Scale | null; onClose: () => void }) {
  const { data: team = [], isPending, isLoadingError, refetch } = useQuery({
    // The "my-scales" prefix refreshes the team whenever an assignment changes.
    queryKey: ["my-scales", "team", scale?.department_id, scale?.schedule_date, scale?.service_day_id],
    enabled: visible && !!scale,
    queryFn: async () => {
      const { department_id, schedule_date, service_day_id } = scale!
      const request = createClient()
        .from("rosters")
        .select("id, department_functions(name), department_members(user_id, profiles(full_name))")
        .eq("department_id", department_id)
        .eq("schedule_date", schedule_date)
      const { data } = await (service_day_id
        ? request.eq("service_day_id", service_day_id)
        : request.is("service_day_id", null)).throwOnError()
      const contacts = await fetchContacts(data.flatMap((item) => item.department_members?.user_id ?? []))
      return data.map((item) => ({
        id: item.id,
        role: item.department_functions?.name || "Sem função",
        name: item.department_members?.profiles?.full_name || "Usuário",
        phone: contacts.get(item.department_members?.user_id ?? "")?.phone,
      })).sort((a, b) => a.role.localeCompare(b.role))
    },
  })

  return (
    <Dialog open={visible} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-md">
        <div>
          <DialogTitle>Equipe Escalada</DialogTitle>
          {scale && (
            <p className="mt-1 text-sm font-medium capitalize text-muted-foreground">
              {format(parseISO(scale.schedule_date), "EEEE, dd 'de' MMMM", { locale: ptBR })}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          {isLoadingError ? (
            <QueryError retry={() => void refetch()} />
          ) : isPending ? (
            <div className="flex flex-col items-center py-10 gap-2">
              <Loader2 className="size-8 animate-spin text-primary" />
              <p className="text-muted-foreground">Buscando equipe...</p>
            </div>
          ) : team.length > 0 ? (
            team.map(({ id, role, name, phone }) => (
              <div
                key={id}
                className="flex items-center justify-between rounded-2xl border border-border bg-muted/40 p-4"
              >
                <div className="flex-1">
                  <p className="mb-1 text-[11px] font-bold uppercase tracking-widest text-primary">{role}</p>
                  <p className="text-base font-semibold">{name}</p>
                </div>

                {phone ? (
                  <button onClick={() => openWhatsApp(phone, name)} className="rounded-full bg-success/10 p-3">
                    <MessageCircle className="size-5 text-success" />
                  </button>
                ) : (
                  <span className="px-2 text-xs italic text-muted-foreground">S/ Número</span>
                )}
              </div>
            ))
          ) : (
            <div className="flex flex-col items-center py-10 text-center">
              <Users className="size-10 text-muted-foreground" />
              <p className="mt-4 text-muted-foreground">Ninguém mais escalado.</p>
            </div>
          )}
        </div>

        <Button variant="secondary" onClick={onClose}>
          Fechar
        </Button>
      </DialogContent>
    </Dialog>
  )
}
