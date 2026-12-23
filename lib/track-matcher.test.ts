import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractStructuredYouTubeVideos,
  scoreTrackMatch,
  selectVerifiedYouTubeCandidates,
} from './track-matcher';

describe('track-matcher', () => {
  it('accepts official topic or artist audio matches and rejects unrelated ads or songs', () => {
    const good = scoreTrackMatch(
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 200 },
      {
        title: 'The Weeknd - Blinding Lights (Official Audio)',
        channelOrArtist: 'The Weeknd - Topic',
        durationSec: 201,
      },
    );
    assert.equal(good.accepted, true);
    assert.ok(good.score >= 70);

    const unrelated = scoreTrackMatch(
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 200 },
      {
        title: 'Top 50 Viral Dance Mix 2026',
        channelOrArtist: 'Random DJ Channel',
        durationSec: 200,
      },
    );
    assert.equal(unrelated.accepted, false);

    const karaoke = scoreTrackMatch(
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 200 },
      {
        title: 'Blinding Lights - The Weeknd (Karaoke Version)',
        channelOrArtist: 'Sing King Karaoke',
        durationSec: 205,
      },
    );
    assert.equal(karaoke.accepted, false);

    const typeBeat = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'The Weeknd - Starboy (Type Beat / Beats Only)',
        channelOrArtist: 'ProdByBeats',
        durationSec: 229,
      },
    );
    assert.equal(typeBeat.accepted, false);

    const offVocal = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'The Weeknd - Starboy (Off Vocal / Backing Track)',
        channelOrArtist: 'The Weeknd',
        durationSec: 230,
      },
    );
    assert.equal(offVocal.accepted, false);

    const noVocals = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'The Weeknd - Starboy (Instrumental Without Vocals)',
        channelOrArtist: 'The Weeknd - Topic',
        durationSec: 230,
      },
    );
    assert.equal(noVocals.accepted, false);

    // Ensure legitimate song titles containing "Beat" are never falsely penalized
    const beatIt = scoreTrackMatch(
      { title: 'Beat It', artist: 'Michael Jackson', durationSec: 258 },
      {
        title: 'Michael Jackson - Beat It (Official Audio)',
        channelOrArtist: 'Michael Jackson - Topic',
        durationSec: 258,
      },
    );
    assert.equal(beatIt.accepted, true);
  });

  it('rejects wildly mismatched durations even if title looks similar', () => {
    const tooLong = scoreTrackMatch(
      { title: 'Midnight City', artist: 'M83', durationSec: 243 },
      {
        title: 'M83 - Midnight City (1 Hour Loop)',
        channelOrArtist: 'M83',
        durationSec: 3600,
      },
    );
    assert.equal(tooLong.accepted, false);

    const shortClip = scoreTrackMatch(
      { title: 'House of Memories', artist: 'Panic! At The Disco', durationSec: 208 },
      {
        title: 'Panic! At The Disco - House of Memories (30 second dashcam)',
        channelOrArtist: 'Random Fan',
        durationSec: 30,
      },
    );
    assert.equal(shortClip.accepted, false);

    const truncatedFragment = scoreTrackMatch(
      { title: 'House of Memories', artist: 'Panic! At The Disco', durationSec: 208 },
      {
        title: 'House of Memories - Panic! At The Disco',
        channelOrArtist: 'Panic! At The Disco',
        durationSec: 85,
      },
    );
    assert.equal(truncatedFragment.accepted, false);
  });

  it('extracts structured videoRenderers while ignoring adSlotRenderer promo videos and embedded </script> strings', () => {
    const mockData = {
      contents: {
        items: [
          {
            adSlotRenderer: {
              videoRenderer: {
                videoId: 'ad123456789',
                title: { runs: [{ text: 'Buy Headphones Now' }] },
                ownerText: { runs: [{ text: 'AdBrand' }] },
              },
            },
          },
          {
            videoRenderer: {
              videoId: 'fHI8X4OXluQ',
              title: { runs: [{ text: 'The Weeknd - Blinding Lights (Official Audio)' }] },
              ownerText: { runs: [{ text: 'The Weeknd' }] },
              descriptionSnippet: { runs: [{ text: '</script><div>literal script token inside json</div>' }] },
              lengthText: { simpleText: '3:22' },
            },
          },
          {
            videoRenderer: {
              videoId: '4NRXx6U8ABQ',
              title: { runs: [{ text: 'The Weeknd - Blinding Lights (Official Video)' }] },
              ownerText: { runs: [{ text: 'TheWeekndVEVO' }] },
              lengthText: { simpleText: '4:23' },
            },
          },
        ],
      },
    };
    const html = `<html><script>var ytInitialData = ${JSON.stringify(mockData)};</script></html>`;
    const extracted = extractStructuredYouTubeVideos(html);
    assert.equal(extracted.length, 2);
    assert.equal(extracted[0].videoId, 'fHI8X4OXluQ');
    assert.equal(extracted[0].durationSec, 202);
    assert.equal(extracted[1].videoId, '4NRXx6U8ABQ');

    const verified = selectVerifiedYouTubeCandidates(
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 200 },
      extracted,
    );
    assert.equal(verified.length, 2);
    assert.equal(verified[0].videoId, 'fHI8X4OXluQ');
  });

  it('rejects instrumental language tags, karaoke labels, ambient/velocity mixes, and hidden YouTube rips', () => {
    const instrumentalLang = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'Starboy',
        channelOrArtist: 'The Weeknd',
        durationSec: 230,
        language: 'instrumental',
      },
    );
    assert.equal(instrumentalLang.accepted, false);

    const zzangKaraoke = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'Starboy (Originally Performed by The Weeknd)',
        channelOrArtist: 'ZZang KARAOKE',
        durationSec: 231,
      },
    );
    assert.equal(zzangKaraoke.accepted, false);

    const ambientVersion = scoreTrackMatch(
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 200 },
      {
        title: 'Blinding Lights (ambient version)',
        channelOrArtist: 'The Weeknd',
        durationSec: 202,
      },
    );
    assert.equal(ambientVersion.accepted, false);

    const velocityMix = scoreTrackMatch(
      { title: 'Blinding Lights', artist: 'The Weeknd', durationSec: 200 },
      {
        title: 'The Weeknd - Blinding Lights (DJ Luciano Velocity Mix)',
        channelOrArtist: 'DJ Luciano',
        durationSec: 241,
      },
    );
    assert.equal(velocityMix.accepted, false);

    const hiddenMvRip = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'The Weeknd - Starboy ft. Daft Punk',
        channelOrArtist: 'RandomUploader',
        durationSec: 273,
        origFilename: 'The Weeknd - Starboy ft. Daft Punk (Official Video) [34Na4j8AVgA].wav',
      },
    );
    assert.equal(hiddenMvRip.accepted, false);
    assert.ok(hiddenMvRip.score < 75);
  });

  it('ranks duration-matched official audio above longer music video rips', () => {
    const officialAudio = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'The Weeknd - Starboy (Official Audio) ft. Daft Punk',
        channelOrArtist: 'The Weeknd - Topic',
        durationSec: 228,
      },
    );
    const mvRip = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'The Weeknd - Starboy ft. Daft Punk (Official Video)',
        channelOrArtist: 'TheWeekndVEVO',
        durationSec: 273,
      },
    );
    assert.equal(officialAudio.accepted, true);
    assert.ok(officialAudio.score > mvRip.score);
  });
});
