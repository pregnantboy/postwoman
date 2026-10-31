import * as React from "react"
import { cn } from "@/lib/utils"

// Card paper (DESIGN.md Elevation level 1): card fill, 1 px rule, 6 px radius; a rule or a shadow, never both.
function Card({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="card" className={cn("rounded-lg border border-border bg-card text-card-foreground", className)} {...props} />
}

export { Card }
