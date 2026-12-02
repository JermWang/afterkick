AFTERKICK ROLLOUT PACKAGE

delivery/                 final files: pfp 1000, banner 1500x500, two 1920x1080 campaign graphics, mark SVG,
                          demo MP4 + VTT + transcript + poster, LAUNCH-COPY.txt, LAUNCH-GUIDE.txt (internal),
                          ART-DIRECTION-AND-PROMPTS.md, MANIFEST.json (sizes + sha256)
afterkick-launch-kit.zip  the public kit (everything in delivery/ except LAUNCH-GUIDE.txt and MANIFEST.json),
                          also served at /kit/afterkick-launch-kit.zip; the kit page is /kit
graphics/                 Codex image-generation sources, BRIEF.md (the brief), NOTES.md (final prompts), refs/
brand/                    afterkick-mark.svg
video/                    record-demo.mjs (Playwright, real UI, local Elysium fork, test wallet) and edit-demo.mjs
                          (ffmpeg: captions, intro/outro cards). Re-make the video:
                            npm run local:fork                       (prints the fork RPC)
                            node rollout/video/record-demo.mjs <fork rpc>
                            node rollout/video/edit-demo.mjs

Graphics: Codex CLI (headless, `codex exec`, built-in image generation) from graphics/BRIEF.md, checked by eye for
spelling, extra text and rule breaks. The demo states on screen that it was recorded on a local fork with a test wallet.
