# Desktop research, 2026-12-23

What current guidance and good desktop apps do, and what it means for the Windows app. Read before changing a layout.

## Findings that shape the app

| Finding | Source | What we do with it |
|---|---|---|
| The work sits in the middle and settings are docked beside it. Figma tried floating panels, found they cramped the canvas, and went back to fixed ones. | [Behind our redesign](https://www.figma.com/blog/behind-our-redesign-ui3/), [Our approach to UI3](https://www.figma.com/blog/our-approach-to-designing-ui3/) | A tool page is a workspace with one docked settings panel. Other tools move to a short strip under it. |
| A batch compressor puts the preview in the middle, between the list and the settings. | [Squash editor](https://docs.realmacsoftware.com/squash-docs/quick-guide/editor) | Files, preview and settings keep fixed places from "added" to "finished". |
| An empty list is the drop area; filled, it becomes a table with status, size and saving per file. | [ImageOptim](https://imageoptim.com/howto.html) | The same frame holds the drop area, then the files, then the results. |
| Steps run top to bottom and left to right, with the start button in a constant place. | [HandBrake](https://handbrake.fr/docs/) | Add, set, save are shown in that order. |
| An empty state says what is going on, teaches, and gives a direct way forward. | [NN/g, empty states](https://www.nngroup.com/articles/empty-state-interface-design/) | Each tool draws what goes in and what comes out; text tools show a worked example, labelled as one. |
| Breakpoints: small under 640, medium 641 to 1007, large from 1008. Sizes in multiples of 4. | [Screen sizes](https://learn.microsoft.com/en-us/windows/apps/design/layout/screen-sizes-and-breakpoints-for-responsive-design) | Layouts answer to the width of the page area, not the screen. |
| Settings: a column of about 1000 px, a card per setting with icon, name, description and the control at the right; About last. | [App settings](https://learn.microsoft.com/en-us/windows/apps/design/app-settings/guidelines-for-app-settings) | Settings is rebuilt this way. |
| Spacing of 8, 12 and 16; list icons at 32. | [Content basics](https://learn.microsoft.com/en-us/windows/apps/design/basics/content-basics) | Tool icons grow from 18 to between 30 and 44. |
| An icon must be understood at small size; do not mix metaphors. | [Icons in Windows apps](https://learn.microsoft.com/en-us/windows/apps/design/style/icons) | A tool icon is one subject and at most one action mark. |
| One metaphor, at most two; a distinct silhouette; few shapes; at least half of it at 3:1 in both themes. Written for app icons, but the test suits ours. | [App icon design](https://learn.microsoft.com/en-us/windows/apps/design/iconography/app-icon-design) | Ink lines always sit on a known pastel or on the page colour. |
| A bolder outline with one stroke width and one corner rule makes a set easier to tell apart. | [Raycast](https://www.raycast.com/blog/a-fresh-look-and-feel) | Stroke 1.75 instead of 1.5, one corner rule, one filled part. |
| A dashboard with quick actions replaced a list of modules. | [PowerToys 0.93](https://devblogs.microsoft.com/commandline/powertoys-0-93-is-here-faster-command-palette-new-dashboard-ux-and-more/) | Home opens with a drop area, pinned tools and recent work; the catalogue is a grid of groups. |

## What the audit found (screens at 2048 px)

- Tool pages: "More in", Pinned and Recent held up to 40 links and stood taller than the tool.
- Before a file: a wide dotted area, its words at the left edge, a small drawing in the corner, and nothing else.
- Finished: one small card, then an empty page.
- Text tools: the result side was an empty box.
- Library: a few thin rows. Settings: three columns of uneven height.
- Icons: 1,003 tools shared about 140 icons, drawn at 14 to 18 px.
