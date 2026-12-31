import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseDurationTextToSec,
  parseYtmArtistBrowsePayload,
  parseYtmArtistSearchResults,
} from './ytmusic-artist';

describe('ytmusic-artist parsers', () => {
  it('parses duration text accurately', () => {
    assert.equal(parseDurationTextToSec('3:45'), 225);
    assert.equal(parseDurationTextToSec('1:02:05'), 3725);
    assert.equal(parseDurationTextToSec(''), 0);
    assert.equal(parseDurationTextToSec('bad'), 0);
  });

  it('extracts artist channel browseId from Innertube search payload', () => {
    const payload = {
      contents: {
        items: [
          {
            musicResponsiveListItemRenderer: {
              navigationEndpoint: { browseEndpoint: { browseId: 'UCabc123indie' } },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Lifafa - Topic' }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Artist • 420K monthly audience' }] } } },
              ],
              thumbnail: {
                musicThumbnailRenderer: {
                  thumbnail: { thumbnails: [{ url: 'https://lh3.googleusercontent.com/img=w120-h120-l90-rj', width: 120 }] },
                },
              },
            },
          },
        ],
      },
    };
    const match = parseYtmArtistSearchResults(payload, 'Lifafa');
    assert.ok(match);
    assert.equal(match?.browseId, 'UCabc123indie');
    assert.equal(match?.name, 'Lifafa');
    assert.equal(match?.thumbnail, 'https://lh3.googleusercontent.com/img=w1000-h1000-l90-rj');
  });

  it('extracts songs, albums, and related artists from Innertube browse payload while filtering karaoke noise', () => {
    const payload = {
      header: {
        musicImmersiveHeaderRenderer: {
          title: { runs: [{ text: 'Lifafa' }] },
          thumbnail: {
            musicThumbnailRenderer: {
              thumbnail: { thumbnails: [{ url: 'https://lh3.googleusercontent.com/a=w226-h226-p-l90-rj', width: 226 }] },
            },
          },
        },
      },
      contents: {
        sections: [
          {
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: 'vid001' },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Jaago' }] } } },
                {
                  musicResponsiveListItemFlexColumnRenderer: {
                    text: {
                      runs: [
                        { text: 'Lifafa', navigationEndpoint: { browseEndpoint: { browseId: 'UCabc123indie' } } },
                        { text: ' • ' },
                        { text: 'Jaago', navigationEndpoint: { browseEndpoint: { browseId: 'MPREb_1' } } },
                      ],
                    },
                  },
                },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Jaago' }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: '4:12' }] } } },
              ],
            },
          },
          {
            musicResponsiveListItemRenderer: {
              playlistItemData: { videoId: 'vid002' },
              flexColumns: [
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Jaago (Karaoke Version)' }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: 'Karaoke Band' }] } } },
                { musicResponsiveListItemFlexColumnRenderer: { text: { runs: [{ text: '3:59' }] } } },
              ],
            },
          },
          {
            musicTwoRowItemRenderer: {
              title: { runs: [{ text: 'Superpower 2020' }] },
              subtitle: { runs: [{ text: 'Album • 2021' }] },
              navigationEndpoint: { browseEndpoint: { browseId: 'MPREb_super' } },
            },
          },
          {
            musicTwoRowItemRenderer: {
              title: { runs: [{ text: 'Peter Cat Recording Co.' }] },
              subtitle: { runs: [{ text: 'Artist' }] },
              navigationEndpoint: { browseEndpoint: { browseId: 'UCrel999' } },
            },
          },
        ],
      },
    };
    const res = parseYtmArtistBrowsePayload(payload, 'Lifafa', 'UCabc123indie');
    assert.equal(res.name, 'Lifafa');
    assert.equal(res.browseId, 'UCabc123indie');
    assert.equal(res.songs.length, 1);
    assert.equal(res.songs[0].title, 'Jaago');
    assert.equal(res.songs[0].durationSec, 252);
    assert.equal(res.songs[0].source, 'youtube');
    assert.equal(res.albums.length, 1);
    assert.equal(res.albums[0].title, 'Superpower 2020');
    assert.equal(res.albums[0].source, 'youtube_music');
    assert.equal(res.relatedArtists.length, 1);
    assert.equal(res.relatedArtists[0].name, 'Peter Cat Recording Co.');
    assert.equal(res.relatedArtists[0].source, 'youtube_music');
  });
});
