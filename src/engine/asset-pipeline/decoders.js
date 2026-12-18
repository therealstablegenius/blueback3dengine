'use strict';
/**
 * Draco/KTX2 decoder wiring for AxiomRenderEngine.
 * The engine already accepts options.decodersPath and points
 * DRACOLoader at `${decodersPath}draco/` and KTX2Loader at
 * `${decodersPath}basis/`. This module is the single source for that
 * path + the file inventory a host must serve. Hosting decision is
 * Howard's — see DECODER-HOSTING.md. Current pipeline packages are
 * uncompressed GLB, so decoders are only needed once Draco/KTX2
 * encoding is switched on; nothing here fakes compression.
 */

const THREE_PINNED_VERSION = '0.160.0'; // matches walkthrough/engine pin

const DECODER_FILES = Object.freeze({
  draco: Object.freeze([
    'draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js',
  ]),
  basis: Object.freeze([
    'basis_transcoder.js', 'basis_transcoder.wasm',
  ]),
});

/** options fragment for `new AxiomRenderEngine(container, decoderOptions())` */
function decoderOptions(basePath) {
  const decodersPath = basePath || '/decoders/';
  if (!decodersPath.endsWith('/')) {
    throw new Error('decodersPath must end with / (engine concatenates draco/ and basis/)');
  }
  return { decodersPath };
}

/** URLs a deployment must serve (200, correct MIME) for compressed assets. */
function requiredDecoderUrls(basePath) {
  const { decodersPath } = decoderOptions(basePath);
  return [
    ...DECODER_FILES.draco.map((f) => decodersPath + 'draco/' + f),
    ...DECODER_FILES.basis.map((f) => decodersPath + 'basis/' + f),
  ];
}

module.exports = {
  THREE_PINNED_VERSION, DECODER_FILES, decoderOptions, requiredDecoderUrls,
};
