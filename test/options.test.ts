import { describe, expect, test } from "bun:test"
import { parseOptions } from "../src/options"

describe("parseOptions", () => {
  test("uses the requested defaults", () => {
    expect(parseOptions(undefined)).toEqual({
      width: "100%",
      minHeight: 8,
      maxHeightPercent: 65,
      position: "center",
      hideLogo: false,
      hideHomeFooter: false,
      showSessionDirectory: false,
    })
  })

  test("accepts valid overrides", () => {
    const options = { width: 90, minHeight: 4, maxHeightPercent: 50, position: "bottom", hideLogo: true }
    expect(parseOptions({ ...options, hideHomeFooter: true, showSessionDirectory: true })).toEqual({
      width: 90,
      minHeight: 4,
      maxHeightPercent: 50,
      position: "bottom",
      hideLogo: true,
      hideHomeFooter: true,
      showSessionDirectory: true,
    })
    expect(parseOptions({ width: "72.5%" })).toEqual({
      width: "72.5%",
      minHeight: 8,
      maxHeightPercent: 65,
      position: "center",
      hideLogo: false,
      hideHomeFooter: false,
      showSessionDirectory: false,
    })
  })

  test.each([
    [{ width: 0 }, "width"],
    [{ width: "0%" }, "width"],
    [{ width: "101%" }, "width"],
    [{ width: "wide" }, "width"],
    [{ minHeight: 0 }, "minHeight"],
    [{ minHeight: 1.5 }, "minHeight"],
    [{ maxHeightPercent: 0 }, "maxHeightPercent"],
    [{ maxHeightPercent: 101 }, "maxHeightPercent"],
    [{ position: "top" }, "position"],
    [{ hideLogo: "yes" }, "hideLogo"],
    [{ hideHomeFooter: "false" }, "hideHomeFooter"],
    [{ showSessionDirectory: "false" }, "showSessionDirectory"],
    [{ unknown: true }, "unknown"],
  ])("rejects invalid options %#", (input, message) => {
    expect(() => parseOptions(input)).toThrow(message)
  })

  test("rejects a non-object value", () => {
    expect(() => parseOptions(true)).toThrow("options")
  })
})
