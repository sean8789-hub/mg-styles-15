# 엘리베이터 눈치게임: 공학적으로 해결하는 법 (short-form 3-band version)

This is `original.html` (EP01), rebuilt in the "@인간일기장 / 테코마루" short-form layout. It is 1080×1920, 30 fps and 15.5 s long.

- **Top band (22%)**: a fixed two-line title in Black Han Sans (OFL). The first line is white and the second is gold.
- **Centre (56%)**: a 1:1, 1080×1080 WebGL viewport. It is a bright low-poly diorama with only the left and back walls, a key light and a floor shadow.
- **Bottom band (22%)**: the speaker's minimal silhouette icon (orange, mint, purple) bounces on each syllable while the others dim. There are no subtitles: `cues.json` → `lines` only drives the icon timing.
- **Clean video for CapCut**: no audio track (there is no audio code), and no fade-in or fade-out. Frame 0 and the last frame are fully visible.

Motion and contact are the same as `demos/elevator-ep01`. The piston calls `lookAt()` on the close button's `getWorldPosition()` and extends `distanceTo()`. The button goes in by the real penetration and lights up. The recoil uses `easeOutBack` with squash & stretch.

- **Laser**: a world-space line from the ball to the button face centre. Its end is 0 mm from the centre.
- **Contact**: at the hit the ball is 0 mm off centre. While pressing, the ram follows the button straight in along its normal for the full 12 mm, so it stays centred.
- **Mint's glasses**: each lens is centred on its eye and tilted to the head's surface normal there.
- **Mint's sips**: the arm and cup tilt are solved every frame so the straw tip ends about 6 mm in front of the mouth surface and never goes inside the head.

Comedy timing (`cues.json`):
- Hard cuts every 1.5–2.5 s, each with a small `easeOutCubic` push: quarter view → two-shot → machine close-up → side view of the hit → flying wide → wreck → door → sip.
- Hold beats:
  - 0.6 s of eye contact.
  - 0.5 s while Orange shows the piston off after pulling it out.
  - 0.7 s frozen right after the hit, with the button lit and nobody moving. Then the recoil throws Orange back.

```bash
node harness/render.mjs demos/elevator-ep01-shorts --workers 4 --noaudio
```
