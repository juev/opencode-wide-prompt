import { Plugin } from "@opencode/plugin/tui"
import { CliRenderEvents } from "@opentui/core"
import { createEffect, onCleanup, Show } from "solid-js"
import { parseOptions } from "./options"
import { HomePromptController } from "./prompt"

function sessionLabel(context: Plugin.Context, sessionID?: string) {
  if (!sessionID || context.data.session.status(sessionID) !== "running") return
  const location = context.data.session.get(sessionID)?.location
  if (!location) return

  const path = context.ui.format.path(location.directory)
  const branch = context.data.location.vcs.info(location)?.branch.current
  return branch ? `${path}:${branch}` : path
}

export default Plugin.define({
  id: "opencode-wide-prompt",
  setup(context) {
    const options = parseOptions(context.options)
    const controller = new HomePromptController(options)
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

    const unregisterHomeFooter = options.hideHomeFooter
      ? context.ui.slot({
          replace: "home.footer",
          // Match the bottom margin below the session prompt.
          render: () => <box height={1} />,
        })
      : undefined

    const unregisterDirectory = options.showSessionDirectory
      ? context.ui.slot({
          prepend: "prompt.footer.status",
          render: (props) => (
            <Show when={sessionLabel(context, props.sessionID)}>
              {(label: () => string) => (
                <text fg={context.theme.text.muted} wrapMode="none" truncate>
                  {label()}
                </text>
              )}
            </Show>
          ),
        })
      : undefined

    reconcile()
    return () => {
      context.renderer.off(CliRenderEvents.FRAME, reconcile)
      context.renderer.off(CliRenderEvents.RESIZE, reconcile)
      unregister()
      unregisterHomeFooter?.()
      unregisterDirectory?.()
      controller.restore()
    }
  },
})
