export interface FakeImage {
  readonly url: string
  readonly width: number | null
}

export interface FakeTrack {
  readonly type: 'track'
  readonly uri: string
  readonly name: string | null
  readonly artists: readonly { readonly name: string | null }[]
  readonly album: { readonly images: readonly FakeImage[] }
}

export interface FakeEpisode {
  readonly type: 'episode'
  readonly uri: string
  readonly name: string
  readonly images: readonly FakeImage[]
}

export interface FakeEntry {
  readonly is_local: boolean
  readonly item: FakeTrack | FakeEpisode | null
}

export interface FakePlaylist {
  readonly id: string
  readonly name: string
  readonly description: string
  readonly public: boolean
  readonly collaborative: boolean
  readonly owner: { readonly id: string; readonly display_name: string }
  readonly images: readonly FakeImage[]
  readonly entries: readonly FakeEntry[]
}

export interface FakeAlbum {
  readonly type: 'album'
  readonly uri: string
  readonly name: string
  readonly artists: readonly { readonly name: string }[]
  readonly images: readonly FakeImage[]
}

export interface FakeArtist {
  readonly type: 'artist'
  readonly id: string
  readonly uri: string
  readonly name: string
  readonly images: readonly FakeImage[]
}

export interface FakeShow {
  readonly type: 'show'
  readonly uri: string
  readonly name: string
  readonly publisher: string
  readonly images: readonly FakeImage[]
}

export interface FakeAudiobook {
  readonly type: 'audiobook'
  readonly uri: string
  readonly name: string
  readonly authors: readonly { readonly name: string }[]
  readonly narrators: readonly { readonly name: string }[]
  readonly images: readonly FakeImage[]
}

export interface FakeLibrary {
  readonly tracks: readonly { readonly added_at: string; readonly track: FakeTrack | null }[]
  readonly albums: readonly { readonly added_at: string; readonly album: FakeAlbum }[]
  readonly artists: readonly FakeArtist[]
  readonly shows: readonly { readonly added_at: string; readonly show: FakeShow }[]
  readonly episodes: readonly { readonly added_at: string; readonly episode: FakeEpisode }[]
  readonly audiobooks: readonly FakeAudiobook[]
}

export interface FakeAccount {
  readonly accessToken: string
  readonly accountId: string
  readonly userId: string
  readonly displayName: string
  readonly playlists: readonly FakePlaylist[]
  readonly library: FakeLibrary
}
