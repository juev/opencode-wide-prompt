export interface Options {
  readonly width: number | `${number}%`
  readonly minHeight: number
  readonly maxHeightPercent: number
  readonly position: "center" | "bottom"
  readonly hideLogo: boolean
  readonly hideHomeFooter: boolean
  readonly showSessionDirectory: boolean
}

const defaults: Options = {
  width: "100%",
  minHeight: 8,
  maxHeightPercent: 65,
  position: "center",
  hideLogo: false,
  hideHomeFooter: false,
  showSessionDirectory: false,
}

export function parseOptions(input: unknown): Options {
  if (input === undefined) return defaults
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new TypeError("opencode-wide-prompt options must be an object")
  }

  const raw = input as Record<string, unknown>
  for (const key of Object.keys(raw)) {
    if (!(key in defaults)) throw new TypeError(`Unknown opencode-wide-prompt option: ${key}`)
  }

  const width = raw.width ?? defaults.width
  const minHeight = raw.minHeight ?? defaults.minHeight
  const maxHeightPercent = raw.maxHeightPercent ?? defaults.maxHeightPercent
  const position = raw.position ?? defaults.position
  const hideLogo = raw.hideLogo ?? defaults.hideLogo
  const hideHomeFooter = raw.hideHomeFooter ?? defaults.hideHomeFooter
  const showSessionDirectory = raw.showSessionDirectory ?? defaults.showSessionDirectory

  if (!validWidth(width)) throw new TypeError("width must be a positive number or a percentage from 0 to 100")
  if (!Number.isInteger(minHeight) || (minHeight as number) < 1) {
    throw new TypeError("minHeight must be a positive integer")
  }
  if (typeof maxHeightPercent !== "number" || !Number.isFinite(maxHeightPercent) || maxHeightPercent <= 0 || maxHeightPercent > 100) {
    throw new TypeError("maxHeightPercent must be a number greater than 0 and at most 100")
  }
  if (position !== "center" && position !== "bottom") {
    throw new TypeError('position must be "center" or "bottom"')
  }
  if (typeof hideLogo !== "boolean") throw new TypeError("hideLogo must be a boolean")
  if (typeof hideHomeFooter !== "boolean") throw new TypeError("hideHomeFooter must be a boolean")
  if (typeof showSessionDirectory !== "boolean") throw new TypeError("showSessionDirectory must be a boolean")

  return { width, minHeight: minHeight as number, maxHeightPercent, position, hideLogo, hideHomeFooter, showSessionDirectory }
}

function validWidth(value: unknown): value is Options["width"] {
  if (typeof value === "number") return Number.isFinite(value) && value > 0
  if (typeof value !== "string") return false
  const match = /^(\d+(?:\.\d+)?)%$/.exec(value)
  if (!match) return false
  const percent = Number(match[1])
  return percent > 0 && percent <= 100
}
