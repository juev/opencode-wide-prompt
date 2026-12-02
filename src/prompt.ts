import { Yoga, type Renderable, type TextareaRenderable } from "@opentui/core"
import type { Options } from "./options"

type Value = ReturnType<Renderable["getMaxWidth"]>
type Width = Options["width"]
type Edge = number | "auto" | `${number}%` | undefined

interface Target {
  readonly container: Renderable
  readonly textarea: TextareaRenderable
}

interface Original {
  width: Value
  minHeight: Value
  maxHeight: Value
  widthStyle: Value
  position: Yoga.PositionType
  left: Edge
  right: Edge
  bottom: Edge
  logo: Renderable | undefined
  logoVisible: boolean | undefined
}

interface Applied {
  readonly width: Width
  readonly minHeight: number
  readonly maxHeight: number
  readonly widthStyle: "auto" | undefined
  readonly position: Options["position"]
  readonly hideLogo: boolean
  readonly left: number | undefined
  readonly right: number | undefined
  readonly bottom: number | undefined
}

const HOME_CHROME_ROWS = 13

export function layoutForHeight(options: Options, terminalHeight: number, availableRows = terminalHeight - HOME_CHROME_ROWS) {
  const maxHeight = Math.max(1, Math.min(Math.floor(terminalHeight * options.maxHeightPercent / 100), availableRows))
  return { minHeight: Math.min(options.minHeight, maxHeight), maxHeight }
}

export class HomePromptController {
  private target: Target | undefined
  private original: Original | undefined
  private applied: Applied | undefined

  constructor(private readonly options: Options) {}

  reconcile(root: Renderable, terminalHeight: number, enabled: boolean): void {
    if (!enabled) return this.restore()

    const found = findHomePrompt(root)
    const current = this.target && isInTree(root, this.target.textarea) ? this.target : undefined
    const target = current && (!found || found.textarea === current.textarea) ? current : found
    if (!target || (current && found && found.textarea !== current.textarea)) return this.restore()

    let original = this.original
    if (this.target !== target || !original) {
      this.restore()
      this.target = target
      original = {
        width: target.container.getMaxWidth(),
        minHeight: target.textarea.getMinHeight(),
        maxHeight: target.textarea.getMaxHeight(),
        widthStyle: target.container.getWidth(),
        position: target.container.getPositionType(),
        left: target.container.left,
        right: target.container.right,
        bottom: target.container.bottom,
        logo: undefined,
        logoVisible: undefined,
      }
      this.original = original
    }

    const logo = findHomeLogo(target.container)
    if (original.logo !== logo) {
      this.restoreLogo(original)
      original.logo = logo
      original.logoVisible = logo?.visible
    }

    const height = layoutForHeight(
      this.options,
      terminalHeight,
      availableRows(target, logo, this.options, terminalHeight),
    )
    const bottom = this.options.position === "bottom"
    const placement = bottom ? horizontalPlacement(target.container.parent, this.options.width) : { left: 0, right: 0 }
    const applied: Applied = {
      width: this.options.width,
      ...height,
      widthStyle: bottom ? "auto" : undefined,
      position: this.options.position,
      hideLogo: this.options.hideLogo,
      left: bottom ? placement.left : undefined,
      right: bottom ? placement.right : undefined,
      bottom: bottom ? 0 : undefined,
    }
    const previous = this.applied

    if (!previous || !sameWidth(target.container.getMaxWidth(), previous.width)) {
      original.width = target.container.getMaxWidth()
    }
    if (!previous || !sameHeight(target.textarea.getMinHeight(), previous.minHeight)) {
      original.minHeight = target.textarea.getMinHeight()
    }
    if (!previous || !sameHeight(target.textarea.getMaxHeight(), previous.maxHeight)) {
      original.maxHeight = target.textarea.getMaxHeight()
    }
    if (!previous || !sameAutoStyle(target.container.getWidth(), previous.widthStyle)) {
      original.widthStyle = target.container.getWidth()
    }
    if (!previous || !samePosition(target.container.getPositionType(), previous.position)) {
      original.position = target.container.getPositionType()
    }
    if (!previous || !sameEdge(target.container.left, previous.left)) original.left = target.container.left
    if (!previous || !sameEdge(target.container.right, previous.right)) original.right = target.container.right
    if (!previous || !sameEdge(target.container.bottom, previous.bottom)) original.bottom = target.container.bottom
    if (logo && (!previous || logo.visible !== !previous.hideLogo)) original.logoVisible = logo.visible

    if (!sameWidth(target.container.getMaxWidth(), applied.width)) {
      target.container.maxWidth = applied.width
    }
    if (!sameHeight(target.textarea.getMinHeight(), applied.minHeight)) {
      target.textarea.minHeight = applied.minHeight
    }
    if (!sameHeight(target.textarea.getMaxHeight(), applied.maxHeight)) {
      target.textarea.maxHeight = applied.maxHeight
    }
    if (bottom) {
      if (target.container.getPositionType() !== Yoga.PositionType.Absolute) target.container.position = "absolute"
      if (!isAutoValue(target.container.getWidth())) target.container.width = undefined
      if (target.container.left !== applied.left) target.container.left = applied.left
      if (target.container.right !== applied.right) target.container.right = applied.right
      if (target.container.bottom !== applied.bottom) target.container.bottom = applied.bottom
    }
    if (logo && this.options.hideLogo && logo.visible) logo.visible = false
    this.applied = applied
  }

  restore(): void {
    const { target, original } = this
    this.target = undefined
    this.original = undefined
    this.applied = undefined
    if (!original) return

    this.restoreLogo(original)
    if (!target || target.container.isDestroyed || target.textarea.isDestroyed) return

    target.container.maxWidth = styleValue(original.width)
    target.textarea.minHeight = styleValue(original.minHeight)
    target.textarea.maxHeight = styleValue(original.maxHeight)
    target.container.width = styleValue(original.widthStyle)
    target.container.position = positionValue(original.position)
    target.container.left = original.left
    target.container.right = original.right
    target.container.bottom = original.bottom
  }

  private restoreLogo(original: Original): void {
    if (!original.logo || original.logo.isDestroyed || original.logoVisible === undefined) return
    original.logo.visible = original.logoVisible
  }
}

export function findHomePrompt(root: Renderable): Target | undefined {
  const matches: Target[] = []
  const pending = [root]

  while (pending.length > 0) {
    const node = pending.pop()!
    // Host class identities and constructor names are unreliable across plugin runtimes and minified builds.
    if (isTextarea(node)) {
      const container = homeContainer(node)
      if (container) matches.push({ container, textarea: node })
    }
    pending.push(...node.getChildren())
  }

  return matches.length === 1 ? matches[0] : undefined
}

function isTextarea(node: Renderable): node is TextareaRenderable {
  const candidate = node as unknown as Partial<TextareaRenderable>
  return (
    typeof candidate.plainText === "string" &&
    typeof candidate.setText === "function" &&
    typeof candidate.getSelection === "function" &&
    "extmarks" in candidate
  )
}

function homeContainer(textarea: TextareaRenderable): Renderable | undefined {
  let node = textarea.parent
  while (node) {
    const maxWidth = node.getMaxWidth()
    if (node.zIndex === 1000 && maxWidth.unit === Yoga.Unit.Point && maxWidth.value === 75) return node
    node = node.parent
  }
}

function findHomeLogo(container: Renderable): Renderable | undefined {
  const parent = container.parent
  if (!parent) return
  const siblings = parent.getChildren()
  const index = siblings.indexOf(container)
  for (let current = index - 1; current >= 0; current--) {
    if (textCount(siblings[current]) >= 3) return siblings[current]
  }
}

function textCount(node: Renderable, limit = 3): number {
  const candidate = node as unknown as { getTextChildren?: unknown }
  let count = typeof candidate.getTextChildren === "function" ? 1 : 0
  for (const child of node.getChildren()) {
    count += textCount(child, limit - count)
    if (count >= limit) return count
  }
  return count
}

function availableRows(target: Target, logo: Renderable | undefined, options: Options, terminalHeight: number): number {
  const fallback = terminalHeight - HOME_CHROME_ROWS
  if (options.position !== "bottom" || options.hideLogo || !logo) return fallback

  const home = target.container.parent
  if (!home) return fallback
  if (
    !Number.isFinite(home.height) ||
    !Number.isFinite(logo.y) ||
    !Number.isFinite(logo.height) ||
    !Number.isFinite(target.container.height) ||
    !Number.isFinite(target.textarea.height)
  ) {
    return fallback
  }

  const chrome = target.container.height - target.textarea.height
  if (chrome < 0) return fallback
  return Math.max(1, home.height - logo.y - logo.height - chrome - 1)
}

function isInTree(root: Renderable, node: Renderable): boolean {
  let current: Renderable | null = node
  while (current) {
    if (current === root) return true
    current = current.parent
  }
  return false
}

function horizontalPlacement(home: Renderable | null, width: Width): { left: number; right: number } {
  if (!home) return { left: 0, right: 0 }
  const left = paddingValue(home, Yoga.Edge.Left)
  const right = paddingValue(home, Yoga.Edge.Right)
  const available = home.width - left - right
  if (!Number.isFinite(available) || available <= 0) return { left, right }

  const desired =
    typeof width === "number"
      ? Math.min(width, available)
      : Math.max(1, Math.floor(available * Number(width.slice(0, -1)) / 100))
  const extra = Math.max(0, available - desired)
  return { left: left + Math.floor(extra / 2), right: right + Math.ceil(extra / 2) }
}

function paddingValue(node: Renderable, edge: Yoga.Edge): number {
  const direct = node.getPadding(edge)
  if (direct.unit === Yoga.Unit.Point) return direct.value
  const horizontal = node.getPadding(Yoga.Edge.Horizontal)
  if (horizontal.unit === Yoga.Unit.Point) return horizontal.value
  const all = node.getPadding(Yoga.Edge.All)
  return all.unit === Yoga.Unit.Point ? all.value : 0
}

function sameAutoStyle(current: Value, expected: "auto" | undefined): boolean {
  return expected === "auto" ? isAutoValue(current) : true
}

function isAutoValue(value: Value): boolean {
  return value.unit === Yoga.Unit.Auto || value.unit === Yoga.Unit.Undefined
}

function sameWidth(current: Value, expected: Width): boolean {
  if (typeof expected === "number") return current.unit === Yoga.Unit.Point && current.value === expected
  const percent = Number(expected.slice(0, -1))
  return current.unit === Yoga.Unit.Percent && current.value === percent
}

function sameHeight(current: Value, expected: number): boolean {
  return current.unit === Yoga.Unit.Point && current.value === expected
}

function samePosition(current: Yoga.PositionType, expected: Options["position"]): boolean {
  return current === (expected === "bottom" ? Yoga.PositionType.Absolute : Yoga.PositionType.Relative)
}

function sameEdge(current: Edge, expected: Edge): boolean {
  return current === expected
}

function styleValue(value: Value): number | `${number}%` | undefined {
  switch (value.unit) {
    case Yoga.Unit.Point:
      return value.value
    case Yoga.Unit.Percent:
      return `${value.value}%`
    case Yoga.Unit.Undefined:
    case Yoga.Unit.Auto:
      return undefined
  }
}

function positionValue(value: Yoga.PositionType): "relative" | "absolute" | undefined {
  switch (value) {
    case Yoga.PositionType.Relative:
      return "relative"
    case Yoga.PositionType.Absolute:
      return "absolute"
    case Yoga.PositionType.Static:
      return undefined
  }
}
