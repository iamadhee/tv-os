# TV OS design system

The TV is for choosing and watching. The remote is for controlling playback without losing sight of the TV. Keep the same names, icons, selected states and artwork on both screens. Let each screen use its own density.

## Visual language

- Use one photographic scene, a short headline and one primary action on Home. Keep the subject clear of left-aligned copy. The hero shade protects text from highlights. Provide previous, next and pause controls for streaming features. Pause rotation during keyboard focus, hover, playback, dialogs and reduced motion. Keep offline scenes manual.
- Use the darkest surface for the canvas. Raise controls and panels one surface level at a time. Reserve the light action fill for the current destination or primary action. Use the focus outline independently so the user can see both selection and keyboard position.
- Use Google Sans Flex with TV display, heading, body and label roles for across-room reading. Handheld controls use the compact type scale. Keep labels short and show the full title in accessible names.
- Use pills for actions, rounded square frames for apps and wide cards for channels. Fit station marks inside a neutral plate. Preserve their aspect ratio and show the station name when artwork fails. Follow [artwork provenance](app-artwork.md).
- Use Lucide icons with a shared size and stroke. Label icon-only buttons. Keep the remote's directional pad and transport controls in predictable positions while the current item changes.

## Implementation

[Design tokens](../src/design/tokens.css) define the palette, typography, geometry, motion and component dimensions. Consume roles such as `--surface-raised`, `--text-secondary` and `--motion-focus` with CSS variables. Reuse an existing role before adding one. Name new roles for their purpose. Keep measurements and color literals in this file. Viewport breakpoints, proportional layout, SVG coordinates and live data such as progress are structural. The static manifest and HTML theme color mirror the canvas at launch.

[Shared surface styles](../src/surface.css) define focus, press feedback, screen transitions and reduced motion. Use the tap duration for immediate feedback, focus duration for moving between items, screen duration for opening a panel and scene duration for changing the featured image. Never delay the action until animation finishes.

Reuse BrandIcon for apps, Art for media, SectionIcon for destinations and Dialog for modal interactions. Add sections to the shared catalogue navigation. Use native buttons and the existing directional navigation helper. Make the same actions available with touch and keyboard.

## Review

Run `npm run check` to catch missing variables and hardcoded styles. Run `npm run e2e` to exercise a fresh install. Check TV and phone layouts, keyboard focus across shelves, reduced motion, failed artwork, and long names. Include screenshots with the pull request. Keep pairing codes out of captures.
