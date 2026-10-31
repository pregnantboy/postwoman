import * as React from "react"
import { Label as LabelPrimitive } from "radix-ui"
import { cn } from "@/lib/utils"

// Field label (DESIGN.md Inputs): 16/600, above the field.
function Label({ className, ...props }: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return <LabelPrimitive.Root data-slot="label" className={cn("block text-base font-semibold", className)} {...props} />
}

export { Label }
