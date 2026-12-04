# 엘리베이터 눈치게임: 공학적으로 해결하는 법 (short-form 3-band version)

This is `original.html` (EP01), rebuilt in the "@인간일기장 / 테코마루" short-form layout. It is 1080×1920, 30 fps and 15.5 s long.

- **Top band (22%)**: a fixed two-line title in Black Han Sans (OFL). The first line is white and the second is gold.
- **Centre (56%)**: a 1:1, 1080×1080 WebGL viewport. It is a bright low-poly diorama with only the left and back walls, a key light and a floor shadow.
- **Bottom band (22%)**: a one-line subtitle in white on black. Below it, the speaker's minimal silhouette icon (orange, mint, purple) bounces on each syllable while the others dim.

Motion and contact are the same as `demos/elevator-ep01`. The piston calls `lookAt()` on the close button's `getWorldPosition()` and extends `distanceTo()`. The button goes in by the real penetration and lights up. The recoil uses `easeOutBack` with squash & stretch.

Comedy timing (`cues.json`):
- Hard cuts every 1.5–2.5 s, each with a small `easeOutCubic` push: quarter view → two-shot → machine close-up → side view of the hit → flying wide → wreck → door → sip.
- Hold beats:
  - 0.6 s of eye contact.
  - 0.5 s while Orange shows the piston off after pulling it out.
  - 0.7 s frozen right after the hit, with the button lit and nobody moving. Then the recoil throws Orange back.

```bash
python3 demos/elevator-ep01-shorts/audio.py
node harness/render.mjs demos/elevator-ep01-shorts --workers 4
```
