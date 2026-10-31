import type * as React from "react"
import { cn } from "@/lib/utils"

// Skeleton (§7): paper-deep fill, no shimmer (§1 motion: the spinner is the only animation).
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="skeleton" className={cn("rounded-sm bg-border", className)} {...props} />
}

export { Skeleton }
