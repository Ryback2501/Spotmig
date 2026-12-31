import type { PlaylistToCopy } from '../engine/snapshot-playlists.ts'
import type { PageLanguage } from '../i18n/page-language.ts'
import { textButton } from './buttons.ts'
import { localizedElement } from './localized-element.ts'

export function playlistSuggestion(
  { playlist, entries }: PlaylistToCopy,
  pageLanguage: PageLanguage,
  choose: () => void,
): HTMLElement {
  const explanation = document.createElement('p')
  pageLanguage.follow(() => {
    explanation.textContent = pageLanguage.text('suggestion.explanation', {
      name: playlist.name,
      items: pageLanguage.countText('count.items', entries.length),
    })
  })
  const suggestion = document.createElement('div')
  suggestion.className = 'suggestion'
  suggestion.append(
    localizedElement('h3', 'suggestion.heading', pageLanguage),
    explanation,
    textButton('suggestion.choose', pageLanguage, choose),
  )
  return suggestion
}
