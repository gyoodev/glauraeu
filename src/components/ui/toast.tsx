"use client"

import * as React from "react"
import * as ToastPrimitives from "@radix-ui/react-toast"
import { cva, type VariantProps } from "class-variance-authority"
import { X, CheckCircle2, AlertTriangle, Info, XCircle } from "lucide-react"

import { cn } from "@/lib/utils"

const ToastProvider = ToastPrimitives.Provider

const ToastViewport = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Viewport>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Viewport>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Viewport
    ref={ref}
    className={cn(
      "fixed bottom-4 right-4 z-[100] flex max-h-screen w-full max-w-[380px] flex-col gap-2 p-0",
      className
    )}
    {...props}
  />
))
ToastViewport.displayName = ToastPrimitives.Viewport.displayName

const toastVariants = cva(
  [
    "group pointer-events-auto relative flex w-full items-start gap-3 overflow-hidden rounded-2xl p-4 shadow-2xl",
    "border backdrop-blur-xl transition-all duration-300",
    "data-[state=open]:animate-in data-[state=closed]:animate-out",
    "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
    "data-[state=closed]:slide-out-to-right-full data-[state=open]:slide-in-from-right-full",
    "data-[swipe=cancel]:translate-x-0 data-[swipe=end]:translate-x-[var(--radix-toast-swipe-end-x)]",
    "data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[swipe=move]:transition-none",
  ].join(" "),
  {
    variants: {
      variant: {
        default:
          "bg-white/90 dark:bg-zinc-900/90 border-zinc-200/60 dark:border-zinc-700/60 text-zinc-900 dark:text-zinc-50",
        destructive:
          "bg-red-50/95 dark:bg-red-950/90 border-red-200/60 dark:border-red-800/60 text-red-900 dark:text-red-100",
        success:
          "bg-emerald-50/95 dark:bg-emerald-950/90 border-emerald-200/60 dark:border-emerald-800/60 text-emerald-900 dark:text-emerald-100",
        info:
          "bg-blue-50/95 dark:bg-blue-950/90 border-blue-200/60 dark:border-blue-800/60 text-blue-900 dark:text-blue-100",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

const iconMap = {
  default: { Icon: Info, className: "text-zinc-500 dark:text-zinc-400" },
  destructive: { Icon: XCircle, className: "text-red-500 dark:text-red-400" },
  success: { Icon: CheckCircle2, className: "text-emerald-500 dark:text-emerald-400" },
  info: { Icon: Info, className: "text-blue-500 dark:text-blue-400" },
}

const progressBarColor = {
  default: "bg-zinc-400/50 dark:bg-zinc-500/50",
  destructive: "bg-red-400/70 dark:bg-red-500/70",
  success: "bg-emerald-400/70 dark:bg-emerald-500/70",
  info: "bg-blue-400/70 dark:bg-blue-500/70",
}

const Toast = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Root> &
    VariantProps<typeof toastVariants>
>(({ className, variant = "default", children, ...props }, ref) => {
  const v = variant ?? "default"
  const { Icon, className: iconClass } = iconMap[v]
  const barColor = progressBarColor[v]

  return (
    <ToastPrimitives.Root
      ref={ref}
      className={cn(toastVariants({ variant }), className)}
      {...props}
    >
      {/* Icon */}
      <div className="mt-0.5 flex-shrink-0">
        <Icon className={cn("h-5 w-5", iconClass)} />
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        {children}
      </div>

      {/* Close button */}
      <ToastPrimitives.Close
        className={cn(
          "flex-shrink-0 rounded-lg p-1 opacity-0 transition-all",
          "hover:bg-black/10 dark:hover:bg-white/10",
          "focus:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring",
          "group-hover:opacity-100",
          "text-current/50 hover:text-current"
        )}
        toast-close=""
      >
        <X className="h-3.5 w-3.5" />
      </ToastPrimitives.Close>

      {/* Animated progress bar */}
      <div className="absolute bottom-0 left-0 right-0 h-0.5 overflow-hidden rounded-b-2xl bg-black/5 dark:bg-white/5">
        <div
          className={cn("h-full w-full origin-left animate-toast-progress", barColor)}
          style={{ animationDuration: "2s", animationTimingFunction: "linear", animationFillMode: "forwards" }}
        />
      </div>
    </ToastPrimitives.Root>
  )
})
Toast.displayName = ToastPrimitives.Root.displayName

const ToastAction = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Action>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Action>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Action
    ref={ref}
    className={cn(
      "inline-flex h-7 shrink-0 items-center justify-center rounded-lg border bg-transparent px-3 text-xs font-medium",
      "ring-offset-background transition-colors hover:bg-black/10 dark:hover:bg-white/10",
      "focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
      "disabled:pointer-events-none disabled:opacity-50",
      className
    )}
    {...props}
  />
))
ToastAction.displayName = ToastPrimitives.Action.displayName

const ToastClose = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Close>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Close>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Close
    ref={ref}
    className={cn(
      "rounded-lg p-1 opacity-0 transition-opacity hover:bg-black/10 dark:hover:bg-white/10",
      "focus:opacity-100 focus:outline-none group-hover:opacity-100",
      className
    )}
    toast-close=""
    {...props}
  >
    <X className="h-3.5 w-3.5" />
  </ToastPrimitives.Close>
))
ToastClose.displayName = ToastPrimitives.Close.displayName

const ToastTitle = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Title>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Title>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Title
    ref={ref}
    className={cn("text-sm font-semibold leading-tight", className)}
    {...props}
  />
))
ToastTitle.displayName = ToastPrimitives.Title.displayName

const ToastDescription = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Description>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Description>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Description
    ref={ref}
    className={cn("mt-0.5 text-xs leading-relaxed opacity-80", className)}
    {...props}
  />
))
ToastDescription.displayName = ToastPrimitives.Description.displayName

type ToastProps = React.ComponentPropsWithoutRef<typeof Toast>
type ToastActionElement = React.ReactElement<typeof ToastAction>

export {
  type ToastProps,
  type ToastActionElement,
  ToastProvider,
  ToastViewport,
  Toast,
  ToastTitle,
  ToastDescription,
  ToastClose,
  ToastAction,
}
