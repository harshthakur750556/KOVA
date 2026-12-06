import type { Playlist, Track } from './types';

export const INITIAL_TRACKS: Track[] = [
  { id: 'kova-01', title: 'Solstice Drift', artist: 'Klara Vey', album: 'Solstice Drift', year: 2024, durationSec: 248, codec: 'FLAC', bitDepth: 24, sampleRateKhz: 96, bitrateKbps: 2940, fileSizeBytes: 89_400_000, coverUrl: '/covers/solstice-drift.jpg', source: 'vault', synthPreset: 'solstice', liked: true, offlineCached: true, addedAt: '2025-11-18T10:15:00.000Z' },
  { id: 'kova-02', title: 'Warm Meridian', artist: 'Klara Vey', album: 'Solstice Drift', year: 2024, durationSec: 214, codec: 'FLAC', bitDepth: 24, sampleRateKhz: 96, bitrateKbps: 2810, fileSizeBytes: 76_200_000, coverUrl: '/covers/solstice-drift.jpg', source: 'vault', synthPreset: 'solstice', liked: false, offlineCached: true, addedAt: '2025-11-18T10:12:00.000Z' },
  { id: 'kova-03', title: 'Chrome Nocturne', artist: 'Soren Kael', album: 'Chrome Nocturne', year: 2025, durationSec: 276, codec: 'ALAC', bitDepth: 24, sampleRateKhz: 192, bitrateKbps: 4920, fileSizeBytes: 168_500_000, coverUrl: '/covers/chrome-nocturne.jpg', source: 'vault', synthPreset: 'chrome', liked: true, offlineCached: true, addedAt: '2025-11-16T18:40:00.000Z' },
  { id: 'kova-04', title: 'Anodized Pulse', artist: 'Soren Kael', album: 'Chrome Nocturne', year: 2025, durationSec: 196, codec: 'ALAC', bitDepth: 24, sampleRateKhz: 192, bitrateKbps: 4680, fileSizeBytes: 118_300_000, coverUrl: '/covers/chrome-nocturne.jpg', source: 'vault', synthPreset: 'chrome', liked: false, offlineCached: false, addedAt: '2025-11-16T18:35:00.000Z' },
  { id: 'kova-05', title: 'Velvet Static', artist: 'Mira Oden', album: 'Velvet Static', year: 2023, durationSec: 302, codec: 'DSD64', bitDepth: 1, sampleRateKhz: 2822.4, bitrateKbps: 5644, fileSizeBytes: 212_000_000, coverUrl: '/covers/velvet-static.jpg', source: 'vault', synthPreset: 'velvet', liked: true, offlineCached: true, addedAt: '2025-11-14T21:10:00.000Z' },
  { id: 'kova-06', title: 'Mineral Echoes', artist: 'Taro Nishida', album: 'Mineral Echoes', year: 2022, durationSec: 238, codec: 'WAV', bitDepth: 24, sampleRateKhz: 96, bitrateKbps: 4608, fileSizeBytes: 137_200_000, coverUrl: '/covers/mineral-echoes.jpg', source: 'vault', synthPreset: 'mineral', liked: false, offlineCached: false, addedAt: '2025-11-12T14:22:00.000Z' },
  { id: 'kova-07', title: 'Glass Meridian', artist: 'Anselm Rue', album: 'Glass Meridian', year: 2024, durationSec: 262, codec: 'FLAC', bitDepth: 24, sampleRateKhz: 88.2, bitrateKbps: 2690, fileSizeBytes: 88_900_000, coverUrl: '/covers/glass-meridian.jpg', source: 'spotify', externalUrl: 'https://open.spotify.com', synthPreset: 'meridian', liked: true, offlineCached: true, addedAt: '2025-11-10T09:00:00.000Z' },
  { id: 'kova-08', title: 'Tape Study No. 4', artist: 'Yuki Morita', album: 'Tape Study No. 4', year: 2021, durationSec: 189, codec: 'AIFF', bitDepth: 24, sampleRateKhz: 96, bitrateKbps: 4608, fileSizeBytes: 108_400_000, coverUrl: '/covers/tape-study.jpg', source: 'youtube', externalUrl: 'https://music.youtube.com', synthPreset: 'tape', liked: false, offlineCached: false, addedAt: '2025-11-08T16:45:00.000Z' },
  { id: 'kova-09', title: 'Sub-Zero Reel', artist: 'Yuki Morita', album: 'Tape Study No. 4', year: 2021, durationSec: 224, codec: 'FLAC', bitDepth: 16, sampleRateKhz: 44.1, bitrateKbps: 980, fileSizeBytes: 27_400_000, coverUrl: '/covers/tape-study.jpg', source: 'vault', synthPreset: 'tape', liked: false, offlineCached: true, addedAt: '2025-11-08T16:40:00.000Z' },
  { id: 'kova-10', title: 'Refraction Field', artist: 'Anselm Rue', album: 'Glass Meridian', year: 2024, durationSec: 245, codec: 'FLAC', bitDepth: 24, sampleRateKhz: 88.2, bitrateKbps: 2740, fileSizeBytes: 84_100_000, coverUrl: '/covers/glass-meridian.jpg', source: 'spotify', externalUrl: 'https://open.spotify.com', synthPreset: 'meridian', liked: false, offlineCached: false, addedAt: '2025-11-06T12:10:00.000Z' },
];

export const INITIAL_PLAYLISTS: Playlist[] = [
  { id: 'pl-reference', name: '24-Bit Reference Masters', description: 'Bit-perfect studio masters calibrated for planar headphones and studio monitors.', trackIds: ['kova-01', 'kova-03', 'kova-05', 'kova-06', 'kova-07'], createdAt: '2025-11-01T00:00:00.000Z', updatedAt: '2025-11-18T10:15:00.000Z' },
  { id: 'pl-offline-flight', name: 'Offline Flight Vault', description: 'Cached locally in IndexedDB for zero-signal playback.', trackIds: ['kova-01', 'kova-02', 'kova-03', 'kova-05', 'kova-07', 'kova-09'], createdAt: '2025-11-05T00:00:00.000Z', updatedAt: '2025-11-18T10:15:00.000Z' },
];

export const HOUSEHOLD_MEMBERS = [
  { id: 'hh-1', name: 'xeno', role: 'Vault Owner', access: 'Full Control', device: 'macOS Studio · CoreAudio Exclusive' },
  { id: 'hh-2', name: 'Mina', role: 'Household', access: 'Listen Only', device: 'iOS · CarPlay Lossless' },
  { id: 'hh-3', name: 'Devon', role: 'Household', access: 'Listen Only', device: 'Android DAP · USB-DAC Direct' },
];
