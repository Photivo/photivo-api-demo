# Design direction

Reading this as: a vendor reference gallery for a connected Photivo studio, in a clean proof-sheet style in the photivo.com palette, dial ENERGY 2 / RHYTHM 2 / MOTION 1.

The app is a working client, not a marketing page. Photographs and the API transcript are the content. The chrome stays quiet so both can be read.

## Dials

- ENERGY 2. The gallery name or the connect card is the loudest thing on the screen. There is no campaign hero.
- RHYTHM 2. Connect is one narrow card. The gallery list is a grid of records. A gallery is a toolbar plus a photo grid. Create, upload, and publish are forms. Those are different compositions because the jobs are different.
- MOTION 1. Color changes on hover and a focus ring. Nothing moves on its own.

## Reasons

- Palette follows photivo.com (pho-web `tailwind.base.js`), without copying its layouts. Canvas `#F7F7F8`, white cards on a 1px `#E6E9EB` line with a hairline shadow.
- Ink `#18191A`, headings `#111827`, muted `#616466` (5.5:1 on the canvas).
- Primary button: slate `#374151`, hover `#111827`, white text (10:1). Secondary: white with a `#D1D5DB` border.
- Gold `#BE9346` is the brand accent: the active nav underline. Gold soft `#F7F2E9` with gold ink `#8A6526` (4.7:1) marks the active set, the Published chip, notices, and inline links. Focus ring `#A37A33` clears 3:1.
- Ok `#047857` and danger `#B61717` (on `#FDF2F2`) are status colors, not brand colors.
- Radii: 6px for buttons, fields, set tabs, and photo tiles; 8px for cards. Only status chips are pills.
- Mulish from Google Fonts (`display=swap`), the same stand-in Photivo's Figma design system uses for Soleil. 14px body, 24px bold page titles.
- Compact controls: 36px buttons, 40px fields. Mobile nav targets stay at 48px.
- Photo thumbnails are square crops so the proof sheet reads as an even grid; clicking opens the full image.
- No icon set and no logo image. Navigation is the three real pages, by name. A gallery card shows the first letter of its name because the list payload has no cover image.
- The API call log is monospace because it is a request transcript.
- Narrow screens keep the same three pages in a bottom bar, with 44px targets, so the thumb can reach them. The desktop bar is the same links.
