import { Yoga, type Renderable, type TextareaRenderable } from "@opentui/core"
import type { Options } from "./options"

type Value = ReturnType<Renderable["getMaxWidth"]>
type Width = Options["width"]

interface Target {
  readonly container: Renderable
  readonly textarea: TextareaRenderable
}

interface Original {
  width: Value
  minHeight: Value
  maxHeight: Value
}

interface Applied {
  readonly width: Width
  readonly minHeight: number
  readonly maxHeight: number
}

const HOME_CHROME_ROWS = 13

export function layoutForHeight(options: Options, terminalHeight: number) {
  const available = terminalHeight - HOME_CHROME_ROWS
  const maxHeight = Math.max(1, Math.min(Math.floor(terminalHeight * options.maxHeightPercent / 100), available))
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
      }
      this.original = original
    }

    const height = layoutForHeight(this.options, terminalHeight)
    const applied: Applied = { width: this.options.width, ...height }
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

    if (!sameWidth(target.container.getMaxWidth(), applied.width)) {
      target.container.maxWidth = applied.width
    }
    if (!sameHeight(target.textarea.getMinHeight(), applied.minHeight)) {
      target.textarea.minHeight = applied.minHeight
    }
    if (!sameHeight(target.textarea.getMaxHeight(), applied.maxHeight)) {
      target.textarea.maxHeight = applied.maxHeight
    }
    this.applied = applied
  }

  restore(): void {
    const { target, original } = this
    this.target = undefined
    this.original = undefined
    this.applied = undefined
    if (!target || !original || target.container.isDestroyed || target.textarea.isDestroyed) return

    target.container.maxWidth = styleValue(original.width)
    target.textarea.minHeight = styleValue(original.minHeight)
    target.textarea.maxHeight = styleValue(original.maxHeight)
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

function isInTree(root: Renderable, node: Renderable): boolean {
  let current: Renderable | null = node
  while (current) {
    if (current === root) return true
    current = current.parent
  }
  return false
}

function sameWidth(current: Value, expected: Width): boolean {
  if (typeof expected === "number") return current.unit === Yoga.Unit.Point && current.value === expected
  const percent = Number(expected.slice(0, -1))
  return current.unit === Yoga.Unit.Percent && current.value === percent
}

function sameHeight(current: Value, expected: number): boolean {
  return current.unit === Yoga.Unit.Point && current.value === expected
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
