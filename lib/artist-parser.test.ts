import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  artistNamesMatchForLookup,
  parseArtistSegments,
  splitArtistNames,
  stripArtistChannelSuffix,
} from './artist-parser';

describe('artist-parser', () => {
  it('keeps single artist intact', () => {
    assert.deepEqual(splitArtistNames('The Weeknd'), ['The Weeknd']);
    assert.deepEqual(splitArtistNames('AC/DC'), ['AC/DC']);
    assert.deepEqual(splitArtistNames('Lil Nas X'), ['Lil Nas X']);
    assert.deepEqual(splitArtistNames('10,000 Maniacs'), ['10,000 Maniacs']);
  });

  it('splits comma, ampersand, x, and feature collaborations', () => {
    assert.deepEqual(splitArtistNames('The Weeknd, Playboi Carti'), ['The Weeknd', 'Playboi Carti']);
    assert.deepEqual(splitArtistNames('Drake & 21 Savage'), ['Drake', '21 Savage']);
    assert.deepEqual(splitArtistNames('Arijit Singh, Pritam & Amitabh Bhattacharya'), [
      'Arijit Singh',
      'Pritam',
      'Amitabh Bhattacharya',
    ]);
    assert.deepEqual(splitArtistNames('Post Malone feat. Swae Lee'), ['Post Malone', 'Swae Lee']);
    assert.deepEqual(splitArtistNames('Metro Boomin, Future ft. Kendrick Lamar'), [
      'Metro Boomin',
      'Future',
      'Kendrick Lamar',
    ]);
    assert.deepEqual(splitArtistNames('Marshmello x Bastille'), ['Marshmello', 'Bastille']);
    assert.deepEqual(splitArtistNames('ROSALÍA & The Weeknd'), ['ROSALÍA', 'The Weeknd']);
    assert.deepEqual(splitArtistNames('The Weeknd, The Kid LAROI'), ['The Weeknd', 'The Kid LAROI']);
    assert.deepEqual(splitArtistNames('Cartoon, Jéja, Daniel Levi'), ['Cartoon', 'Jéja', 'Daniel Levi']);
  });

  it('handles parenthetical features cleanly and preserves visual text', () => {
    const segments = parseArtistSegments('Post Malone (feat. Swae Lee & Quavo)');
    assert.equal(segments.map((s) => s.text).join(''), 'Post Malone (feat. Swae Lee & Quavo)');
    assert.deepEqual(
      segments.filter((s) => s.type === 'artist').map((s) => s.text),
      ['Post Malone', 'Swae Lee', 'Quavo'],
    );
  });

  it('protects known single artists containing commas or ampersands', () => {
    assert.deepEqual(splitArtistNames('Tyler, The Creator'), ['Tyler, The Creator']);
    assert.deepEqual(splitArtistNames('Tyler, The Creator, Kali Uchis'), [
      'Tyler, The Creator',
      'Kali Uchis',
    ]);
    assert.deepEqual(splitArtistNames('Bob Marley & The Wailers'), ['Bob Marley & The Wailers']);
    assert.deepEqual(splitArtistNames('Earth, Wind & Fire'), ['Earth, Wind & Fire']);
    assert.deepEqual(splitArtistNames('Sammy Davis, Jr., Count Basie'), [
      'Sammy Davis, Jr.',
      'Count Basie',
    ]);
  });

  it('strips channel suffixes and matches indie artist variants without substring false positives', () => {
    assert.equal(stripArtistChannelSuffix('Anuv Jain - Topic'), 'Anuv Jain');
    assert.equal(stripArtistChannelSuffix('Prateek Kuhad Official'), 'Prateek Kuhad');
    assert.equal(stripArtistChannelSuffix('Music'), 'Music');
    assert.equal(artistNamesMatchForLookup('Anuv Jain - Topic', 'Anuv Jain'), true);
    assert.equal(artistNamesMatchForLookup('AnuvJain', 'Anuv Jain'), true);
    assert.equal(artistNamesMatchForLookup('Florence and The Machine', 'Florence & The Machine'), true);
    assert.equal(artistNamesMatchForLookup('ROSALIA', 'ROSALÍA'), true);
    assert.equal(artistNamesMatchForLookup('Asian', 'Sia'), false);
    assert.equal(artistNamesMatchForLookup('Sabrina Carpenter', 'Sabrina'), false);
  });
});

