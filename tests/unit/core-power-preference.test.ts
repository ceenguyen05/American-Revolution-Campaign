import { describe, expect, it } from 'vitest';
import { powerPreferenceFor, probeWebGpu } from '../../src/core/capabilities/probe';

describe('power preference hint', () => {
  it('is left out on Windows, where Chrome ignores it and warns', () => {
    expect(powerPreferenceFor({ userAgentData: { platform: 'Windows' } })).toEqual({});
    expect(powerPreferenceFor({ platform: 'Win32' })).toEqual({});
    expect(
      powerPreferenceFor({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130' }),
    ).toEqual({});
  });

  it('is kept elsewhere', () => {
    const hint = { powerPreference: 'high-performance' };
    expect(powerPreferenceFor({ userAgentData: { platform: 'macOS' } })).toEqual(hint);
    expect(powerPreferenceFor({ platform: 'MacIntel' })).toEqual(hint);
    expect(powerPreferenceFor({ platform: 'Linux x86_64' })).toEqual(hint);
    expect(powerPreferenceFor(undefined)).toEqual(hint);
  });

  it('the WebGPU probe asks for an adapter without the option on Windows', async () => {
    const seen: unknown[] = [];
    const nav = (platform: string) => ({
      platform,
      gpu: {
        requestAdapter: async (o?: unknown) => {
          seen.push(o);
          return null;
        },
      },
    });
    await probeWebGpu(nav('Win32'));
    await probeWebGpu(nav('Linux x86_64'));
    expect(seen).toEqual([{}, { powerPreference: 'high-performance' }]);
  });
});
