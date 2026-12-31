import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractStructuredYouTubeVideos,
  normalizeTrackMatchText,
  scoreTrackMatch,
  selectVerifiedYouTubeCandidates,
  stripTrackTitleMetadataNoise,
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

  it('strips soundtrack metadata noise while preserving meaningful variants and matches Tokyo Drift', () => {
    const rawTokyo =
      'Tokyo Drift (Fast & Furious) - From "The Fast And The Furious: Tokyo Drift" Soundtrack';
    assert.equal(stripTrackTitleMetadataNoise(rawTokyo), 'Tokyo Drift (Fast & Furious)');
    assert.equal(stripTrackTitleMetadataNoise('Brother (Acoustic) [Official Video]'), 'Brother (Acoustic)');
    assert.equal(stripTrackTitleMetadataNoise('Blinding Lights (Remix) (feat. Rosalía)'), 'Blinding Lights (Remix)');
    assert.equal(stripTrackTitleMetadataNoise('Song (Slowed) - Theme From The Movie'), 'Song (Slowed)');
    assert.equal(stripTrackTitleMetadataNoise('Starboy (Original Motion Picture Soundtrack)'), 'Starboy');
    assert.equal(stripTrackTitleMetadataNoise('Track - Original Motion Picture Score'), 'Track');
    assert.equal(stripTrackTitleMetadataNoise('Track - Soundtrack'), 'Track');
    assert.equal(stripTrackTitleMetadataNoise('  "Tokyo Drift"  '), 'Tokyo Drift');

    const fullVariantMatch = scoreTrackMatch(
      { title: rawTokyo, artist: 'Teriyaki Boyz', durationSec: 255 },
      {
        title: 'Teriyaki Boyz - Tokyo Drift (Fast & Furious)',
        channelOrArtist: 'Teriyaki Boyz - Topic',
        durationSec: 255,
      },
    );
    assert.equal(fullVariantMatch.accepted, true);
    assert.ok(fullVariantMatch.score >= 100);

    const shortTitleMatch = scoreTrackMatch(
      { title: rawTokyo, artist: 'Teriyaki Boyz', durationSec: 255 },
      {
        title: 'Teriyaki Boyz - Tokyo Drift',
        channelOrArtist: 'Teriyaki Boyz',
        durationSec: 255,
      },
    );
    assert.equal(shortTitleMatch.accepted, true);
    assert.ok(shortTitleMatch.score >= 70);
  });

  it('preserves words ending in ft/feat and containing noise substrings while still stripping genuine metadata', () => {
    // Words ending in ft/feat followed by whitespace must never be truncated
    assert.equal(normalizeTrackMatchText('Taylor Swift - Cruel Summer'), 'taylor swift cruel summer');
    assert.equal(normalizeTrackMatchText('Tokyo Drift - Teriyaki Boyz'), 'tokyo drift teriyaki boyz');
    assert.equal(normalizeTrackMatchText('Tokyo Drift Teriyaki Boyz'), 'tokyo drift teriyaki boyz');
    assert.equal(normalizeTrackMatchText('Tokyo Drift (Fast & Furious)'), 'tokyo drift fast furious');
    assert.equal(normalizeTrackMatchText('Left Behind'), 'left behind');
    assert.equal(normalizeTrackMatchText('Soft Glow'), 'soft glow');
    assert.equal(normalizeTrackMatchText('Gift'), 'gift');
    assert.equal(normalizeTrackMatchText('Gift of Love'), 'gift of love');
    assert.equal(normalizeTrackMatchText('Defeat'), 'defeat');
    assert.equal(normalizeTrackMatchText('Defeat Me'), 'defeat me');
    assert.equal(normalizeTrackMatchText('Shift Focus'), 'shift focus');

    // Genuine feat/ft tokens must still strip cleanly
    assert.equal(normalizeTrackMatchText('Song feat. Guest'), 'song');
    assert.equal(normalizeTrackMatchText('Song ft Guest'), 'song');
    assert.equal(normalizeTrackMatchText('Song ft. Guest'), 'song');
    assert.equal(normalizeTrackMatchText('Song feat Guest'), 'song');
    assert.equal(normalizeTrackMatchText('Song (feat. Guest)'), 'song');
    assert.equal(normalizeTrackMatchText('Song (ft. Guest)'), 'song');
    assert.equal(normalizeTrackMatchText('Song (with Guest)'), 'song');
    assert.equal(stripTrackTitleMetadataNoise('Song (feat. Guest)'), 'Song');
    assert.equal(stripTrackTitleMetadataNoise('Song (ft. Guest)'), 'Song');
    assert.equal(stripTrackTitleMetadataNoise('Song (with Guest)'), 'Song');
    assert.equal(stripTrackTitleMetadataNoise('Song (From "Album")'), 'Song');

    // Parenthesized titles starting with noise prefixes must be preserved
    assert.equal(stripTrackTitleMetadataNoise('Song (Without You)'), 'Song (Without You)');
    assert.equal(stripTrackTitleMetadataNoise('Song (Fromage)'), 'Song (Fromage)');
    assert.equal(stripTrackTitleMetadataNoise('Song (Feather)'), 'Song (Feather)');
    assert.equal(normalizeTrackMatchText('Song (Without You)'), 'song without you');
    assert.equal(normalizeTrackMatchText('Song (Feather)'), 'song feather');
    assert.equal(normalizeTrackMatchText('Song (Lyrical)'), 'song lyrical');
    assert.equal(normalizeTrackMatchText('Song (Audiobook)'), 'song audiobook');
    assert.equal(normalizeTrackMatchText('Song (Videogame)'), 'song videogame');

    // End-to-end scoreTrackMatch checks for Swift/Drift and word-boundary variant checks
    const taylorMatch = scoreTrackMatch(
      { title: 'Cruel Summer', artist: 'Taylor Swift', durationSec: 178 },
      {
        title: 'Taylor Swift - Cruel Summer (Official Audio)',
        channelOrArtist: 'Taylor Swift - Topic',
        durationSec: 178,
      },
    );
    assert.equal(taylorMatch.accepted, true);
    assert.ok(taylorMatch.score >= 100);

    // Substring 'live' inside 'Oliver' must not suppress rejection of an actual Live variant
    const oliverLiveRejected = scoreTrackMatch(
      { title: 'Life Goes On', artist: 'Oliver Tree', durationSec: 162 },
      {
        title: 'Oliver Tree - Life Goes On (Live at Coachella)',
        channelOrArtist: 'Oliver Tree',
        durationSec: 162,
      },
    );
    assert.equal(oliverLiveRejected.accepted, false);

    // Substring 'live' inside 'Alive' / 'Deliver' and 'stems' inside 'Systems' must not cause false rejection
    const aliveAlbumAccepted = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'Starboy',
        channelOrArtist: 'The Weeknd',
        albumOrLabel: 'Alive Records',
        durationSec: 230,
      },
    );
    assert.equal(aliveAlbumAccepted.accepted, true);

    const systemsAlbumAccepted = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'Starboy',
        channelOrArtist: 'The Weeknd',
        albumOrLabel: 'Sound Systems',
        durationSec: 230,
      },
    );
    assert.equal(systemsAlbumAccepted.accepted, true);

    // Genuine 'stems' and 'remix'/'remixed' variants must still be rejected
    const stemsRejected = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'Starboy (Stems)',
        channelOrArtist: 'The Weeknd',
        durationSec: 230,
      },
    );
    assert.equal(stemsRejected.accepted, false);

    const remixedRejected = scoreTrackMatch(
      { title: 'Starboy', artist: 'The Weeknd', durationSec: 230 },
      {
        title: 'Starboy (Remixed)',
        channelOrArtist: 'The Weeknd',
        durationSec: 230,
      },
    );
    assert.equal(remixedRejected.accepted, false);
  });

  it('matches Messy by ROSÉ strictly and rejects unrelated Emily Rose / Esme Rose tracks', () => {
    const exactSaavn = scoreTrackMatch(
      { title: 'Messy', artist: 'ROSÉ', durationSec: 179 },
      { title: 'Messy', channelOrArtist: 'Rose', durationSec: 179 },
    );
    assert.equal(exactSaavn.accepted, true);

    const exactF1YouTube = scoreTrackMatch(
      { title: 'Messy', artist: 'ROSÉ', durationSec: 179 },
      {
        title: 'ROSÉ - Messy (From F1® The Movie) [Official Audio]',
        channelOrArtist: 'F1 The Album',
        durationSec: 179,
      },
    );
    assert.equal(exactF1YouTube.accepted, true);

    const wrongEmily = scoreTrackMatch(
      { title: 'Messy', artist: 'ROSÉ', durationSec: 174 },
      { title: 'Messy', channelOrArtist: 'Emily Rose', durationSec: 174 },
    );
    assert.equal(wrongEmily.accepted, false);

    const wrongEsme = scoreTrackMatch(
      { title: 'Messy', artist: 'ROSÉ', durationSec: 179 },
      { title: 'Messy', channelOrArtist: 'Esme Rose', durationSec: 179 },
    );
    assert.equal(wrongEsme.accepted, false);

    assert.ok(exactSaavn.score > exactF1YouTube.score - 20);
  });
});
