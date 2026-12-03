# ADR 0001: Use OpenGame as a sidecar on our build output

**Date:** 2026-12-02 · **Status:** accepted

## Context
§3b asks whether each mission should run as an OpenGame draft (using its playtest/QA tools) or whether OpenGame should sit beside our Vite build. OpenGame drafts are single-entry `index.html` web games with deterministic exports, 50-tick validation and short headless playtests, sized for mini-games and playable ads. Our game is a multi-mission WebGPU/WebGL2 three.js + Rapier app that streams mission packs.

## Decision
Use OpenGame as a **sidecar**:
- The Vite/TS repo is the only source of truth for shipped code.
- For QA, point OpenGame at our production build (`dist/`). Where a tool needs a draft, copy a thin build of one mission into a throwaway draft in the OpenGame workspace. Never edit game code there.
- Use OpenGame for design docs and template study (Tidebreaker for three.js patterns), no-key media (Web Audio music, procedural sprites/textures, styled captions), validate/simulate/playtest, cover capture and trailers.
- Playwright (`tests/e2e`) stays the main automated playthrough harness for every mission branch.

## Configuration
- Checkout: `C:/Users/caseyn/tools/opengame`. Workspace: `C:/Users/caseyn/.opengame/workspace` (outside both repos).
- Studio port **4317**, to avoid clashing with Vite preview/Playwright on 4173.
- Telemetry is off (`OPENMOTION_TELEMETRY=0`, `DO_NOT_TRACK=1`).
- No paid provider keys are configured.

## Consequences
Nothing from OpenGame ships in the bundle, so the game needs no OpenGame credit (LOCKED DECISION: no AI tells). If we ever ship OpenGame code, credit its Apache-2.0 license in `CREDITS.md`.
