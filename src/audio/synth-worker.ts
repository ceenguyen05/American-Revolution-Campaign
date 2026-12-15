/**
 * Sound synthesis off the main thread. A take costs 15 to 190 ms of script, and rendering the
 * musket, mission and world sounds one per timer tick after the first click stalled the frame
 * loop for seconds. The backend posts `{ key, id, take, sampleRate }` and gets the samples back.
 */
import { impulse, type Space } from './space';
import { getRecipe } from './sounds';

interface Job {
  key: string;
  id: string;
  take: number;
  sampleRate: number;
  /** Set for a reverb impulse response: the place it answers for (`id` is then unused). */
  space?: Space;
}

const scope = self as unknown as {
  onmessage: ((e: { data: Job }) => void) | null;
  postMessage(message: unknown, transfer?: Transferable[]): void;
};

scope.onmessage = (e) => {
  const { key, id, take, sampleRate, space } = e.data;
  if (space !== undefined) {
    const [l, r] = impulse(space, sampleRate);
    scope.postMessage({ key, ir: [l, r] }, [l.buffer, r.buffer]);
    return;
  }
  const recipe = getRecipe(id);
  if (!recipe) {
    scope.postMessage({ key, samples: null });
    return;
  }
  const samples = recipe.render(sampleRate, take);
  scope.postMessage({ key, samples }, [samples.buffer]);
};
