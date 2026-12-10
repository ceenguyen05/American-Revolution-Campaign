/**
 * A flat wall held in front of the camera at a set distance (E-24): the probe the view-model
 * depth test uses. The arms and gun have their own depth range (fp-view.ts), so a wall right
 * in front of the player never hides the muzzle; this puts a wall there so a pixel test can
 * see it. Debug only: `__game.command('fp', 'wall', metres | false)`.
 *
 * The plane is a child of the camera, so it keeps its distance whatever the player does. A
 * plane nearer than the camera's near plane (0.1 m) is clipped like any wall would be.
 */
import { Mesh, MeshBasicNodeMaterial, PlaneGeometry, type Object3D } from 'three/webgpu';

/** A green no sleeve, skin, wood or steel in the arms and gun looks like. */
const WALL_COLOR = 0x20c030;

export class FpWallProbe {
  private mesh: Mesh | null = null;

  constructor(private readonly camera: Object3D) {}

  /** Distance from the camera in metres, or null when no wall is up. */
  get distance(): number | null {
    return this.mesh ? -this.mesh.position.z : null;
  }

  /** Puts the wall `metres` in front of the camera (moves it if it is up already). */
  set(metres: number): void {
    if (!this.mesh) {
      const mesh = new Mesh(
        new PlaneGeometry(60, 60),
        new MeshBasicNodeMaterial({ color: WALL_COLOR }),
      );
      mesh.name = 'fp-wall-probe';
      mesh.frustumCulled = false;
      this.camera.add(mesh);
      this.mesh = mesh;
    }
    this.mesh.position.set(0, 0, -Math.max(0.001, metres));
  }

  clear(): void {
    const mesh = this.mesh;
    if (!mesh) return;
    this.camera.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as MeshBasicNodeMaterial).dispose();
    this.mesh = null;
  }
}
