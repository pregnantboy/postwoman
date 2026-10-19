import type * as React from "react"
import { Loader2Icon } from "lucide-react"
import { cn } from "@/lib/utils"

// Busy spinner (§1): the only animation, and only under prefers-reduced-motion: no-preference.
function Spinner({ className, ...props }: React.ComponentProps<"svg">) {
  return <Loader2Icon aria-hidden="true" className={cn("size-[18px] motion-safe:animate-spin", className)} {...props} />
}

export { Spinner }
