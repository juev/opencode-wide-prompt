import { Plugin } from "@opencode/plugin/tui"
import { CliRenderEvents } from "@opentui/core"
import { createEffect, onCleanup } from "solid-js"
import { parseOptions } from "./options"
import { HomePromptController } from "./prompt"

export default Plugin.define({
  id: "opencode-wide-prompt",
  setup(context) {
    const controller = new HomePromptController(parseOptions(context.options))
    const reconcile = () => {
      controller.reconcile(
        context.renderer.root,
        context.renderer.height,
        context.ui.router.current().type === "home",
      )
    }

    context.renderer.on(CliRenderEvents.FRAME, reconcile)
    context.renderer.on(CliRenderEvents.RESIZE, reconcile)

    const unregister = context.ui.slot({
      append: "app",
      render: () => {
        createEffect(() => {
          context.ui.router.current()
          reconcile()
        })
        onCleanup(() => controller.restore())
        return null
      },
    })

    reconcile()
    return () => {
      context.renderer.off(CliRenderEvents.FRAME, reconcile)
      context.renderer.off(CliRenderEvents.RESIZE, reconcile)
      unregister()
      controller.restore()
    }
  },
})
