// Design tokens — copied exactly from docs/DESIGN_SYSTEM.md §1.
// Never use hex colors in screens; import from here.

export const colors = {
  paper: '#F7F3EC', // app background
  surface: '#FFFFFF', // cards, sheets, inputs, tab bar
  surfaceTint: '#FCFAF6', // expanded rows, table headers
  sand: '#EFE9DF', // chips, segmented control track, subtle fills
  line: '#E3DBCD', // borders
  lineSoft: '#EFE9DF', // dividers inside cards
  lineStrong: '#C9BFAE', // empty radio/checkbox borders, dashed
  ink: '#17140F', // primary text, primary buttons, selected chips
  ink2: '#5C5448', // secondary text
  ink3: '#736B5E', // captions, placeholders, inactive tabs
  inkOnDark: '#F7F3EC',
  inkOnDark2: '#CFC6B8',
  darkRaised: '#2A241B', // chips on dark cards
  darkLine: '#3A342B',
  amber: '#D9822B', // accent FILL only (always with ink text on it)
  amberText: '#9A5510', // accent text/links on light backgrounds
  amberOnDark: '#F2B872', // accent text on dark backgrounds
  amberSoft: '#FBEBD6', // notices
  amberSoftText: '#8A4B0C',
  success: '#1E6B45',
  successSoft: '#E3F1E8',
  warning: '#7A5000',
  warningSoft: '#FDF1D8',
  danger: '#B3261E',
  dangerSoft: '#FBE6E4',
  info: '#23407E',
  infoSoft: '#E6EDFB',
  star: '#D9822B',
  scrim: 'rgba(23,20,15,0.72)',
} as const;

export const radius = { sm: 10, input: 14, button: 16, card: 20, sheet: 28, pill: 999 } as const;
export const space = { xxs: 4, xs: 8, sm: 12, md: 16, lg: 20, xl: 24, xxl: 32 } as const;
export const screenPadding = 20;
export const hitSlop = 44; // minimum touch target

/** Avatar tints for initials, picked by a hash of the user id. [background, text] */
export const avatarTints = [
  ['#E9D8C0', '#5A3A12'],
  ['#F1D9D5', '#7A2E27'],
  ['#DDE6F5', '#23407E'],
  ['#E3F1E8', '#1E6B45'],
  ['#EFE9DF', '#3E382F'],
] as const;

export type ColorName = keyof typeof colors;
