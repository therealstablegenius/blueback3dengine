'use strict';
/**
 * Unit 04 generation provider interface (prompt/image -> mesh).
 * Adapter pattern, fail-closed: with no configured endpoint there is NO
 * generation — never a fake mesh passed off as provider output
 * (honest-machine rule, same as Ollama). Howard's call: which provider,
 * endpoint, and key (environment only, never in code/chat/files).
 *
 * Provider contract (HTTP JSON):
 *   POST {endpoint}
 *   { prompt?, imageRef?, seed, invariants: {...Unit 04 spec...} }
 *   -> 200 { mesh: {positions, normals?, uvs?, indices}, model }
 *      or { glbBase64, model }  (parsed back to mesh JSON by pipeline)
 */

const SPEC_INVARIANTS = Object.freeze({
  coordinateSystem: 'Y-up-RH-meters',
  pivot: 'bottom-center-origin',
  watertightManifold: true,
  pbr: 'metal-roughness-only',
  texturePOT: [2048, 1024],
  colorSpace: 'baseColor+emissive sRGB; normal/rough/metal/AO linear; OpenGL +Y normals',
  lodTriangles: { LOD0: [35000, 65000], LOD1: [12000, 18000], LOD2: [2500, 4500] },
  ormPacking: 'R=AO, G=Roughness 0.08-0.92, B=Metallic binary',
  maxPackageMB: 8,
});

class ProviderNotConfiguredError extends Error {
  constructor() {
    super('Unit 04 generation provider not configured: set '
      + 'BLUEBACK3D_PROVIDER_ENDPOINT (and BLUEBACK3D_PROVIDER_KEY if the '
      + 'provider needs one) in the environment. No fake generation.');
    this.code = 'PROVIDER_NOT_CONFIGURED';
  }
}

/**
 * createProvider({endpoint, apiKey, fetchImpl, model})
 * Returns {model, generate({prompt, imageRef, seed, dimensions})}.
 * Throws ProviderNotConfiguredError immediately if endpoint missing.
 */
function createProvider(options = {}) {
  const endpoint = options.endpoint
    || process.env.BLUEBACK3D_PROVIDER_ENDPOINT || null;
  if (!endpoint) throw new ProviderNotConfiguredError();
  const apiKey = options.apiKey || process.env.BLUEBACK3D_PROVIDER_KEY || null;
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  if (typeof fetchImpl !== 'function') {
    throw new Error('no fetch implementation available for provider adapter');
  }
  const model = options.model || 'provider-unspecified';
  return {
    model,
    endpoint,
    async generate({ prompt, imageRef, seed, dimensions }) {
      if (!prompt && !imageRef) {
        throw new Error('generate requires prompt or imageRef');
      }
      const res = await fetchImpl(endpoint, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          ...(apiKey ? { authorization: 'Bearer ' + apiKey } : {}),
        },
        body: JSON.stringify({
          prompt: prompt || null, imageRef: imageRef || null,
          seed, dimensions, invariants: SPEC_INVARIANTS,
        }),
      });
      if (!res.ok) {
        throw new Error(`provider HTTP ${res.status} — generation refused, `
          + 'no fallback mesh substituted');
      }
      const body = await res.json();
      if (body.mesh && Array.isArray(body.mesh.positions)
          && Array.isArray(body.mesh.indices)) {
        return { mesh: body.mesh, model: body.model || model, source: 'provider-mesh' };
      }
      if (body.glbBase64) {
        return { glb: Buffer.from(body.glbBase64, 'base64'),
          model: body.model || model, source: 'provider-glb' };
      }
      throw new Error('provider response has neither mesh nor glbBase64 — refused');
    },
  };
}

/**
 * Procedural recipe provider: honest local generation from a code recipe
 * (e.g. orbitalRelayPod). Labeled as procedural everywhere; it is NOT an
 * AI provider and never claims to be.
 */
function createRecipeProvider(recipeFn, model) {
  return {
    model: model || 'procedural-recipe',
    async generate({ seed }) {
      return { mesh: recipeFn(1.1), recipe: recipeFn, seed,
        model: model || 'procedural-recipe', source: 'procedural-recipe' };
    },
  };
}

module.exports = {
  createProvider, createRecipeProvider,
  ProviderNotConfiguredError, SPEC_INVARIANTS,
};
