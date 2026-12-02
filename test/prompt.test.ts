import { afterEach, describe, expect, test } from "bun:test"
import { BoxRenderable, TextRenderable, TextareaRenderable, Yoga, type CliRenderer, type Renderable } from "@opentui/core"
import { createTestRenderer } from "@opentui/core/testing"
import { HomePromptController, layoutForHeight } from "../src/prompt"
import { parseOptions } from "../src/options"

let dispose: (() => Promise<void>) | undefined
let renderOnce: (() => Promise<void>) | undefined

afterEach(async () => {
  await dispose?.()
  dispose = undefined
  renderOnce = undefined
})

async function renderer(width = 120, height = 40): Promise<CliRenderer> {
  const setup = await createTestRenderer({ width, height })
  dispose = setup.dispose
  renderOnce = setup.renderOnce
  return setup.renderer
}

function homeTree(instance: CliRenderer, maxHeight = 13, parent: Renderable = instance.root) {
  const container = new BoxRenderable(instance, {
    width: "100%",
    maxWidth: 75,
    zIndex: 1000,
    paddingTop: 1,
  })
  const prompt = new BoxRenderable(instance, { width: "100%" })
  const textarea = new TextareaRenderable(instance, { width: "100%", minHeight: 1, maxHeight })
  prompt.add(textarea)
  container.add(prompt)
  parent.add(container)
  return { container, textarea }
}

function homeTreeWithLogo(instance: CliRenderer) {
  const home = new BoxRenderable(instance, { width: "100%", height: "100%", justifyContent: "center", paddingX: 2 })
  const logo = new BoxRenderable(instance, { height: 4 })
  for (let row = 0; row < 4; row++) {
    const line = new BoxRenderable(instance, {})
    for (let column = 0; column < 4; column++) {
      line.add(new TextRenderable(instance, { content: "x" }))
    }
    logo.add(line)
  }
  home.add(logo)
  instance.root.add(home)
  return { home, logo, ...homeTree(instance, 13, home) }
}

function point(value: ReturnType<Renderable["getMaxWidth"]>): number | undefined {
  return value.unit === Yoga.Unit.Point ? value.value : undefined
}

describe("layoutForHeight", () => {
  const options = parseOptions(undefined)

  test("computes rows from the terminal height", () => {
    expect(layoutForHeight(options, 40)).toEqual({ minHeight: 8, maxHeight: 26 })
  })

  test("reserves room for the home chrome on a short terminal", () => {
    expect(layoutForHeight(options, 24)).toEqual({ minHeight: 8, maxHeight: 11 })
    expect(layoutForHeight(options, 10)).toEqual({ minHeight: 1, maxHeight: 1 })
    expect(layoutForHeight(options, 1)).toEqual({ minHeight: 1, maxHeight: 1 })
  })
})

describe("HomePromptController", () => {
  test("widens only the home container and sizes its textarea", async () => {
    const instance = await renderer()
    const { container, textarea } = homeTree(instance)
    const controller = new HomePromptController(parseOptions(undefined))

    controller.reconcile(instance.root, instance.height, true)
    await renderOnce?.()

    expect(container.getMaxWidth()).toEqual({ unit: Yoga.Unit.Percent, value: 100 })
    expect(textarea.getMinHeight()).toEqual({ unit: Yoga.Unit.Point, value: 8 })
    expect(textarea.getMaxHeight()).toEqual({ unit: Yoga.Unit.Point, value: 26 })
    expect(container.getLayout().width).toBe(120)
    expect(textarea.getLayout().height).toBe(8)
  })

  test("keeps the default prompt position and logo visibility", async () => {
    const instance = await renderer()
    const { container, logo } = homeTreeWithLogo(instance)
    const controller = new HomePromptController(parseOptions(undefined))

    controller.reconcile(instance.root, instance.height, true)

    expect(container.getPositionType()).toBe(Yoga.PositionType.Relative)
    expect(logo.visible).toBe(true)
  })

  test("pins the prompt to the bottom above the home footer", async () => {
    const instance = await renderer()
    const { home, logo, container } = homeTreeWithLogo(instance)
    const controller = new HomePromptController(parseOptions({ position: "bottom" }))

    controller.reconcile(instance.root, instance.height, true)
    await renderOnce?.()

    expect(container.getPositionType()).toBe(Yoga.PositionType.Absolute)
    expect(container.left).toBe(2)
    expect(container.right).toBe(2)
    expect(container.bottom).toBe(0)
    expect(container.x).toBe(2)
    expect(container.x + container.width).toBe(home.width - 2)
    expect(container.y + container.height).toBe(home.height)
    expect(container.y).toBeGreaterThanOrEqual(logo.y + logo.height)
  })

  test("centers a bottom prompt narrower than the home area", async () => {
    const instance = await renderer()
    const { home, container } = homeTreeWithLogo(instance)
    const controller = new HomePromptController(parseOptions({ position: "bottom", width: "95%" }))

    controller.reconcile(instance.root, instance.height, true)
    await renderOnce?.()
    controller.reconcile(instance.root, instance.height, true)
    await renderOnce?.()

    const leftGap = container.x
    const rightGap = home.width - container.x - container.width
    expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(1)
    expect(leftGap).toBeGreaterThan(2)
  })

  test("limits a bottom prompt so it does not cover the logo", async () => {
    const instance = await renderer()
    const { logo, container, textarea } = homeTreeWithLogo(instance)
    const controller = new HomePromptController(parseOptions({ position: "bottom" }))

    controller.reconcile(instance.root, instance.height, true)
    await renderOnce?.()
    controller.reconcile(instance.root, instance.height, true)
    textarea.setText(Array.from({ length: 30 }, (_, index) => `line ${index + 1}`).join("\n"))
    controller.reconcile(instance.root, instance.height, true)
    await renderOnce?.()

    expect(point(textarea.getMaxHeight())).toBeLessThan(26)
    expect(container.y).toBeGreaterThanOrEqual(logo.y + logo.height)
  })

  test("hides and restores the logo when requested", async () => {
    const instance = await renderer()
    const { container, logo } = homeTreeWithLogo(instance)
    const controller = new HomePromptController(parseOptions({ hideLogo: true }))

    controller.reconcile(instance.root, instance.height, true)
    expect(logo.visible).toBe(false)

    controller.restore()
    expect(logo.visible).toBe(true)
    expect(container.getPositionType()).toBe(Yoga.PositionType.Relative)
  })

  test("restores the prompt position and edges", async () => {
    const instance = await renderer()
    const { container } = homeTreeWithLogo(instance)
    const controller = new HomePromptController(parseOptions({ position: "bottom" }))
    controller.reconcile(instance.root, instance.height, true)

    controller.restore()

    expect(container.getPositionType()).toBe(Yoga.PositionType.Relative)
    expect(container.left).toBeUndefined()
    expect(container.right).toBeUndefined()
    expect(container.bottom).toBeUndefined()
    expect(container.getWidth()).toEqual({ unit: Yoga.Unit.Percent, value: 100 })
    expect(container.getMargin(Yoga.Edge.Left).unit).toBe(Yoga.Unit.Undefined)
    expect(container.getMargin(Yoga.Edge.Right).unit).toBe(Yoga.Unit.Undefined)
  })

  test("finds a textarea when its constructor name is minified", async () => {
    const instance = await renderer()
    const { container, textarea } = homeTree(instance)
    Object.defineProperty(textarea, "constructor", { value: class Renamed {} })
    const controller = new HomePromptController(parseOptions(undefined))

    controller.reconcile(instance.root, instance.height, true)

    expect(point(container.getMaxWidth())).toBeUndefined()
    expect(point(textarea.getMinHeight())).toBe(8)
  })

  test("does not modify a session prompt or an unrelated textarea", async () => {
    const instance = await renderer()
    const { container, textarea } = homeTree(instance)
    const other = new TextareaRenderable(instance, { minHeight: 1, maxHeight: 6 })
    instance.root.add(other)
    const controller = new HomePromptController(parseOptions(undefined))

    controller.reconcile(instance.root, instance.height, false)
    expect(point(container.getMaxWidth())).toBe(75)
    expect(point(textarea.getMinHeight())).toBe(1)

    controller.reconcile(instance.root, instance.height, true)
    expect(point(other.getMinHeight())).toBe(1)
    expect(point(other.getMaxHeight())).toBe(6)
  })

  test("refuses an ambiguous tree and restores a previously modified prompt", async () => {
    const instance = await renderer()
    const first = homeTree(instance)
    const controller = new HomePromptController(parseOptions(undefined))
    controller.reconcile(instance.root, instance.height, true)

    const second = homeTree(instance)
    controller.reconcile(instance.root, instance.height, true)

    expect(point(first.container.getMaxWidth())).toBe(75)
    expect(point(first.textarea.getMinHeight())).toBe(1)
    expect(point(second.container.getMaxWidth())).toBe(75)
    expect(point(second.textarea.getMinHeight())).toBe(1)
  })

  test("restores original values when disabled", async () => {
    const instance = await renderer()
    const { container, textarea } = homeTree(instance, 14)
    const controller = new HomePromptController(parseOptions(undefined))
    controller.reconcile(instance.root, instance.height, true)

    controller.reconcile(instance.root, instance.height, false)

    expect(point(container.getMaxWidth())).toBe(75)
    expect(point(textarea.getMinHeight())).toBe(1)
    expect(point(textarea.getMaxHeight())).toBe(14)
  })

  test("reapplies after the host resets a reactive value", async () => {
    const instance = await renderer()
    const { container, textarea } = homeTree(instance)
    const controller = new HomePromptController(parseOptions(undefined))
    controller.reconcile(instance.root, instance.height, true)

    container.maxWidth = 75
    textarea.maxHeight = 20
    controller.reconcile(instance.root, instance.height, true)

    expect(container.getMaxWidth()).toEqual({ unit: Yoga.Unit.Percent, value: 100 })
    expect(point(textarea.getMaxHeight())).toBe(26)

    controller.restore()
    expect(point(container.getMaxWidth())).toBe(75)
    expect(point(textarea.getMaxHeight())).toBe(20)
  })

  test("uses the latest terminal height after resize", async () => {
    const instance = await renderer(120, 40)
    const { textarea } = homeTree(instance)
    const controller = new HomePromptController(parseOptions(undefined))
    controller.reconcile(instance.root, instance.height, true)

    instance.resize(120, 20)
    controller.reconcile(instance.root, instance.height, true)
    await renderOnce?.()

    expect(point(textarea.getMaxHeight())).toBe(7)
    expect(textarea.getLayout().height).toBe(7)
  })
})
