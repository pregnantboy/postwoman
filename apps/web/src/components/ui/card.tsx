import * as React from "react"
import { cn } from "@/lib/utils"

// Card (§7): card fill, rule border, 11 px radius. Borders do the work; no shadow by default.
function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card" className={cn("rounded-xl border border-border bg-card text-card-foreground", className)} {...props} />
}

export { Card }
