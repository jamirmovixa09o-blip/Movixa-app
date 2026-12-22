import { LocationTag } from '../types';

export const exploreCategories = [
  'For You',
  'Today Vibes',
  'Reels',
  'Travel & Nature',
  'Architecture',
  'Cafes & Food',
  'Music',
  'Streetwear',
  'Photography',
];

export const popularLocations: LocationTag[] = [
  { name: 'Gulshan 2, Dhaka', city: 'Dhaka', lat: 23.7925, lng: 90.4078 },
  { name: "Cox's Bazar Sea Beach", city: "Cox's Bazar", lat: 21.4272, lng: 91.9702 },
  { name: 'Banani 11, Dhaka', city: 'Dhaka', lat: 23.7937, lng: 90.4043 },
  { name: 'Hatirjheel Promenade', city: 'Dhaka', lat: 23.7667, lng: 90.4124 },
  { name: 'Saint Martin Island', city: 'Chittagong', lat: 20.6273, lng: 92.3225 },
  { name: 'Shibuya Crossing', city: 'Tokyo', lat: 35.6595, lng: 139.7004 },
  { name: 'Times Square', city: 'New York', lat: 40.758, lng: -73.9855 },
  { name: 'Oia, Santorini', city: 'Santorini', lat: 36.4618, lng: 25.3753 },
  { name: 'Eiffel Tower', city: 'Paris', lat: 48.8584, lng: 2.2945 },
  { name: 'Dubai Marina', city: 'Dubai', lat: 25.0805, lng: 55.1403 },
];

export const vibeMoodPresets = [
  { label: 'Today Vibe ✨', emoji: '✨', bg: 'from-fuchsia-600 to-pink-500' },
  { label: 'Chill Lo-Fi 🎧', emoji: '🎧', bg: 'from-indigo-600 to-purple-600' },
  { label: 'Coffee Time ☕', emoji: '☕', bg: 'from-amber-700 to-yellow-600' },
  { label: 'Gym Mode 💪', emoji: '💪', bg: 'from-red-600 to-orange-500' },
  { label: 'Wanderlust ✈️', emoji: '✈️', bg: 'from-sky-500 to-teal-500' },
  { label: 'Night Drive 🚗', emoji: '🚗', bg: 'from-slate-800 to-zinc-900' },
  { label: 'Art & Aesthetic 🎨', emoji: '🎨', bg: 'from-rose-500 to-purple-600' },
  { label: 'Coding Grind 💻', emoji: '💻', bg: 'from-emerald-600 to-cyan-600' },
];

export interface MusicTrackItem {
  id: string;
  title: string;
  artist: string;
  duration: string;
  coverUrl: string;
  genre: string;
  chordType: 'chill_lofi' | 'ambient' | 'synth_pop' | 'acoustic' | 'energetic';
}

export const musicTrackLibrary: MusicTrackItem[] = [
  {
    id: 'm_1',
    title: 'Original Audio',
    artist: 'No background track',
    duration: '0:30',
    coverUrl: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=200&q=80',
    genre: 'Original',
    chordType: 'ambient',
  },
];
