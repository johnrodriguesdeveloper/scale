"use client"

import { Calendar, Loader2, MapPin } from "lucide-react"
import { format, parseISO } from "date-fns"
import { ptBR } from "date-fns/locale"
import { TeamModal } from "@/components/on-demand-modals"
import { Button } from "@/components/ui/button"
import { useMyScales } from "@/features/my-scales/useMyScales"
import type { Scale } from "@/types/my-scales"

export default function MyScalesPage() {
  const {
    scales,
    loading,
    isLoadingError,
    refetch,
    modalVisible,
    setModalVisible,
    selectedScale,
    handleOpenScaleDetails,
  } = useMyScales()

  if (isLoadingError) {
    return (
      <div className="grid justify-items-center gap-3 py-12">
        <p>Não foi possível carregar sua agenda.</p>
        <Button onClick={() => refetch()}>Tentar novamente</Button>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex min-h-full flex-col items-center justify-center gap-2">
        <Loader2 className="size-8 animate-spin text-primary" />
        <p className="text-muted-foreground">Carregando...</p>
      </div>
    )
  }

  return (
    <div>
      <div className="border-b border-border bg-card px-6 py-7">
        <h1 className="text-xl font-bold">Minhas Escalas</h1>
      </div>

      <div className="p-4">
        {scales.length > 0 ? (
          <>
            <p className="mb-4 font-medium text-muted-foreground">
              {scales.length} escala{scales.length > 1 ? "s" : ""} agendada
              {scales.length > 1 ? "s" : ""}
            </p>
            <div className="flex flex-col gap-3">
              {scales.map((scale) => (
                <ScaleCard key={scale.id} scale={scale} onClick={() => handleOpenScaleDetails(scale)} />
              ))}
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="mb-4 flex size-20 items-center justify-center rounded-full bg-muted">
              <Calendar className="size-8 text-muted-foreground" />
            </div>
            <p className="mb-2 text-lg font-bold">Nenhuma escala agendada</p>
            <p className="text-sm text-muted-foreground">
              Você não tem escalas agendadas para os próximos dias.
            </p>
          </div>
        )}
      </div>

      <TeamModal visible={modalVisible} scale={selectedScale} onClose={() => setModalVisible(false)} />
    </div>
  )
}

function ScaleCard({ scale, onClick }: { scale: Scale; onClick: () => void }) {
  const date = parseISO(scale.schedule_date)
  const day = format(date, "d")
  const month = format(date, "MMM", { locale: ptBR }).toUpperCase()
  const weekday = format(date, "EEEE", { locale: ptBR })
  const serviceName = scale.service_days?.name

  return (
    <button
      onClick={onClick}
      className="flex items-center rounded-xl border border-border bg-card p-4 text-left shadow-sm transition-colors hover:bg-muted/50"
    >
      <div className="mr-4 min-w-[60px] rounded-lg bg-primary/10 p-3 text-center">
        <p className="text-2xl font-bold text-primary">{day}</p>
        <p className="text-xs font-semibold text-primary/80">{month}</p>
      </div>

      <div className="flex-1">
        <p className="mb-1 text-lg font-bold">
          {scale.department_functions?.name || "Função não definida"}
        </p>
        <div className="mb-1 flex items-center gap-1 text-sm text-muted-foreground">
          <MapPin className="size-3.5" />
          {scale.departments?.name || "Departamento"}
        </div>
        <p className="text-xs capitalize text-muted-foreground">
          {weekday} {serviceName ? `• ${serviceName}` : ""}
        </p>
      </div>
    </button>
  )
}
