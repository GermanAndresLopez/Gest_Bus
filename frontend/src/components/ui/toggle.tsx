"use client"

import * as React from "react"
import * as TogglePrimitive from "@radix-ui/react-toggle"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/* Segmentado (HIG › Segmented controls): pastilla blanca sobre fondo gris. `tile` es una opción tipo ficha, con borde. */
const toggleVariants = cva(
  "inline-flex items-center justify-center gap-2 text-sm font-semibold transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "rounded-full text-muted-foreground hover:text-foreground data-[state=on]:bg-[hsl(var(--segmento-activo))] data-[state=on]:text-foreground data-[state=on]:shadow-s1",
        outline: "rounded-full text-muted-foreground hover:text-foreground data-[state=on]:bg-[hsl(var(--segmento-activo))] data-[state=on]:text-foreground data-[state=on]:shadow-s1",
        tile: "rounded-xl border border-input bg-background hover:bg-secondary data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary",
      },
      size: {
        default: "h-8 px-4",
        sm: "h-7 px-3 text-xs",
        lg: "h-10 px-5",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

const Toggle = React.forwardRef<
  React.ElementRef<typeof TogglePrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof TogglePrimitive.Root> &
    VariantProps<typeof toggleVariants>
>(({ className, variant, size, ...props }, ref) => (
  <TogglePrimitive.Root
    ref={ref}
    className={cn(toggleVariants({ variant, size, className }))}
    {...props}
  />
))

Toggle.displayName = TogglePrimitive.Root.displayName

export { Toggle, toggleVariants }
