import type { Playlist, Track } from './types';

// Zero pre-integrated songs: all catalog music is retrieved dynamically from the live backend (/api/catalog & /api/search)
export const INITIAL_TRACKS: Track[] = [];
export const INITIAL_PLAYLISTS: Playlist[] = [];

export const DISCOVER_CHANNELS = [
  { id: 'trending', label: 'Global Charts', subtitle: 'Live chart toppers retrieved from backend' },
  { id: 'electronic', label: 'Electronic & Synth', subtitle: 'Hi-Res studio electronic & club masters' },
  { id: 'hiphop', label: 'Hip-Hop & R&B', subtitle: 'Sub-bass calibrated contemporary releases' },
  { id: 'indie', label: 'Indie & Alt', subtitle: 'Analog guitars, shoegaze & modern indie' },
  { id: 'jazz', label: 'Jazz & Acoustic', subtitle: 'Wide dynamic range studio recordings' },
  { id: 'ambient', label: 'Focus & Ambient', subtitle: 'Deep concentration & atmospheric soundscapes' },
] as const;

export const HOUSEHOLD_MEMBERS = [
  { id: 'hh-1', name: 'xeno', role: 'Platinum Vault Owner', access: 'Full Control', device: 'macOS Studio · CoreAudio Exclusive' },
  { id: 'hh-2', name: 'Mina', role: 'Household Platinum', access: 'Listen Only', device: 'iOS · CarPlay Lossless' },
  { id: 'hh-3', name: 'Devon', role: 'Household Platinum', access: 'Listen Only', device: 'Android DAP · USB-DAC Direct' },
];
