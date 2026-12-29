# Case study rules

Katelyn's rules for every case study in Studio and on katelynwolfley.design. Follow them without being asked. The full list, with where each rule came from, is the project doc `claude/case-study-standards.md` on claude.ai; this file is the short version for anyone working in the code.

**In the code** means Studio applies it to every case study already. **When building** means it depends on the pictures and words, so check it each time.

## Layout

- **The Phyllo case study is the reference** ("From four searches to one message" on katelynwolfley.design). Every case study uses its page color (#fdfcfc), section titles (light, 26 to 36px, 22px on phones), paragraphs (16px on a 1.65 line, #67615a), small text (13 to 14px) and side menu (232px wide, chapters in small spaced letters, sections at 13px on a hairline, no chapter numbers). In the code (design-system.css, "Match the Phyllo case study"). Set Dec 29, 2026; it replaces the Dec 21 graphite paragraphs and the larger menu text.
- **One left edge.** Titles, paragraphs, pictures and painted boxes start on the same grid line at laptop, mid and phone widths. In the code (design-system.css, "one left edge").
- **The header stays centered.** Its picture runs the full section width so its edges line up with the sections below. No client or project name above the title. In the code. Don't left-align the header: Katelyn tried it and said no (Dec 29, 2026).
- **Even spacing in rows.** The header facts (Role, Platform, Year) have the same space between each one, whatever the length of the words. In the code.
- **Chapter titles never clip** a descender (y, g, p). In the code.
- **The ending** is "Thank you for reading." and two suggested case studies, each just its picture and title, no client or role, with room between them. In the code (EndMore.tsx).

## Visuals

- **App screens go in a phone frame with a status bar** (time, signal, Wi-Fi, battery), so they feel real. In the code: Studio's iPhone frame draws one when a screenshot's top strip is plain. When building pictures outside Studio, draw it in.
- **Components are clean, drawn images,** rebuilt from the real component at full sharpness. Never a cropped screenshot with stray background bands, cut shadows or half a neighbour showing. When building.
- **No boxes that don't need to be there.** Icons sit straight on the tile, not each in a white square. Less visual noise. When building.
- **Nothing near empty, nothing unnecessarily big.** A tile is sized to what's in it; a mostly blank tile or a giant single drawing goes. When building.
- **Building blocks first:** color, then the type scale, then components, then the screens they make. When building.
- **Whisper shadows only.** Soft, light and warm; never a muddy grey smudge. When building.
- **Show the motion.** When motion is part of the design, show components as short silent loops (MP4, not GIF) that follow the product's own motion rules. Frame one is the finished state, since that's the still people with reduced motion see. When building.
- **Small tiles go full width on phones** so nothing shrinks to a thumbnail. In the code.
- **A real prototype beats a video** of the same flow, when one exists. When building.

## Words

- **No redundancy.** A title and the text under it never say the same thing, and text doesn't repeat a picture.
- **Keep Katelyn's words.** Never invent a claim, a result, an order of events or research she didn't do.

## Phyllo

- **Always the updated food drawings:** every food on a cream tile #F3EEE6, whole foods on green #E4E8B8, the redrawn `food-produce-*` drawings (the old strawberry is a placeholder). Food drawings are icon-size tracings: never show one huge.
- **Macro ring colors are the app's:** protein #F0A8B8, carbs #D8C4A6, fat #B99A90, fiber #C9CF6E, empty track #EFEBE6.
- **Show whole foods as the example** (a banana or an apple) on food pages, not bread.
