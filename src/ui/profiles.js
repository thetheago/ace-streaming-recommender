import { avatarHTML, escapeHTML } from './helpers.js'

// Tela "Quem está assistindo?"
export function createProfiles({ store, onSelect }) {
  const screen = document.getElementById('profiles')
  const list = document.getElementById('profileList')

  function render() {
    list.innerHTML = store.state.users
      .map(
        u => `
        <button class="profile" data-user-id="${u.id}">
          ${avatarHTML(u, 'avatar--xl')}
          <span class="profile__name">${escapeHTML(u.name)}</span>
          <span class="profile__meta">${u.history.length ? `${u.history.length} assistidos` : 'novo por aqui'}</span>
        </button>`,
      )
      .join('')
  }

  list.addEventListener('click', e => {
    const btn = e.target.closest('[data-user-id]')
    if (!btn) return
    onSelect(Number(btn.dataset.userId))
  })

  return {
    show() {
      render()
      screen.hidden = false
    },
    hide() {
      screen.hidden = true
    },
  }
}
