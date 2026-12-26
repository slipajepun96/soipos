import * as React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"

import { cn } from "@/lib/utils"
import { t } from '@/lib/i18n'

const Dialog = DialogPrimitive.Root

const DialogTrigger = DialogPrimitive.Trigger

const DialogPortal = DialogPrimitive.Portal

const DialogClose = DialogPrimitive.Close

const DialogOverlay = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      "fixed inset-0 z-50 bg-black/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props} />
))
DialogOverlay.displayName = DialogPrimitive.Overlay.displayName

// A tap on a message (toast) belongs to the message: it must not close the dialog under it.
const isToast = (event) => event.detail.originalEvent.target?.closest?.('[data-sonner-toaster]')

// On phones a dialog is a drawer: it comes up from the bottom edge, as wide as the screen.
const DRAWER = "max-sm:inset-x-0 max-sm:bottom-[var(--keyboard,0px)] max-sm:left-0 max-sm:top-auto max-sm:max-h-[calc(92dvh-var(--keyboard,0px))] max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:overflow-y-auto max-sm:overscroll-contain max-sm:rounded-b-none max-sm:rounded-t-[10px] max-sm:border-x-0 max-sm:border-b-0 max-sm:pb-[calc(1.5rem+var(--ion-safe-area-bottom,0px))] max-sm:duration-300 max-sm:data-[state=closed]:fade-out-100 max-sm:data-[state=open]:fade-in-100 max-sm:data-[state=closed]:zoom-out-100 max-sm:data-[state=open]:zoom-in-100 max-sm:data-[state=closed]:slide-out-to-left-0 max-sm:data-[state=open]:slide-in-from-left-0 max-sm:data-[state=closed]:slide-out-to-bottom max-sm:data-[state=open]:slide-in-from-bottom"
const isDrawer = () => window.matchMedia("(max-width: 639px)").matches

/** Swiping the top of the drawer down closes it, like the X does. */
function swipeToClose(node, close) {
  let start = null
  let distance = 0
  const down = (event) => {
    const touch = event.touches[0]
    const onTop = touch.clientY - node.getBoundingClientRect().top < 72
    start = isDrawer() && event.touches.length === 1 && onTop && !event.target.closest("button, a, input, textarea, select")
      ? { y: touch.clientY, time: Date.now() } : null
    distance = 0
  }
  const move = (event) => {
    if (!start) return
    distance = Math.max(0, event.touches[0].clientY - start.y)
    if (distance === 0 && node.scrollTop > 0) return
    event.preventDefault()
    node.style.transition = "none"
    node.style.transform = `translateY(${distance}px)`
  }
  const up = (event) => {
    if (!start) return
    const fast = distance > 30 && distance / (Date.now() - start.time) > 0.5
    start = null
    if (event.type === "touchend" && (distance > 120 || fast)) close()
    // Back in place, unless it is closing (some dialogs stay open while saving).
    setTimeout(() => {
      if (node.dataset.state === "closed") return
      node.style.transition = "transform 200ms"
      node.style.transform = ""
    }, 50)
  }
  node.addEventListener("touchstart", down, { passive: true })
  node.addEventListener("touchmove", move, { passive: false })
  node.addEventListener("touchend", up)
  node.addEventListener("touchcancel", up)
  return () => {
    node.removeEventListener("touchstart", down)
    node.removeEventListener("touchmove", move)
    node.removeEventListener("touchend", up)
    node.removeEventListener("touchcancel", up)
  }
}

/** The phone's keyboard lies over the bottom of the page: the drawer stands on top of it. */
function stayAboveKeyboard(node) {
  const viewport = window.visualViewport
  if (!viewport) return undefined
  const place = () => {
    const covered = isDrawer() && viewport.scale < 1.05 ? Math.round(window.innerHeight - viewport.height - viewport.offsetTop) : 0
    const keyboard = `${covered > 60 ? covered : 0}px`
    if (node.style.getPropertyValue("--keyboard") === keyboard) return
    node.style.setProperty("--keyboard", keyboard)
    if (covered > 60 && node.contains(document.activeElement)) document.activeElement.scrollIntoView({ block: "nearest" })
  }
  place()
  viewport.addEventListener("resize", place)
  viewport.addEventListener("scroll", place)
  return () => {
    viewport.removeEventListener("resize", place)
    viewport.removeEventListener("scroll", place)
  }
}

// hideClose: leave out the corner X (when the content has its own close button).
const DialogContent = React.forwardRef(({ className, children, hideClose = false, onPointerDownOutside, ...props }, ref) => {
  const closeRef = React.useRef(null)
  const cleanUp = React.useRef(null)
  const setNode = React.useCallback((node) => {
    cleanUp.current?.()
    cleanUp.current = null
    if (node) {
      const stops = [swipeToClose(node, () => closeRef.current?.click()), stayAboveKeyboard(node)]
      cleanUp.current = () => stops.forEach((stop) => stop?.())
    }
    if (typeof ref === "function") ref(node)
    else if (ref) ref.current = node
  }, [ref])

  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        ref={setNode}
        className={cn(
          "fixed left-[50%] top-[50%] z-50 grid w-full max-w-lg translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%] rounded-lg",
          DRAWER,
          className
        )}
        onPointerDownOutside={(event) => {
          onPointerDownOutside?.(event)
          if (isToast(event)) event.preventDefault()
        }}
        {...props}>
        <div aria-hidden="true" className="absolute left-1/2 top-2 h-1.5 w-[100px] -translate-x-1/2 rounded-full bg-muted sm:hidden" />
        {children}
        <DialogPrimitive.Close ref={closeRef} hidden tabIndex={-1} aria-hidden="true" />
        {!hideClose && <DialogPrimitive.Close
          className="absolute right-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-accent data-[state=open]:text-muted-foreground">
          <X className="h-4 w-4" />
          <span className="sr-only">{t('Close')}</span>
        </DialogPrimitive.Close>}
      </DialogPrimitive.Content>
    </DialogPortal>
  )
})
DialogContent.displayName = DialogPrimitive.Content.displayName

const DialogHeader = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col space-y-1.5 text-left", className)}
    {...props} />
)
DialogHeader.displayName = "DialogHeader"

const DialogFooter = ({
  className,
  ...props
}) => (
  <div
    className={cn("flex flex-col-reverse gap-2 sm:flex-row sm:justify-end sm:gap-0 sm:space-x-2", className)}
    {...props} />
)
DialogFooter.displayName = "DialogFooter"

const DialogTitle = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold leading-none tracking-tight", className)}
    {...props} />
))
DialogTitle.displayName = DialogPrimitive.Title.displayName

const DialogDescription = React.forwardRef(({ className, ...props }, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props} />
))
DialogDescription.displayName = DialogPrimitive.Description.displayName

export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogTrigger,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
}
