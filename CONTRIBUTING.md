# Contributing to Veyra

For a first change, try correcting a translation or refining a preset. Keep each pull request focused on a single behavior.

1. Follow the [Windows build instructions](README.md#build-on-windows).
2. Run `cargo fmt --check` and `cargo check --locked`.
3. For UI changes, check keyboard navigation, reduced motion and long translations. For presets, describe the listening device and compare at a similar volume.
4. Include the Windows version, steps to reproduce and observed result. Say which external engines, if any, you tested with.

Keep personal settings, logs, compiled binaries and third-party engine packages out of pull requests. Crop screenshots to the app window and remove identifying information.
