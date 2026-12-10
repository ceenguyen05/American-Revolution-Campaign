import type {
  AudioBufferLike,
  AudioContextLike,
  BufferSourceLike,
  GainNodeLike,
  ListenerLike,
  NodeLike,
  ParamLike,
  PannerNodeLike,
} from '../../../src/audio/backend';

const param = (v = 1): ParamLike => ({ value: v });

class FakeNode implements NodeLike {
  connections: unknown[] = [];
  disconnected = false;
  connect(destination: unknown): unknown {
    this.connections.push(destination);
    return destination;
  }
  disconnect(): void {
    this.disconnected = true;
  }
}

export class FakeGain extends FakeNode implements GainNodeLike {
  gain = param(1);
}

export class FakePanner extends FakeNode implements PannerNodeLike {
  panningModel = 'equalpower';
  distanceModel = 'inverse';
  refDistance = 1;
  maxDistance = 10000;
  rolloffFactor = 1;
  positionX = param(0);
  positionY = param(0);
  positionZ = param(0);
}

export class FakeSource extends FakeNode implements BufferSourceLike {
  buffer: unknown = null;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  start(): void {
    this.started = true;
  }
  stop(): void {
    this.stopped = true;
  }
  /** The sound reached its end. */
  end(): void {
    this.stopped = true;
    this.onended?.();
  }
}

class FakeBuffer implements AudioBufferLike {
  constructor(
    readonly length: number,
    readonly sampleRate: number,
  ) {}
  channel: Float32Array | null = null;
  get duration(): number {
    return this.length / this.sampleRate;
  }
  copyToChannel(source: Float32Array): void {
    this.channel = source;
  }
}

/** A Web Audio stand-in that records what the backend builds. Starts suspended like a browser. */
export class FakeAudioContext implements AudioContextLike {
  state = 'suspended';
  readonly sampleRate = 8000;
  currentTime = 0;
  readonly destination = { name: 'destination' };
  readonly listener: ListenerLike & {
    positionX: ParamLike;
    positionY: ParamLike;
    positionZ: ParamLike;
    forwardX: ParamLike;
    forwardY: ParamLike;
    forwardZ: ParamLike;
  } = {
    positionX: param(0),
    positionY: param(0),
    positionZ: param(0),
    forwardX: param(0),
    forwardY: param(0),
    forwardZ: param(-1),
    upX: param(0),
    upY: param(1),
    upZ: param(0),
  };
  readonly gains: FakeGain[] = [];
  readonly panners: FakePanner[] = [];
  readonly sources: FakeSource[] = [];
  buffersMade = 0;
  closed = false;
  resumes = 0;

  resume(): PromiseLike<void> {
    this.resumes++;
    this.state = 'running';
    return Promise.resolve();
  }
  close(): PromiseLike<void> {
    this.closed = true;
    this.state = 'closed';
    return Promise.resolve();
  }
  createGain(): GainNodeLike {
    const g = new FakeGain();
    this.gains.push(g);
    return g;
  }
  createPanner(): PannerNodeLike {
    const p = new FakePanner();
    this.panners.push(p);
    return p;
  }
  createBufferSource(): BufferSourceLike {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  createBuffer(_channels: number, length: number, sampleRate: number): AudioBufferLike {
    this.buffersMade++;
    return new FakeBuffer(length, sampleRate);
  }
}

/** A running context (as after a gesture). */
export function runningContext(): FakeAudioContext {
  const c = new FakeAudioContext();
  c.state = 'running';
  return c;
}
