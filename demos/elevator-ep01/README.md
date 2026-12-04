# 3D 쇼츠 EP01: 엘리베이터 초고속 폐쇄 시스템 (improved)

This is `original.html` (the interactive three.js r128 preview) rebuilt as a deterministic 1080×1920 / 30 fps short that runs 16.5 s.
The story, the four documentary subtitle stages, the right-arm hydraulic piston, the red close button, the shattered panel and the stuck doors all come from the original.
The cast is now the three jelly friends from the character reference. Purple is the colleague running down the corridor.

```bash
python3 demos/elevator-ep01/audio.py
node harness/render.mjs demos/elevator-ep01 --workers 4
```

## What changed from the original

| original | now |
|---|---|
| Piston rod jumps to a hand-typed `position.set(-0.85, 0, 0.85)` | The turret calls `lookAt()` on the close button's `getWorldPosition()` and its normal. The rod extends `distanceTo()` minus the barrel length, so the ball tip touches the button face exactly. |
| Nothing happens to the button | The button travels in by the ball's real penetration along its normal, and the cap squashes. It springs back with `easeOutBack` and stays jammed in. Sparks fly from the measured hit point. |
| Orange moves along `0.3 + progress * 0.8` (linear) | Orange recoils along the ram axis with `easeOutBack`: squash on the kick, stretch in the air, squash on landing, then a dazed wobble with stars. |
| Shake uses `Math.random()` every frame | A deterministic, decaying micro-shake on the hit, and a softer one when the panel breaks. |
| Stages switch every 2.5 s with hard camera jumps | About 1.0× tempo. Camera moves blend with `easeOutCubic`. Hold beats: 0.6 s of eye contact, 0.5 s on the aim, 0.8 s of silence after the bang, then the reveal. |
| Time comes from `requestAnimationFrame` | Every frame is a pure function of `t` (`window.renderAt`), so the render is identical every time. |

Timing lives in `cues.json` (`T`, `camera`, `stages`, `lines`). The audio is synthesized from the same cues.
