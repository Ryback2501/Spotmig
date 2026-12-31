export interface FakeImage {
  readonly url: string
  readonly width: number | null
}

export interface FakeTrack {
  readonly type: 'track'
  readonly uri: string
  readonly name: string
  readonly artists: readonly { readonly name: string }[]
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

export interface FakeAccount {
  readonly accessToken: string
  readonly accountId: string
  readonly userId: string
  readonly playlists: readonly FakePlaylist[]
}
