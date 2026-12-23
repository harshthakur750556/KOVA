import test from 'node:test';
import assert from 'node:assert/strict';
import { detectAudioMimeFromHeader, normalizeAudioBlobMime } from './offline-vault';

test('detectAudioMimeFromHeader identifies ADTS AAC, MP3 ID3/frame, MP4 ftyp, OGG, and WebM headers', () => {
  assert.equal(detectAudioMimeFromHeader(new Uint8Array([0xff, 0xf1, 0x50, 0x80])), 'audio/aac');
  assert.equal(detectAudioMimeFromHeader(new Uint8Array([0x49, 0x44, 0x33, 0x04])), 'audio/mpeg');
  assert.equal(detectAudioMimeFromHeader(new Uint8Array([0xff, 0xfb, 0x90, 0x00])), 'audio/mpeg');
  assert.equal(
    detectAudioMimeFromHeader(new Uint8Array([0x00, 0x00, 0x00, 0x20, 0x66, 0x74, 0x79, 0x70])),
    'audio/mp4',
  );
  assert.equal(detectAudioMimeFromHeader(new Uint8Array([0x4f, 0x67, 0x67, 0x53])), 'audio/ogg');
  assert.equal(detectAudioMimeFromHeader(new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])), 'audio/webm');
  assert.equal(detectAudioMimeFromHeader(new Uint8Array([0x66, 0x4c, 0x61, 0x43])), 'audio/flac');
});

test('normalizeAudioBlobMime corrects mislabeled MP4/ADTS/OGG/WebM blobs', async () => {
  const ftypBlob = new Blob(
    [new Uint8Array([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x4d, 0x34, 0x41, 0x20])],
    { type: 'audio/mpeg' },
  );
  const fixedMp4 = await normalizeAudioBlobMime(ftypBlob, 'https://example.com/song.mp3');
  assert.equal(fixedMp4.type, 'audio/mp4');

  const adtsBlob = new Blob([new Uint8Array([0xff, 0xf9, 0x50, 0x80, 0x01, 0x02])], {
    type: 'application/octet-stream',
  });
  const fixedAac = await normalizeAudioBlobMime(adtsBlob);
  assert.equal(fixedAac.type, 'audio/aac');

  const webmBlob = new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42])], {
    type: 'audio/mpeg',
  });
  const fixedWebm = await normalizeAudioBlobMime(webmBlob);
  assert.equal(fixedWebm.type, 'audio/webm');
});
