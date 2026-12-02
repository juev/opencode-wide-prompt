import { afterEach, describe, expect, test } from "bun:test"
import { BoxRenderable, TextareaRenderable, Yoga, type CliRenderer, type Renderable } from "@opentui/core"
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

function homeTree(instance: CliRenderer, maxHeight = 13) {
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
  instance.root.add(container)
  return { container, textarea }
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
