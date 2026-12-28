"use client"

import React from "react"
import { RecordContextPanel } from "@/components/notes-tasks/RecordContextPanel"
import { ProductionModuleReadinessView } from "../components/ProductionModuleReadinessView"

export default function UretimIsEmirleriPage() {
  return (
    <div className="space-y-6">
      <ProductionModuleReadinessView activeSlug="is-emirleri" />
      <RecordContextPanel recordType="work_order" compact />
    </div>
  )
}

