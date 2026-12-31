"use client"

import { useContext, useState } from "react"
import { useQuery } from "@tanstack/react-query"
import { scalesQuery, TabUser } from "@/components/nav/tab-queries"
import type { Scale } from "@/types/my-scales"

export function useMyScales() {
  const { data: scales = [], isPending: loading, isLoadingError, refetch } = useQuery(scalesQuery(useContext(TabUser)))
  const [modalVisible, setModalVisible] = useState(false)
  const [selectedScale, setSelectedScale] = useState<Scale | null>(null)

  const handleOpenScaleDetails = (scale: Scale) => {
    setSelectedScale(scale)
    setModalVisible(true)
  }

  return {
    scales,
    loading,
    isLoadingError,
    refetch,
    modalVisible,
    setModalVisible,
    selectedScale,
    handleOpenScaleDetails,
  }
}
