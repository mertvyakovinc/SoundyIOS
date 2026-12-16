export interface PinnedTrack {
  id?: string;
  title: string;
  artist: string;
  album?: string;
  duration?: string;
  cover: string;
  source: string;
  audioUrl?: string;
}

export interface UserPlaylist {
  id: string;
  title: string;
  cover: string;
  description?: string;
  createdAt: string;
  trackCount: number;
  tracks: any[];
}

export interface UserProfile {
  id: string;
  name: string;
  username: string;
  email?: string;
  bio: string;
  status: string;
  avatar: string;
  bannerGradient: string;
  badge: string;
  isOnline: boolean;
  pinnedTrack: PinnedTrack | null;
  likedTrackIds: string[];
  playlists: UserPlaylist[];
  stats: {
    tracksPlayed: number;
    hoursListened: number;
    favoriteGenre: string;
  };
}
