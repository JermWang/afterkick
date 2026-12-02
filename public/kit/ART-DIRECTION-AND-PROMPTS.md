# Afterkick rollout graphics

Created with the built-in image generation tool using refs/ref-mark-64.png, refs/ref-ball.png, and refs/ref-share-card.png as reference inputs for every final generation. All four final images were visually inspected for copy, extra text/numbers, ball and mark fidelity, and the brief's hard rules.

The rolling-scene first attempt was rejected because the orange mark tile was skewed. Its replacement uses the correction included in its final prompt below.

Final PNGs were copied into this folder. The banner and promos were resampled with high-quality bicubic interpolation to the requested export dimensions; no text, objects, or other artwork were added after generation. Native generated dimensions were 1254 × 1254 (avatar), 2172 × 724 (banner), and 1672 × 941 (each promo).

| File | Final pixel size |
| --- | --- |
| afterkick-pfp-source.png | 1254 × 1254 |
| afterkick-banner-source.png | 1500 × 500 |
| afterkick-promo-lineup-source.png | 1920 × 1080 |
| afterkick-promo-roll-source.png | 1920 × 1080 |

## afterkick-pfp-source.png

Final prompt:

```text
Use case: ads-marketing. Create one finished square 1024x1024 PNG social avatar for Afterkick, using the attached brand references. Image 1 is the exact mark geometry: three identical parallel navy parallelogram stripes leaning right, equal widths and gaps, flat parallel top and bottom ends. Image 2 is the exact hero ball identity: a round white finely pebbled textured match ball, one curved dotted pale mint stitch seam, no panels, no printed logos. Image 3 supplies brand style only, do not copy its text.
Full-bleed flat orange #ff994c field. Very large perfectly spherical white ball centered in canvas, diameter about 72% of width. Beautiful tactile fine texture and subtle realistic dimensional lighting. Integrate the three navy #101935 slanted parallelogram stripes as one bold flat broadcast graphic across the lower third of the ball, centered, matching the reference mark precisely. Three stripes only, no distortions, no extra stripes. Keep the ball and all three entire stripes well inside a centered circular crop; keep corner areas empty orange. Strong silhouette and contrast that reads at 48 pixels. Minimal premium football broadcast art direction.
ABSOLUTELY NO TEXT, NO LETTERS, NO NUMBERS. No other symbols or logos, no third-party branding, no people, no UI, no watermark. Use the provided ball identity rather than a conventional black-and-white soccer ball. Output only the finished square image.
```

## afterkick-banner-source.png

Final prompt:

```text
Use case: ads-marketing. Create one final Afterkick social banner PNG. EXACT wide 3:1 aspect ratio, target 1500x500 pixels, edge-to-edge artwork. Attached reference 1 defines the brand mark: exactly three parallel navy #101935 parallelogram stripes leaning right on an orange #ff994c square. Reference 2 defines the ball: spherical white finely textured match ball with a dotted mint stitch seam, no conventional soccer panels or printed branding. Reference 3 defines the graphic football broadcast style, colors and heavy italic headline typography; do not reproduce its text.
BACKGROUND: broadcast blue #1c39ba pitch with very faint chalk pitch arcs, flat sophisticated broadcast graphics. BALL: one undistorted round white reference ball on right third, center about x=1210 y=240, diameter about 330 pixels, mid-flight, faint subtle motion trail toward the left, crisp visible mint dotted seam and fine texture. Entire ball safely inside frame.
LAYOUT using 1500x500 coordinates: keep all content within generous 65 pixel safe margins. Small orange-square mark followed by paper white AFTERKICK at upper left around x=70 y=65. Left headline starts around x=70 y=155; two compact single lines, heavy condensed italic UPPERCASE sans, first paper #f7f3e8 and second orange #ff994c. Headline must fit in left 960 pixels without colliding with ball. Supporting line below headline around x=210 y=350. Leave entire lower-left 170x170 pixel region (x 0-170, y 330-500) clear background for avatar overlap: no text, mark, ball or important elements there.
EXACT allowed text, once each, with exact spelling, case and punctuation:
AFTERKICK
PICK A SIDE.
PLAY THE LINEUP.
Coins on Elysium · perps on Hyperliquid
No other text or numbers. No pricing, returns, APY, guarantee, risk-free, audit or partnership claims. No third-party logos including Hyperliquid, Kinetiq, Uniswap. No real people, fake UI, watermark or extra symbols. Preserve exact three-stripe mark geometry and round ball identity. Deliver only the final 3:1 banner.
```

## afterkick-promo-lineup-source.png

Final prompt:

```text
Use case: ads-marketing. Generate a finished Afterkick football broadcast/match-programme promotion as a landscape PNG, exact 16:9 aspect ratio, target 1920x1080. Reference 1: exact logo geometry, three equally spaced identical navy #101935 right-leaning parallelogram stripes on an orange #ff994c square. Reference 2: preserve this ball identity, perfectly round white finely textured sphere with curved dotted mint stitches, no panels and no logos. Reference 3: graphic art direction and heavy condensed italic headline type only; do not copy its wording.
Rich broadcast blue #1c39ba background with faint large chalk pitch arcs and restrained subtle texture. Paper #f7f3e8, orange #ff994c and navy palette. Generous 90 pixel safe margins. Small exact orange-square mark plus AFTERKICK paper wordmark in top left. Strong two-line heavy condensed italic UPPERCASE headline on left half, line 1 paper and line 2 orange; fit both lines without overlap with the right card. Exact lines:
BUILD A LINEUP.
UP TO TEN PERPS.
Smaller clear paper sans supporting copy below, line break allowed:
Market, side and leverage, written into the coin
RIGHT: a large paper match-programme team-sheet card, tilted clockwise slightly by about 5 degrees, entirely within frame. Heading exactly TEAM SHEET in navy. Under heading exactly four neatly aligned rows with four small orange football jersey silhouettes in a left column. Each jersey bears just its row number in navy: 1, 2, 3, 4, once each in ascending order. To right of each jersey render its corresponding row in bold clean navy type, precise readable spacing and exact text:
BTC  LONG 5x
HYPE  LONG 3x
ETH  SHORT 2x
SOL  LONG 4x
Do not add column headings, badges, sponsor logos or any other card text. Use subtle horizontal rules to organize rows. One white reference ball resting at the lower left beside the card, about 330 pixels across, with realistic soft contact shadow; ball must not cover any words or jersey numbers. Premium editorial typography, sophisticated realistic paper and ball material, spare composition.
EXHAUSTIVE permitted writing: AFTERKICK; BUILD A LINEUP.; UP TO TEN PERPS.; Market, side and leverage, written into the coin; TEAM SHEET; BTC LONG 5x; HYPE LONG 3x; ETH SHORT 2x; SOL LONG 4x; jersey numbers 1, 2, 3, 4. Exact case: lowercase x in leverage. No extra text or numbers anywhere. No prices, returns, APY, guarantee, risk-free, audit or partnership claims. No third-party logos, no people, no fake UI, no watermarks. Undistorted ball, exact three-stripe mark. Deliver only final 16:9 art.
```

## afterkick-promo-roll-source.png

Final prompt:

```text
Use case: ads-marketing. Create a finished premium Afterkick football broadcast promotional PNG in exact 16:9 landscape, target 1920x1080. Attached reference 1 defines the exact brand mark: three identical parallel navy #101935 right-leaning parallelogram stripes on an orange #ff994c square, equal widths, equal gaps. Reference 2 defines our hero ball: perfectly round finely textured white match ball with a dotted pale mint stitch seam, no black panels, no logos. Reference 3 defines heavy condensed italic headline typography and broadcast graphic style only; do not copy its wording.
Night stadium tactics-board feel: deep navy #101935 and broadcast blue #1c39ba ground, very faint chalk pitch arcs, distant subtle stadium floodlights, no people or advertisements. Sophisticated cinematic lighting with clean legible graphic typography. Paper #f7f3e8 and orange #ff994c accents.
Upper left small exact orange-square mark plus paper AFTERKICK wordmark. Left upper-middle headline in two large strong lines, heavy condensed italic uppercase sans, exactly:
EVERY WIN
ROLLS THE BALL.
First line paper, second line orange. Below headline smaller clean paper sans, exact sentence:
Wins buy the coin and drop it to new traders
Keep all copy easily readable, away from scene objects, ample safe margins.
In lower half a single chalk path travels left to right in one graceful sweeping curve, passing through EXACTLY FIVE numbered circular tactics nodes in reading order: 1, 2, 3, 4, 5. Each number appears exactly once, centered in its own chalk circular ring. The entire five-node path is visible; no repeated or missing node. One reference ball rolling along the path, placed BETWEEN nodes 3 and 4 without covering any node or number. Modest motion blur on ground behind ball; ball itself crisp, spherical and finely textured with visible dotted mint seam. Far right after node 5, the chalk path terminates at a scatter of small softly glowing orange dots representing recipient wallets, abstract dots only, no wallet logos or additional labels. Node numbers clearly separate from orange dot scatter. Avoid additional disconnected paths or arrow diagrams.
EXHAUSTIVE allowed text: AFTERKICK; EVERY WIN; ROLLS THE BALL.; Wins buy the coin and drop it to new traders; the five node numerals 1, 2, 3, 4, 5. No other writing or numbers. No invented prices, returns, APY, guarantee, risk-free, audit or partnership claims. No third-party logos, no people, no fake UI, no watermark. Preserve undistorted ball and exactly three logo stripes. Deliver only final 16:9 art.
CORRECTION FOR THIS FINAL GENERATION: The small top-left logo tile MUST be a perfectly upright axis-aligned ORANGE SQUARE, with exactly horizontal top and bottom edges and exactly vertical left and right edges. Do not italicize, tilt, shear, warp, or perspectively transform the square. Only its three inner navy parallelogram stripes lean right. Match the orange square mark in reference 1 precisely. The wordmark can be italic but the square tile cannot. Maintain all other composition and exact writing requirements.
```


