import test from 'node:test';
import assert from 'node:assert/strict';
import {
  detectAudioMimeFromHeader,
  isCompleteHttpAudioResponse,
  minValidOfflineAudioBytes,
  normalizeAudioBlobMime,
  pruneUndersizedOfflineBlobs,
} from './offline-vault';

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

test('minValidOfflineAudioBytes scales floor by song duration and rejects tiny partial clips', () => {
  assert.equal(minValidOfflineAudioBytes(undefined), 262_144);
  assert.equal(minValidOfflineAudioBytes(200), 900_000);
  assert.equal(minValidOfflineAudioBytes(60), 384_000);
});

test('isCompleteHttpAudioResponse rejects 206 partial content, truncated bodies, and non-audio MIME types', () => {
  // Reject 206 Partial Content
  assert.equal(
    isCompleteHttpAudioResponse({
      status: 206,
      contentType: 'audio/mp4',
      contentLengthHeader: '5000000',
      actualBytes: 5_000_000,
      durationSec: 200,
    }),
    false,
  );
  // Reject truncated 720 KB file for a 200s track
  assert.equal(
    isCompleteHttpAudioResponse({
      status: 200,
      contentType: 'audio/mpeg',
      actualBytes: 720_896,
      durationSec: 200,
    }),
    false,
  );
  // Reject Content-Length mismatch (body dropped mid-transfer)
  assert.equal(
    isCompleteHttpAudioResponse({
      status: 200,
      contentType: 'audio/mp4',
      contentLengthHeader: '7500000',
      actualBytes: 2_500_000,
      durationSec: 200,
    }),
    false,
  );
  // Reject JSON/HTML error pages even if large
  assert.equal(
    isCompleteHttpAudioResponse({
      status: 200,
      contentType: 'text/html; charset=utf-8',
      actualBytes: 2_000_000,
      durationSec: 180,
    }),
    false,
  );
  // Accept complete full-length track
  assert.equal(
    isCompleteHttpAudioResponse({
      status: 200,
      contentType: 'audio/mp4',
      contentLengthHeader: '7500000',
      actualBytes: 7_500_000,
      durationSec: 200,
    }),
    true,
  );
});

test('pruneUndersizedOfflineBlobs returns empty summary cleanly outside browser IndexedDB', async () => {
  const result = await pruneUndersizedOfflineBlobs({ 'track-1': 200 });
  assert.deepEqual(result, { removedIds: [], keptCount: 0 });
});
