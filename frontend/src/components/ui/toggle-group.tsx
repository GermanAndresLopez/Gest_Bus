"use client"

import * as React from "react"
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"
import { type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"
import { useIndicador } from "@/lib/useIndicador"
import { toggleVariants } from "@/components/ui/toggle"

const ToggleGroupContext = React.createContext<
  VariantProps<typeof toggleVariants>
>({
  size: "default",
  variant: "default",
})

const ToggleGroup = React.forwardRef<
  React.ElementRef<typeof ToggleGroupPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root> &
    VariantProps<typeof toggleVariants>
>(({ className, variant, size, children, ...props }, ref) => {
  const interno = React.useRef<HTMLDivElement>(null)
  React.useImperativeHandle(ref, () => interno.current as HTMLDivElement)
  const segmentado = variant !== "tile"
  const { pos, animar } = useIndicador(interno, '[data-state="on"]')
  return (
    <ToggleGroupPrimitive.Root
      ref={interno}
      className={cn(
        segmentado ? "relative inline-flex items-center gap-0.5 rounded-full bg-secondary p-1" : "flex items-center justify-center gap-2",
        className
      )}
      {...props}
    >
      {segmentado && pos && <span aria-hidden className={cn("pointer-events-none absolute inset-y-1 rounded-full bg-[hsl(var(--segmento-activo))] shadow-s1", animar && "transition-[left,width] duration-300 ease-[var(--ease-sheet)]")} style={{ left: pos.left, width: pos.width }} />}
      <ToggleGroupContext.Provider value={{ variant, size }}>
        {children}
      </ToggleGroupContext.Provider>
    </ToggleGroupPrimitive.Root>
  )
})

ToggleGroup.displayName = ToggleGroupPrimitive.Root.displayName

const ToggleGroupItem = React.forwardRef<
  React.ElementRef<typeof ToggleGroupPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Item> &
    VariantProps<typeof toggleVariants>
>(({ className, children, variant, size, ...props }, ref) => {
  const context = React.useContext(ToggleGroupContext)

  return (
    <ToggleGroupPrimitive.Item
      ref={ref}
      className={cn(
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        className
      )}
      {...props}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  )
})

ToggleGroupItem.displayName = ToggleGroupPrimitive.Item.displayName

export { ToggleGroup, ToggleGroupItem }
