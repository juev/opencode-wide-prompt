# opencode-wide-prompt

This OpenCode V2 plugin makes the home prompt wider and taller. It can also show the working directory and branch next to the activity indicator.

Tested the session footer with OpenCode 2.5.1.

## Configuration

Add the plugin to `~/.config/opencode/cli.json`:

```json
{
  "$schema": "https://opencode.ai/v2/cli.json",
  "plugins": [
    {
      "package": "opencode-wide-prompt",
      "options": {
        "width": "100%",
        "minHeight": 1,
        "maxHeightPercent": 65,
        "position": "bottom",
        "hideLogo": true,
        "hideHomeFooter": true,
        "showSessionDirectory": true
      }
    }
  ]
}
```

For a local checkout, use its absolute path as `package`:

```json
{
  "plugins": [
    {
      "package": "/absolute/path/opencode-wide-prompt"
    }
  ]
}
```

The options are:

- `width`: positive column count or percentage from 0 to 100. Default: `"100%"`.
- `minHeight`: positive number of terminal rows. Default: `8`.
- `maxHeightPercent`: percentage of the terminal height, greater than 0 and at most 100. Default: `65`.
- `position`: `"center"` keeps the OpenCode position; `"bottom"` pins the prompt above the home footer and centers it inside the home padding. Default: `"center"`.
- `hideLogo`: hides the home logo while the plugin is active. Default: `false`.
- `hideHomeFooter`: hides the home screen’s MCP status, version, and any plugin content in that row. It keeps one blank row below the prompt to match the session layout. Default: `false`.
- `showSessionDirectory`: shows the working directory and branch (for example, `~/project:main`) before the activity indicator. If no branch is available, only the path appears. Idle sessions use OpenCode’s usual footer. Default: `false`.

`maxHeightPercent` is an upper bound. The plugin also reserves 13 rows for the logo, prompt footer, location, and home footer so the prompt does not overlap them on a short terminal. In `bottom` mode with a visible logo, the prompt is additionally limited to the space below the logo. The effective minimum is reduced to the effective maximum when the terminal is too short.

## Behavior

The layout settings apply only to the home screen. The plugin finds exactly one textarea inside the OpenCode home prompt container, changes that container's maximum width, and changes the textarea's minimum and maximum height. With `position: "bottom"`, it also positions the prompt container at the bottom of the home area. With `hideLogo: true`, it hides the logo container. The plugin reapplies the values after terminal resize and when OpenCode recreates or updates the prompt.

If the expected home structure is missing or ambiguous, the plugin leaves the home screen unchanged. Disabling or reloading the plugin restores the values it changed, including prompt position and logo visibility.

OpenCode's built-in renderables are not a stable plugin API. An OpenCode update can change the structure this plugin looks for, so check the home prompt after upgrading OpenCode.

## Development

```sh
bun install
bun test
bun run typecheck
npm pack --dry-run
```

The package has no build step. OpenCode loads `src/tui.tsx` through the `./tui` export.

## Release

The `release` workflow runs on a published GitHub release and can also be started manually. It installs dependencies, runs the checks, verifies that a release tag matches `package.json`, and publishes the package to npm with trusted publishing. npm generates provenance automatically for this public repository and package.

The workflow uses GitHub OIDC instead of an npm token. After the first manual publish, configure a trusted publisher for the package on npmjs.com with these values:

- Organization or user: `juev`
- Repository: `opencode-wide-prompt`
- Workflow filename: `release.yml`
- Environment name: leave empty
- Allowed actions: allow `npm publish`

Complete the first trusted publish within two days after creating the configuration. For a release, bump `version`, commit the change, create a GitHub release with a matching tag such as `v0.1.0`, and publish the release.
