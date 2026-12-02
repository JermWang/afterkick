# Afterkick v2 — final artwork notes

Created 2026-12-02 using the built-in image generation tool only for generation and creative edits. No CLI/API image generation was used. Fourteen total generation calls; no asset exceeded three tries.

## Deliverables

| File | Final pixels | Generated source pixels | Tries | Selected attempt |
| --- | --- | --- | --- | --- |
| afterkick-pfp-v2.png | 1024 × 1024 | 1254 × 1254 | 2 | 2 |
| afterkick-banner-v2.png | 1500 × 500 | 2172 × 724 | 3 | 3 |
| afterkick-og-v2.png | 1200 × 630 | 1734 × 907 | 2 | 2 |
| afterkick-promo-lineup-v2.png | 1920 × 1080 | 1672 × 941 | 3 | 3 |
| afterkick-promo-flow-v2.png | 1920 × 1080 | 1671 × 941 | 2 | 2 |
| afterkick-promo-proof-v2.png | 1920 × 1080 | 1672 × 941 | 2 | 2 |

## Inspection and export

Each attempt was visually inspected at its generated size before proceeding. All final PNGs were reopened and visually checked at delivery size. Checks covered spelling, unwanted text/digits, the three-bar mark, ball silhouette, card content, safe margins, and visual clutter. No misspelled or added words were found in the selected finals.

The lineup's explicitly required jersey numbers and leverage values were treated as the sole exception to the brief's general prohibition on numbers.

Final sizing used high-quality bicubic raster resampling. There was no manual text replacement, logo compositing, or cropping of the campaign compositions. The three promo sources were enlarged slightly to 1920 × 1080. The original reference files, brief, and existing export script were left unchanged. The existing export script was not run, because it writes outside this folder.

Geometry limitation: the small logo lockups are image-generated reference matches, not pixel-exact vector reproductions. Repeated reference-based corrections improved them, but minor differences in slant, spacing, and tile proportions remain. The physical profile mark is the closest match. The best render within each asset's attempt limit was retained.

## Reference roles

- refs/ref-mark-1024.png: mark geometry and brand colors; supplied directly for corrective edits.
- refs/ref-ball.png: spherical silhouette, white fine texture, pale mint dotted seam.
- refs/ref-site-hero.png: heavy condensed italic headline character and brand hierarchy.
- refs/ref-site-board.png: interface structure and card shapes.
- refs/ref-site-proof.png: proof-card structure and restrained navy treatment.

The five supplied images were referenced in the initial generation prompts. Corrective calls supplied the preceding campaign render and the original mark image directly, except the profile correction, which used the original mark alone.

## afterkick-pfp-v2.png

- Final size: 1024 × 1024 px.
- Tries: 2.
- Selected attempt: 2.
- Selected generated source: `C:\Users\dejes\.codex\generated_images\01a237ae-cbea-78c3-b64b-6c4fcf1e5066\exec-37e10459-340f-4044-9320-2c5ca6c2135c.png`.

Selected attempt 2. Attempt 1 made the bars too wide and too steep. Attempt 2 used the original mark as the edit target and substantially improved the proportions. Checked the final at 1024 px, with a circular crop at 256 px and 48 px; the tile and all three bars remain visible.

### Initial generation prompt

```text
Use case: ads-marketing. Create a finished premium Afterkick fintech / football-broadcast campaign PNG. Use the five attached reference images as brand references, never reproduce the website screenshots. Strict palette: deep navy #0B1230 to #101935, subtle broadcast-blue #1C39BA depth only, orange #FF994C, paper #F7F3E8; tiny mint #97FCE4 stitches only on the match ball. Physically based studio CGI, expensive calm editorial art direction, generous negative space, soft large-area key and rim lights, fine microtexture, real shadows and restrained reflections. No neon, cartoon, clipart, decorative clutter, third-party logos, prices, percentages, financial charts, invented labels or watermarks. Headlines are tightly kerned heavy condensed italic uppercase sans matching the site reference; support is clean modern grotesk; labels monospaced. The brand mark must precisely preserve the reference: orange rounded-square tile with exactly THREE equal parallel navy parallelograms. Normalized reference geometry on 1024 square: first polygon (300,264),(416,264),(268,760),(152,760); second is translated +224 in x; third +448 in x; outer corner radius about144. Do not approximate as text slashes. The match ball is a perfect spherical white finely pebbled object with a curved seam made of tiny pale mint stitch dots, matching the supplied ball reference; no panels, logos, letters or irregular silhouette. All meaningful elements have generous safe margins.
Asset: afterkick-pfp-v2.png. Generate one square 1024x1024 image, no text whatsoever. Only the Afterkick mark made as one orange anodized-aluminium rounded square tile, with the three exact navy bars precisely inset into the flat front face. Large centered tile, nearly front-on with very slight depth visible on its bottom edge, keep its front geometry undistorted. Occupy about 70% of image width and height, centered high enough for a faint short reflection immediately below. All corners and the logo survive a circular crop. Deep navy seamless studio ground and backdrop, subtle blue ambient falloff. Fine luxurious matte orange metal, understated chamfer, clean navy engraved inserts with crisp parallel straight boundaries; no excessive bevel, scratches or glare. Clear at 48 pixels. No extra objects, symbols, text or digits.
```

### Final prompt — selected attempt 2

```text
Use case: ads-marketing. Create a finished premium Afterkick fintech / football-broadcast campaign PNG. Use the five attached reference images as brand references, never reproduce the website screenshots. Strict palette: deep navy #0B1230 to #101935, subtle broadcast-blue #1C39BA depth only, orange #FF994C, paper #F7F3E8; tiny mint #97FCE4 stitches only on the match ball. Physically based studio CGI, expensive calm editorial art direction, generous negative space, soft large-area key and rim lights, fine microtexture, real shadows and restrained reflections. No neon, cartoon, clipart, decorative clutter, third-party logos, prices, percentages, financial charts, invented labels or watermarks. Headlines are tightly kerned heavy condensed italic uppercase sans matching the site reference; support is clean modern grotesk; labels monospaced. The brand mark must precisely preserve the reference: orange rounded-square tile with exactly THREE equal parallel navy parallelograms. Normalized reference geometry on 1024 square: first polygon (300,264),(416,264),(268,760),(152,760); second is translated +224 in x; third +448 in x; outer corner radius about144. Do not approximate as text slashes. The match ball is a perfect spherical white finely pebbled object with a curved seam made of tiny pale mint stitch dots, matching the supplied ball reference; no panels, logos, letters or irregular silhouette. All meaningful elements have generous safe margins.
Asset: afterkick-pfp-v2.png. Generate one square 1024x1024 image, no text whatsoever. Only the Afterkick mark made as one orange anodized-aluminium rounded square tile, with the three exact navy bars precisely inset into the flat front face. Large centered tile, nearly front-on with very slight depth visible on its bottom edge, keep its front geometry undistorted. Occupy about 70% of image width and height, centered high enough for a faint short reflection immediately below. All corners and the logo survive a circular crop. Deep navy seamless studio ground and backdrop, subtle blue ambient falloff. Fine luxurious matte orange metal, understated chamfer, clean navy engraved inserts with crisp parallel straight boundaries; no excessive bevel, scratches or glare. Clear at 48 pixels. No extra objects, symbols, text or digits.
CORRECTION: Use the attached original flat mark as the exact edit target. Convert its existing orange fill to premium subtly anodized orange metal and add physical thickness behind it. Preserve the original front-face shapes EXACTLY, including the narrow navy bar widths, modest slant, original equal gaps, and the bar bounding box. The bars should be only 11.33% of tile width each (horizontal width), height 48.44% of tile, x offset from bottom to top 14.45% of tile width, gap between horizontal ends 10.55% of tile. Do not widen bars, increase slant, or enlarge the glyph relative to tile. Frame the entire original tile at 70% canvas width on navy ground. Straight-on camera, no perspective deformation. No text.
```

## afterkick-banner-v2.png

- Final size: 1500 × 500 px.
- Tries: 3.
- Selected attempt: 3.
- Selected generated source: `C:\Users\dejes\.codex\generated_images\01a237ae-cbea-78c3-b64b-6c4fcf1e5066\exec-19052653-0b7a-40ea-8ae1-7b62fd59a5f2.png`.

Selected attempt 3. Attempt 1 stretched the tile horizontally. Attempt 2 corrected its shape; attempt 3 further refined the bar proportions. All required text is present, the ball is fully visible, and the lower-left 170 × 170 px region is empty of foreground content.

### Initial generation prompt

```text
Use case: ads-marketing. Create a finished premium Afterkick fintech / football-broadcast campaign PNG. Use the five attached reference images as brand references, never reproduce the website screenshots. Strict palette: deep navy #0B1230 to #101935, subtle broadcast-blue #1C39BA depth only, orange #FF994C, paper #F7F3E8; tiny mint #97FCE4 stitches only on the match ball. Physically based studio CGI, expensive calm editorial art direction, generous negative space, soft large-area key and rim lights, fine microtexture, real shadows and restrained reflections. No neon, cartoon, clipart, decorative clutter, third-party logos, prices, percentages, financial charts, invented labels or watermarks. Headlines are tightly kerned heavy condensed italic uppercase sans matching the site reference; support is clean modern grotesk; labels monospaced. The brand mark must precisely preserve the reference: orange rounded-square tile with exactly THREE equal parallel navy parallelograms. Normalized reference geometry on 1024 square: first polygon (300,264),(416,264),(268,760),(152,760); second is translated +224 in x; third +448 in x; outer corner radius about144. Do not approximate as text slashes. The match ball is a perfect spherical white finely pebbled object with a curved seam made of tiny pale mint stitch dots, matching the supplied ball reference; no panels, logos, letters or irregular silhouette. All meaningful elements have generous safe margins.
Asset: afterkick-banner-v2.png. ONE ultra-wide landscape banner, EXACT aspect ratio 3:1, target 1500x500. Compose specifically for this very wide shallow format. Left two thirds: small accurate orange mark tile and paper 'AFTERKICK' wordmark at top-left, below it two large headline lines: 'PICK A SIDE.' in paper, then 'PLAY THE LINEUP.' in orange. Below that a single restrained uppercase monospaced label exactly 'COINS ON ELYSIUM · PERPS ON HYPERLIQUID'. Use only these exact texts and no other letters or numbers. Keep all these elements within the upper 64% height, e.g. logo top y=45, first headline y=115, second y=195, label y=290 at target size. Reserve lower-left rectangle x=0..170,y=330..500 entirely blank navy for an overlapping avatar; don't put decoration, lines, reflection or any type there. Right third: one pristine reference-matching ball floating near x=1200,y=245, diameter about235px, studio lit white finely textured surface and subtle tiny mint stitches. A single thin orange trajectory arc passes behind the sphere, and one restrained translucent frosted interface card appears behind it on the far right; only faint abstract hairlines on the card, no text or digits. Keep the whole ball safely within frame. Understated subtle blue atmospheric light behind right-hand objects. Crisp clean hierarchy and exceptionally refined production finish. Do not introduce extra symbols, punctuation or textures that look like text.
```

### Intermediate correction prompt — attempt 2

```text
Edit this Afterkick banner with a single precise change: correct ONLY the orange brand tile at the upper left using the supplied original mark image. It is currently a horizontally stretched rounded rectangle and the glyph bars are too wide. Make it a true orange rounded SQUARE, approximately 72x72 pixels in this 2172x724 banner, and copy the reference's exact three equal, narrow, navy parallelograms and equal gaps without deformation. Retain the wordmark, all headline and label text exactly, ball and stitch detail, thin orange arc, glass card, lighting, navy palette, empty lower-left safe area, dimensions and all other composition unchanged. Every text string must remain identical: AFTERKICK / PICK A SIDE. / PLAY THE LINEUP. / COINS ON ELYSIUM · PERPS ON HYPERLIQUID. No new elements or text. Output the same exact 3:1 aspect ratio.
```

### Final prompt — selected attempt 3

```text
Edit ONLY the small orange Afterkick logo tile in the upper-left of the supplied finished campaign graphic. The second supplied image is the original brand mark: reproduce its geometry faithfully inside the tile, with exactly three identical slender navy parallelograms, evenly spaced and aligned. Keep square tile bounds and corner shape, all other graphic content unchanged. The glyph should occupy69.531% of tile width and48.4375% of tile height, horizontally and vertically centered. First bar vertices as percent of tile: (29.2969,25.7813),(40.625,25.7813),(26.1719,74.2188),(14.8438,74.2188). Translate first bar21.875% and43.75% of tile width rightward to create second and third. Slant is only16.6 degrees from vertical, NOT25 degrees; narrow bar horizontal width is11.328% of tile width. Use reference geometry, NOT font slash characters. Do not let the bars reach near tile corners. Preserve the entire rest of the image exactly including every word, spacing, ball, glass, lines, materials, colors, canvas aspect and composition. No additional text or symbols.
This is the FINAL precision correction for the BANNER. The previous mark still leaned too far right. Copy the original logo as a flat exact square decal, with bars leaning16.6degrees from VERTICAL. For a72pixel square tile, each bar is8.16pixels wide horizontally,34.88pixels tall, and its top is10.41pixels to the right of its bottom. Keep the orange tile a true square. All typography, ball, scene, 3:1 composition and empty lower-left avatar safe area remain unchanged. Preserve exact text: AFTERKICK / PICK A SIDE. / PLAY THE LINEUP. / COINS ON ELYSIUM · PERPS ON HYPERLIQUID.
```

## afterkick-og-v2.png

- Final size: 1200 × 630 px.
- Tries: 2.
- Selected attempt: 2.
- Selected generated source: `C:\Users\dejes\.codex\generated_images\01a237ae-cbea-78c3-b64b-6c4fcf1e5066\exec-c92f0c89-16f2-41d8-a5aa-0d70175d39e2.png`.

Selected attempt 2. Attempt 1 had clean copy and a strong composition; attempt 2 refined the small mark. The final uses the brief's explicit 1200 × 630 pixel target (40:21, approximately 1.91:1).

### Initial generation prompt

```text
Use case: ads-marketing. Create a finished premium Afterkick fintech / football-broadcast campaign PNG. Use the five attached reference images as brand references, never reproduce the website screenshots. Strict palette: deep navy #0B1230 to #101935, subtle broadcast-blue #1C39BA depth only, orange #FF994C, paper #F7F3E8; tiny mint #97FCE4 stitches only on the match ball. Physically based studio CGI, expensive calm editorial art direction, generous negative space, soft large-area key and rim lights, fine microtexture, real shadows and restrained reflections. No neon, cartoon, clipart, decorative clutter, third-party logos, prices, percentages, financial charts, invented labels or watermarks. Headlines are tightly kerned heavy condensed italic uppercase sans matching the site reference; support is clean modern grotesk; labels monospaced. The brand mark must precisely preserve the reference: orange rounded-square tile with exactly THREE equal parallel navy parallelograms. Normalized reference geometry on 1024 square: first polygon (300,264),(416,264),(268,760),(152,760); second is translated +224 in x; third +448 in x; outer corner radius about144. Do not approximate as text slashes. The match ball is a perfect spherical white finely pebbled object with a curved seam made of tiny pale mint stitch dots, matching the supplied ball reference; no panels, logos, letters or irregular silhouette. All meaningful elements have generous safe margins.
Asset: afterkick-og-v2.png, one landscape link-preview graphic, target 1200x630 pixels (40:21 aspect, approximately1.91:1). High-impact legibility at small preview sizes while spacious and refined. At top-left a SMALL accurate square orange Afterkick mark + paper 'AFTERKICK' wordmark. The orange mark must be a true square, never horizontally stretched, with the exact thin bars and original proportions from the reference. Left and central field has two dominant large headline lines exactly 'PICK A SIDE.' in paper then 'PLAY THE LINEUP.' in orange, in very heavy condensed italic sans with tight kerning. Below, a single smaller monospaced label exactly 'COINS ON ELYSIUM · PERPS ON HYPERLIQUID'. Right lower quadrant holds the reference ball, beautiful fully round white finely textured sphere, tiny pale mint dotted curved seam, resting just above a subtly reflective navy plane with a contact shadow beneath. The ball is fully visible and does not intersect or occlude typography. No card needed in this asset. A very faint navy pitch arc may add background depth, no bright decorative line needed. Dark navy base, small restrained blue ambient light behind sphere, large clean negative space between logo, headline, label and ball. Safe margins at least6% on all sides. Absolutely no text beyond those four strings, no numbers, no extra logos, no tiny lettering.
```

### Final prompt — selected attempt 2

```text
Edit ONLY the small orange Afterkick logo tile in the upper-left of the supplied finished campaign graphic. The second supplied image is the original brand mark: reproduce its geometry faithfully inside the tile, with exactly three identical slender navy parallelograms, evenly spaced and aligned. Keep square tile bounds and corner shape, all other graphic content unchanged. The glyph should occupy69.531% of tile width and48.4375% of tile height, horizontally and vertically centered. First bar vertices as percent of tile: (29.2969,25.7813),(40.625,25.7813),(26.1719,74.2188),(14.8438,74.2188). Translate first bar21.875% and43.75% of tile width rightward to create second and third. Slant is only16.6 degrees from vertical, NOT25 degrees; narrow bar horizontal width is11.328% of tile width. Use reference geometry, NOT font slash characters. Do not let the bars reach near tile corners. Preserve the entire rest of the image exactly including every word, spacing, ball, glass, lines, materials, colors, canvas aspect and composition. No additional text or symbols.
For this link preview preserve all text exactly: AFTERKICK / PICK A SIDE. / PLAY THE LINEUP. / COINS ON ELYSIUM · PERPS ON HYPERLIQUID.
```

## afterkick-promo-lineup-v2.png

- Final size: 1920 × 1080 px.
- Tries: 3.
- Selected attempt: 3.
- Selected generated source: `C:\Users\dejes\.codex\generated_images\01a237ae-cbea-78c3-b64b-6c4fcf1e5066\exec-1456349a-3086-4b4d-934e-59863eb85f0e.png`.

Selected attempt 3. All four rows were correct on the first attempt. Attempts 2 and 3 refined the mark. Final rows: 1 / BTC / LONG / 5x; 2 / HYPE / LONG / 3x; 3 / ETH / SHORT / 2x; 4 / SOL / LONG / 4x. No prices or additional data were added.

### Initial generation prompt

```text
Use case: ads-marketing. Create a finished premium Afterkick fintech / football-broadcast campaign PNG. Use the five attached reference images as brand references, never reproduce the website screenshots. Strict palette: deep navy #0B1230 to #101935, subtle broadcast-blue #1C39BA depth only, orange #FF994C, paper #F7F3E8; tiny mint #97FCE4 stitches only on the match ball. Physically based studio CGI, expensive calm editorial art direction, generous negative space, soft large-area key and rim lights, fine microtexture, real shadows and restrained reflections. No neon, cartoon, clipart, decorative clutter, third-party logos, prices, percentages, financial charts, invented labels or watermarks. Headlines are tightly kerned heavy condensed italic uppercase sans matching the site reference; support is clean modern grotesk; labels monospaced. The brand mark must precisely preserve the reference: orange rounded-square tile with exactly THREE equal parallel navy parallelograms. Normalized reference geometry on 1024 square: first polygon (300,264),(416,264),(268,760),(152,760); second is translated +224 in x; third +448 in x; outer corner radius about144. Do not approximate as text slashes. The match ball is a perfect spherical white finely pebbled object with a curved seam made of tiny pale mint stitch dots, matching the supplied ball reference; no panels, logos, letters or irregular silhouette. All meaningful elements have generous safe margins.
Asset: afterkick-promo-lineup-v2.png. One polished landscape campaign graphic at EXACT16:9, target1920x1080. A spacious editorial composition with clear two-column separation. Top left: SMALL accurate square orange mark and paper 'AFTERKICK' wordmark, lockup only about20% of canvas width. Left column (~52%): two heavy condensed italic headline lines, exact text 'BUILD A LINEUP.' in paper and 'UP TO TEN PERPS.' in orange. Size these to fit comfortably without crossing into the card. Below in clean small grotesk, exact sentence 'Market, side and leverage, written into the coin', break into two lines if needed. Right column: one luxurious frosted-glass TEAM SHEET interface card floating at a slight3D angle, near-front facing enough that all typography is razor sharp. Precise rectangular silhouette with subtle rounded corners, fine paper hairline border, quiet grey-blue glass, not luminous acrylic. Card heading exactly 'TEAM SHEET'. Exactly FOUR tidy rows separated by faint hairline rules. Each row reads left to right: a small outlined jersey-shaped chip with one number, a market ticker, a side tag, and leverage. Row1: jersey '1', 'BTC', 'LONG', '5x'. Row2: jersey '2', 'HYPE', 'LONG', '3x'. Row3: jersey '3', 'ETH', 'SHORT', '2x'. Row4: jersey '4', 'SOL', 'LONG', '4x'. Use x lowercase, not percent signs. Side tags LONG use muted paper/navy; SHORT a small muted orange tag. All four rows have equal heights and alignment, no additional columns, no currency icons. These specific jersey numbers and leverage digits are the ONLY permitted digits in this asset, a deliberate exception to the campaign no-numbers rule. No prices, no other numbers, no footer words. One pristine reference match ball rests below and slightly left of the card, fully round with a tiny mint dotted seam, soft physical contact shadow and short reflection, safely apart from text and fully inside frame. Use just enough subtle blue backdrop illumination to reveal glass. Large breathing room, precision, beautiful photoreal materials; no extraneous decoration. Only exact text strings listed above are allowed. All content stays within6% safe margins.
```

### Intermediate correction prompt — attempt 2

```text
Edit the supplied Afterkick lineup campaign image. Change ONLY the small orange brand mark at top left to match the supplied original mark reference precisely. Keep its rounded-square tile. Replace the overly slanted thick bars with the original THREE equal slender navy parallelograms: relative to the square tile the first polygon is (29.2969%,25.7813%),(40.625%,25.7813%),(26.1719%,74.2188%),(14.8438%,74.2188%); second and third are translated right by21.875% and43.75%. This means horizontal bar width11.328% of tile, glyph height48.438%, bar slope rising right only14.453% of tile across that height. Use exact source geometry, with equal gaps. Do not change any typography, numbers, words, ball, card, reflections, colors or composition elsewhere. Preserve every existing string verbatim including all four jersey numbers and 5x,3x,2x,4x. Preserve16:9 aspect ratio. Absolutely no additions.
```

### Final prompt — selected attempt 3

```text
Edit ONLY the small orange Afterkick logo tile in the upper-left of the supplied finished campaign graphic. The second supplied image is the original brand mark: reproduce its geometry faithfully inside the tile, with exactly three identical slender navy parallelograms, evenly spaced and aligned. Keep square tile bounds and corner shape, all other graphic content unchanged. The glyph should occupy69.531% of tile width and48.4375% of tile height, horizontally and vertically centered. First bar vertices as percent of tile: (29.2969,25.7813),(40.625,25.7813),(26.1719,74.2188),(14.8438,74.2188). Translate first bar21.875% and43.75% of tile width rightward to create second and third. Slant is only16.6 degrees from vertical, NOT25 degrees; narrow bar horizontal width is11.328% of tile width. Use reference geometry, NOT font slash characters. Do not let the bars reach near tile corners. Preserve the entire rest of the image exactly including every word, spacing, ball, glass, lines, materials, colors, canvas aspect and composition. No additional text or symbols.
This is the FINAL precision correction for the LINEUP graphic. The previous brand bars still leaned too far. Replace only that mark with the supplied original as a faithful flat square decal; slant exactly16.6degrees from VERTICAL. No perspective or extra italicization of the mark. For an80pixel tile each bar is9.06pixels wide horizontally,38.75pixels tall, with the top11.56pixels to the right of its bottom. Maintain equal gaps and all three bars' equal dimensions. Preserve all other image content exactly. Text must remain AFTERKICK / BUILD A LINEUP. / UP TO TEN PERPS. / Market, side and leverage, written into the coin / TEAM SHEET / jersey1 BTC LONG5x / jersey2 HYPE LONG3x / jersey3 ETH SHORT2x / jersey4 SOL LONG4x. No extra copy or numbers. Same16:9 composition.
```

## afterkick-promo-flow-v2.png

- Final size: 1920 × 1080 px.
- Tries: 2.
- Selected attempt: 2.
- Selected generated source: `C:\Users\dejes\.codex\generated_images\01a237ae-cbea-78c3-b64b-6c4fcf1e5066\exec-55a0e2ce-b4d6-4f29-96ea-ca4f30daca7a.png`.

Selected attempt 2. Attempt 2 refined the mark. Four stations appear once each, clockwise: POOL FEES → PERP ROUND → WIN → DROP. One closed orange line connects them; the ball sits on the segment between WIN and DROP.

### Initial generation prompt

```text
Use case: ads-marketing. Create a finished premium Afterkick fintech / football-broadcast campaign PNG. Use the five attached reference images as brand references, never reproduce the website screenshots. Strict palette: deep navy #0B1230 to #101935, subtle broadcast-blue #1C39BA depth only, orange #FF994C, paper #F7F3E8; tiny mint #97FCE4 stitches only on the match ball. Physically based studio CGI, expensive calm editorial art direction, generous negative space, soft large-area key and rim lights, fine microtexture, real shadows and restrained reflections. No neon, cartoon, clipart, decorative clutter, third-party logos, prices, percentages, financial charts, invented labels or watermarks. Headlines are tightly kerned heavy condensed italic uppercase sans matching the site reference; support is clean modern grotesk; labels monospaced. The brand mark must precisely preserve the reference: orange rounded-square tile with exactly THREE equal parallel navy parallelograms. Normalized reference geometry on 1024 square: first polygon (300,264),(416,264),(268,760),(152,760); second is translated +224 in x; third +448 in x; outer corner radius about144. Do not approximate as text slashes. The match ball is a perfect spherical white finely pebbled object with a curved seam made of tiny pale mint stitch dots, matching the supplied ball reference; no panels, logos, letters or irregular silhouette. All meaningful elements have generous safe margins.
Asset: afterkick-promo-flow-v2.png. One premium landscape campaign image at EXACT16:9, target1920x1080. At top left small accurate SQUARE orange mark plus paper 'AFTERKICK' wordmark; the three navy bars remain thin and modestly slanted exactly as the supplied original logo, NOT generic slash characters. Left ~46% of image: heavy condensed italic uppercase headline on two lines exactly 'EVERY WIN' in paper and 'ROLLS THE BALL.' in orange. Below, a smaller elegant grotesk support sentence exactly 'Wins buy the coin and drop it to new traders', broken into two lines as needed. Right ~50%: an elegant physically based3D money-loop diagram, FOUR small individual frosted-glass upright stations on a matte navy plane, each a refined rectangular interface card with softly rounded corners, sparse abstract hairlines, no extra text. Use one unbroken hair-thin orange line on the plane connecting all four stations in a single closed loop, perspective elliptical/rounded-rectangular form. Clockwise station order: rear-left 'POOL FEES', rear-right 'PERP ROUND', front-right 'WIN', front-left 'DROP'. Each station label must appear EXACTLY ONCE in crisp paper monospaced uppercase, large enough to read, without any other letters or numbers. Place the reference-matching white sphere travelling on the visible FRONT segment between WIN and DROP, centered between those two stations; its tiny mint dotted seam is subtly visible. The sphere must not obscure labels or line connections. Quiet realistic glass reflections and soft contact shadows, gentle studio key, very restrained blue ambient depth. Use enough spacing to keep the four stations visually distinct with no overlaps between their labels. Single thin orange line, no extra loops or branches or arrows or sparkles. Make composition calm and editorial, not an infographic template. Respect6% safe margins. No digits or percentages or other symbols anywhere. ONLY text: AFTERKICK / EVERY WIN / ROLLS THE BALL. / Wins buy the coin and drop it to new traders / POOL FEES / PERP ROUND / WIN / DROP.
```

### Final prompt — selected attempt 2

```text
Edit ONLY the small orange Afterkick logo tile in the upper-left of the supplied finished campaign graphic. The second supplied image is the original brand mark: reproduce its geometry faithfully inside the tile, with exactly three identical slender navy parallelograms, evenly spaced and aligned. Keep square tile bounds and corner shape, all other graphic content unchanged. The glyph should occupy69.531% of tile width and48.4375% of tile height, horizontally and vertically centered. First bar vertices as percent of tile: (29.2969,25.7813),(40.625,25.7813),(26.1719,74.2188),(14.8438,74.2188). Translate first bar21.875% and43.75% of tile width rightward to create second and third. Slant is only16.6 degrees from vertical, NOT25 degrees; narrow bar horizontal width is11.328% of tile width. Use reference geometry, NOT font slash characters. Do not let the bars reach near tile corners. Preserve the entire rest of the image exactly including every word, spacing, ball, glass, lines, materials, colors, canvas aspect and composition. No additional text or symbols.
For this flow campaign preserve all text exactly: AFTERKICK / EVERY WIN / ROLLS THE BALL. / Wins buy the coin and drop it to new traders / POOL FEES / PERP ROUND / WIN / DROP. Preserve the four stations and one closed orange loop and ball position.
```

## afterkick-promo-proof-v2.png

- Final size: 1920 × 1080 px.
- Tries: 2.
- Selected attempt: 2.
- Selected generated source: `C:\Users\dejes\.codex\generated_images\01a237ae-cbea-78c3-b64b-6c4fcf1e5066\exec-62aad862-8abf-4ce3-a62a-9f3ed777f59d.png`.

Selected attempt 2. Attempt 2 refined the mark. Three fanned glass cards contain only abstract hairline rows and one orange check each. No readable hashes, digits, or added claims.

### Initial generation prompt

```text
Use case: ads-marketing. Create a finished premium Afterkick fintech / football-broadcast campaign PNG. Use the five attached reference images as brand references, never reproduce the website screenshots. Strict palette: deep navy #0B1230 to #101935, subtle broadcast-blue #1C39BA depth only, orange #FF994C, paper #F7F3E8; tiny mint #97FCE4 stitches only on the match ball. Physically based studio CGI, expensive calm editorial art direction, generous negative space, soft large-area key and rim lights, fine microtexture, real shadows and restrained reflections. No neon, cartoon, clipart, decorative clutter, third-party logos, prices, percentages, financial charts, invented labels or watermarks. Headlines are tightly kerned heavy condensed italic uppercase sans matching the site reference; support is clean modern grotesk; labels monospaced. The brand mark must precisely preserve the reference: orange rounded-square tile with exactly THREE equal parallel navy parallelograms. Normalized reference geometry on 1024 square: first polygon (300,264),(416,264),(268,760),(152,760); second is translated +224 in x; third +448 in x; outer corner radius about144. Do not approximate as text slashes. The match ball is a perfect spherical white finely pebbled object with a curved seam made of tiny pale mint stitch dots, matching the supplied ball reference; no panels, logos, letters or irregular silhouette. All meaningful elements have generous safe margins.
Asset: afterkick-promo-proof-v2.png. ONE exceptionally polished premium campaign graphic, exact16:9 landscape, target1920x1080. Calm editorial two-column layout on a nearly-black navy studio seamless plane. Small accurate SQUARE orange mark plus paper 'AFTERKICK' wordmark in the upper left; preserve the exact original three slender, equally spaced bars and modest slant, never approximate as thick slash text. Left55%: tightly kerned heavy condensed italic uppercase headline on exactly two lines: 'EVERY MOVE' in paper; 'HAS A RECEIPT.' in orange. Under it, a smaller clean modern grotesk sentence, verbatim 'Launches, fees, rounds, buys and drops, each with its transaction', across two or three carefully balanced lines. Right45%: a beautifully crafted fanned stack of THREE frosted-glass receipt cards, subtle semiopaque navy-grey satin glass with beveled anodized aluminium edge detail, gently curved refraction highlights and softly rounded corners; the front card is most visible, the two behind peek out as a controlled fan. Each card has only sparse abstract horizontal hairlines representing receipt rows and one SMALL elegant ORANGE CHECK TICK. Arrange the fan so all THREE orange check ticks are visible, one on each card, no text on any card whatsoever. No words such as receipt or verified on cards, no digits, no hashes, no QR codes, no circular seals, no third-party marks or claims. Real soft shadows on the navy plane and a subtle reflection beneath; use large-area soft white key and a faint cool blue rim, expensive precision product render. Leave ample space around fan and copy. No ball in this asset. No orange trajectory line. No extra decorative motifs. Main orange accent is the headline, with small mark and check ticks only. Entire card fan safely within frame and away from headline; generous6% safe margins. ONLY readable text permitted is AFTERKICK / EVERY MOVE / HAS A RECEIPT. / Launches, fees, rounds, buys and drops, each with its transaction.
```

### Final prompt — selected attempt 2

```text
Edit ONLY the small orange Afterkick logo tile in the upper-left of the supplied finished campaign graphic. The second supplied image is the original brand mark: reproduce its geometry faithfully inside the tile, with exactly three identical slender navy parallelograms, evenly spaced and aligned. Keep square tile bounds and corner shape, all other graphic content unchanged. The glyph should occupy69.531% of tile width and48.4375% of tile height, horizontally and vertically centered. First bar vertices as percent of tile: (29.2969,25.7813),(40.625,25.7813),(26.1719,74.2188),(14.8438,74.2188). Translate first bar21.875% and43.75% of tile width rightward to create second and third. Slant is only16.6 degrees from vertical, NOT25 degrees; narrow bar horizontal width is11.328% of tile width. Use reference geometry, NOT font slash characters. Do not let the bars reach near tile corners. Preserve the entire rest of the image exactly including every word, spacing, ball, glass, lines, materials, colors, canvas aspect and composition. No additional text or symbols.
For this receipt campaign preserve all text exactly: AFTERKICK / EVERY MOVE / HAS A RECEIPT. / Launches, fees, rounds, buys and drops, each with its transaction. Preserve three fanned glass cards with only abstract lines and three orange ticks.
```


