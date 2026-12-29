# Design system

**Look:** warm paper, ink and golden-hour amber. Photos lead; the interface stays quiet, calm and premium — like a good photo book. Never generic "startup" UI: no gradients, no glassmorphism, no drop-shadow-heavy cards, no emoji in the UI.

Visual reference: `design/screens/*.html` (open in a browser — exact spacing, sizes and colors are in the inline styles). When a screen is built, it should look like its mockup at 390 px wide.

## 1. Tokens — `src/theme/tokens.ts` (copy exactly)

```ts
export const colors = {
  paper: '#F7F3EC',      // app background
  surface: '#FFFFFF',    // cards, sheets, inputs, tab bar
  surfaceTint: '#FCFAF6',// expanded rows, table headers
  sand: '#EFE9DF',       // chips, segmented control track, subtle fills
  line: '#E3DBCD',       // borders
  lineSoft: '#EFE9DF',   // dividers inside cards
  lineStrong: '#C9BFAE', // empty radio/checkbox borders, dashed
  ink: '#17140F',        // primary text, primary buttons, selected chips
  ink2: '#5C5448',       // secondary text
  ink3: '#736B5E',       // captions, placeholders, inactive tabs
  inkOnDark: '#F7F3EC',
  inkOnDark2: '#CFC6B8',
  darkRaised: '#2A241B', // chips on dark cards
  darkLine: '#3A342B',
  amber: '#D9822B',      // accent FILL only (always with ink text on it)
  amberText: '#9A5510',  // accent text/links on light backgrounds
  amberOnDark: '#F2B872',// accent text on dark backgrounds
  amberSoft: '#FBEBD6',  // notices
  amberSoftText: '#8A4B0C',
  success: '#1E6B45', successSoft: '#E3F1E8',
  warning: '#7A5000', warningSoft: '#FDF1D8',
  danger: '#B3261E',  dangerSoft: '#FBE6E4',
  info: '#23407E',    infoSoft: '#E6EDFB',
  star: '#D9822B',
  scrim: 'rgba(23,20,15,0.72)',
} as const;

export const radius = { sm: 10, input: 14, button: 16, card: 20, sheet: 28, pill: 999 } as const;
export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32 } as const;
export const screenPadding = 20;
export const hitSlop = 44; // minimum touch target
```

Avatar tints (initials when no photo), pick by hash of user id: `#E9D8C0/#5A3A12`, `#F1D9D5/#7A2E27`, `#DDE6F5/#23407E`, `#E3F1E8/#1E6B45`, `#EFE9DF/#3E382F`.

## 2. Typography

Fonts via `@expo-google-fonts/*`: **Fraunces** (600) for display, **Plus Jakarta Sans** (400/500/600/700) for everything else, **IBM Plex Sans Arabic** (400/600) whenever the locale is Arabic (replaces both).

| Token | Font | Size / line | Use |
|---|---|---|---|
| `display` | Fraunces 600, letter-spacing −0.6 | 34 / 38 | welcome headline |
| `title` | Fraunces 600, −0.5 | 28–30 / 34 | screen titles, creative name |
| `money` | Fraunces 600, −0.6 | 36–40 | balances, quote price |
| `heading` | Jakarta 700 | 17 / 22 | section headings |
| `bodyStrong` | Jakarta 700 | 15–16 | card titles, names |
| `body` | Jakarta 500 | 15 / 22 | paragraphs |
| `label` | Jakarta 600 | 13.5–14 | chips, buttons small, meta |
| `caption` | Jakarta 500–600 | 12–13 | timestamps, helper text |
| `overline` | Jakarta 700, +0.5 tracking, uppercase | 11.5–12 | field labels ("DATE"), small section labels |

Numbers in tables/prices use `fontVariant: ['tabular-nums']`.

## 3. Components — `src/components/ui/`

Build these first (Prompt 1) and use them everywhere; no ad-hoc styling in screens.

- **Button** — variants: `primary` (ink bg, white text), `accent` (amber bg, ink text — only for the single most important money action on dark cards, e.g. Withdraw), `secondary` (white, 1 px line border, ink text), `ghost`, `destructive` (text danger). Sizes: `lg` 54 h (bottom CTAs), `md` 46–50 h, `sm` 36 h. Radius 16 (sm: 10). Loading state shows a spinner and keeps width. Pressed: scale 0.98 + opacity 0.9, light haptic.
- **BottomBar** — fixed white bar with top border, padding `14 20 30` (+ safe area), holds the main CTA and optional helper text or price.
- **Chip** — 38 h pill; selected = ink bg + white text 700; unselected = white + line border. `FilterChip` adds a chevron; active filter chip has 1.5 px ink border.
- **StatusPill** — 11.5–12 px 700, padding 4×9, pill. Mapping: requested → sand/ink2 · quoted → info · confirmed → success · balance due → warning · held → amberSoft · released → success · disputed → danger · cancelled → sand/ink3.
- **Card** — white, 1 px line border, radius 20, padding 16. No shadows.
- **DarkCard** — ink bg, radius 22, padding 18, text inkOnDark; used for money summaries and the trust banner.
- **Notice** — soft background (amberSoft / successSoft / warningSoft / infoSoft), radius 16, icon + title + body.
- **TextField** — 56 h, radius 14, white, line border; overline label above value inside the box; focused = 1.5 px ink border; error = danger border + message below. Search field 52 h with icon.
- **SelectField** — same look as TextField with chevron; opens a bottom sheet.
- **Stepper** — "− 8 hours +" with 40×40 square buttons on paper background.
- **Segmented** — sand track radius 14, padding 4; selected segment white with 1 px shadow `0 1 2 rgba(23,20,15,.08)` (the only shadow in the app).
- **Switch**, **Checkbox** (22, radius 7, ink when checked), **Radio** (20, ink ring 6 px when selected).
- **Avatar** — circle; initials fallback with tint pairs above; sizes 38/42/48/80. On the profile header it has a 4 px paper ring.
- **CreativeCard** (search result): 3-photo mosaic (2:1 grid, 3 px gaps, 203 h), heart button top-right (36 circle, white 92%), body with avatar, name + verified badge, category · city, "From $X", meta row (★ rating (count) · jobs · reply time), up to 2 badges.
- **CreativeTile** (horizontal lists): 250 w, 270 h photo radius 20, name, category · city, rating + price row.
- **Timeline** — 24 px nodes: done = success filled with white check; current = 3 px amber ring; upcoming = 2 px lineStrong ring; connectors 2 px.
- **TabBar** — white, top border, 86 h incl. safe area; icon 24 + label 11; active = ink 700, inactive = ink3 600; numeric badge amber with ink text.
- **Sheet** — bottom sheet (`@gorhom/bottom-sheet`), radius 28 top, handle bar, paper background.
- **EmptyState** — simple line icon in a 56 sand circle, title, one sentence, optional button.
- **Skeleton** — sand blocks with a slow shimmer for loading lists and profiles.
- **Toast** — ink pill at the bottom above the tab bar for confirmations ("Quote sent").

## 4. Icons and imagery

- Icons: `lucide-react-native`, stroke 1.8, sizes 16/18/20/24, color inherits text. Drone icon: custom SVG (in `design/screens/02-home.html`).
- Logo mark: amber ring (r 12.5, stroke 2) with a solid amber dot (r 5) in a 28 box, next to "ClientTalentLink" in Fraunces 600.
- Portfolio images: `expo-image` with `contentFit="cover"`, blurhash placeholder, radius per mockup. Photos are the hero — never cover them with text except a small scrim chip.

## 5. Layout rules

- 20 px side padding. Vertical rhythm: 24–28 between sections, 10–14 inside.
- Sticky bottom CTA on every form or detail screen that has a main action.
- Top of screens: back button = 44 circle, white with line border. Title centered 17/700.
- Lists inside cards use dividers (`lineSoft`), not separate cards.
- Scroll views keep the tab bar/bottom bar clear (content padding bottom = bar height + 16).

## 6. Motion and feedback

- Press feedback on everything tappable (scale 0.98). Light haptic on primary actions, success haptic on payment success.
- Screen transitions: native stack defaults. Sheets: spring.
- Payment success: a short check animation on the booking screen and the confetti-free message "Your date is booked". Keep it calm.

## 7. Accessibility

- Contrast ≥ 4.5:1 for text (the palette above passes on paper/white). Never put white text on amber.
- Every icon-only button has an `accessibilityLabel`. Touch targets ≥ 44.
- Support Dynamic Type up to 1.3× without breaking layouts (allow wrapping).

## 8. RTL and Arabic

- Use `start/end` (`paddingStart`, `marginEnd`, `textAlign: 'auto'`), never left/right, in all styles.
- Directional icons (chevrons, back arrows, send) flip in RTL.
- Numbers and prices stay Latin digits (`$1,200`) in both languages; phone numbers are always LTR.
- Switching language asks to restart the app (needed for `I18nManager.forceRTL`).

## 9. Voice and copy

Short, warm, confident. Speak to safety without fear: "We hold your money until the job is done." Prefer "creative" over "freelancer", "job date" over "event" in shared UI. Money labels are explicit: "Deposit today", "Balance due by Wed 11 Nov", "You receive".
