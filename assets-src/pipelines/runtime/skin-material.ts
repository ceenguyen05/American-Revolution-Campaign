/**
 * The skin material lives in the game: src/render/materials/skin.ts (E-15). This file only
 * re-exports it so the art pipeline's preview tool (tools/check_skin_shader.mjs, which
 * transpiles the src file on the fly) and the runtime typecheck use the same code.
 */
export * from '../../../src/render/materials/skin';
