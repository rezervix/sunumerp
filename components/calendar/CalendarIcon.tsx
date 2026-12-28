"use client"

import React from "react"
import {
  Briefcase,
  Building2,
  Calendar,
  Flag,
  GraduationCap,
  Lock,
  Star,
  Truck,
  Users,
  Video,
  Wallet,
  Wrench,
} from "lucide-react"
import type { CalendarColorKey, CalendarIconKey } from "@/lib/calendar/pure/types"
import { getCalendarColorToken } from "@/lib/calendar/pure/palette"

export function CalendarCategoryIcon({
  icon,
  className = "h-3.5 w-3.5",
}: {
  icon?: CalendarIconKey | string | null
  className?: string
}) {
  switch (icon) {
    case "users":
      return <Users className={className} />
    case "briefcase":
      return <Briefcase className={className} />
    case "truck":
      return <Truck className={className} />
    case "wrench":
      return <Wrench className={className} />
    case "wallet":
      return <Wallet className={className} />
    case "graduation-cap":
      return <GraduationCap className={className} />
    case "video":
      return <Video className={className} />
    case "lock":
      return <Lock className={className} />
    case "star":
      return <Star className={className} />
    case "building":
      return <Building2 className={className} />
    case "flag":
      return <Flag className={className} />
    default:
      return <Calendar className={className} />
  }
}

export function getEventCardStyles(colorKey?: CalendarColorKey | string | null): React.CSSProperties {
  const token = getCalendarColorToken(colorKey)
  return {
    backgroundColor: token.softCss,
    borderColor: token.borderCss,
    borderLeftColor: token.accentCss,
    color: token.textCss,
  }
}

export function getDotStyle(colorKey?: CalendarColorKey | string | null): React.CSSProperties {
  const token = getCalendarColorToken(colorKey)
  return {
    backgroundColor: token.accentCss,
  }
}
