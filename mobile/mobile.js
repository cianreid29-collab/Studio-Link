'use strict'
const $ = (s) => document.querySelector(s)
let token = '',
  touch = false,
  selected = '',
  generation = 0,
  frame = '',
  signature = '',
  timer
const statusText = (message) => {
  $('#status').textContent = message
}
function clearImage(message = 'Écran non partagé') {
  $('#image').hidden = true
  $('#image').removeAttribute('src')
  if (frame) URL.revokeObjectURL(frame)
  frame = ''
  $('#blank').hidden = false
  $('#blank').textContent = message
}
function reset() {
  ++generation
  clearTimeout(timer)
  token = selected = signature = ''
  clearImage()
  $('nav').replaceChildren()
  $('#tracks').replaceChildren()
  $('h2').textContent = $('#title').textContent = $('#rights').textContent = ''
  $('#room').hidden = $('#exit').hidden = $('#station').hidden = true
  $('form').hidden = false
}
async function post(path, data = {}) {
  const controller = new AbortController()
  const cancel = setTimeout(() => controller.abort(), 5000)
  try {
    const r = await fetch('/' + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
      body: JSON.stringify(data),
      signal: controller.signal,
      cache: 'no-store',
      redirect: 'error',
    })
    if (!r.ok)
      throw Error(
        r.status === 403 ? 'Accès refusé ou expiré.' : 'Action refusée. Vérifie les droits du poste.',
      )
    if (r.status === 204) return null
    return await (path === 'image' ? r.blob() : r.json())
  } finally {
    clearTimeout(cancel)
  }
}
function leave() {
  if (token) void post('exit').catch(() => {})
  reset()
  statusText('')
}
$('#exit').onclick = leave
window.addEventListener('pagehide', leave)
document.addEventListener('visibilitychange', () => {
  if (document.hidden && token) leave()
})
$('form').onsubmit = async (e) => {
  e.preventDefault()
  const button = $('form button')
  button.disabled = true
  const g = ++generation
  try {
    const pair = await post('pair', { code: $('#code').value })
    if (g !== generation || document.hidden) return
    token = pair.token
    touch = pair.access === 'touch'
    $('#access').textContent = touch ? 'COMMANDES TACTILES' : 'CONSULTATION'
    $('form').hidden = true
    $('#room').hidden = $('#exit').hidden = false
    statusText('')
    poll(g)
  } catch {
    statusText('Connexion impossible. Vérifie le code mobile et la séance.')
  } finally {
    button.disabled = false
    $('#code').value = ''
  }
}
async function command(data) {
  if (!touch || !token) return
  statusText('')
  try {
    await post('act', data)
  } catch (e) {
    statusText(e.message)
  }
}
$('#ack').onclick = () => command({ type: 'seen', id: selected })
function draw(room) {
  $('#title').textContent = room.room
  const stations = room.stations
  const key = JSON.stringify(stations.map((s) => [s.id, s.name, s.help]))
  if (signature !== key) {
    signature = key
    $('nav').replaceChildren(
      ...stations.map((p) => {
        const b = document.createElement('button')
        b.textContent = p.name + (p.help === 'asked' ? ' · Aide' : p.help === 'seen' ? ' · Vue' : '')
        b.className = p.help
        b.dataset.id = p.id
        b.onclick = () => {
          if (selected !== p.id) {
            clearImage()
            $('#tracks').replaceChildren()
            $('#station').hidden = true
          }
          selected = p.id
          if (touch) void command({ type: 'focus', id: selected })
          update()
        }
        return b
      }),
    )
  }
  function update() {
    for (const b of $('nav').children) b.setAttribute('aria-pressed', String(b.dataset.id === selected))
  }
  update()
  const p = stations.find((s) => s.id === selected)
  $('#station').hidden = !p
  if (!p) {
    clearImage()
    $('#tracks').replaceChildren()
    $('h2').textContent = ''
    $('#rights').textContent = ''
    return
  }
  $('h2').textContent = p.name
  $('#ack').hidden = !touch || p.help !== 'asked'
  const allowed = touch && p.writable && room.focus === p.id
  $('#rights').textContent = !p.tracks?.length
    ? 'Live non partagé'
    : allowed
      ? 'Volumes autorisés · Relâcher pour appliquer'
      : 'Live en lecture seule'
  const list = $('#tracks')
  const tracks = p.tracks || []
  if (
    list.dataset.key !== JSON.stringify([p.id, tracks.map((t) => t.id)]) ||
    list.childElementCount !== tracks.length
  ) {
    list.dataset.key = JSON.stringify([p.id, tracks.map((t) => t.id)])
    list.replaceChildren(
      ...tracks.map((track) => {
        const label = document.createElement('label')
        const name = document.createElement('span')
        const slider = document.createElement('input')
        Object.assign(slider, { type: 'range', min: 0, max: 1, step: 0.001 })
        slider.onpointerdown = () => {
          slider.dataset.drag = '1'
        }
        slider.onpointerup =
          slider.onpointercancel =
          slider.onblur =
            () => {
              delete slider.dataset.drag
            }
        slider.oninput = () => {
          name.textContent = track.name + ' · ' + Math.round(slider.value * 100) + ' %'
        }
        slider.onchange = () => {
          if (!slider.disabled && selected === p.id)
            void command({ type: 'volume', id: p.id, track: track.id, value: Number(slider.value) })
        }
        label.append(name, slider)
        return label
      }),
    )
  }
  tracks.forEach((track, i) => {
    const label = list.children[i],
      slider = label.lastChild
    slider.disabled = !allowed || !track.writable
    if (!slider.dataset.drag || slider.disabled) {
      slider.value = track.volume
      label.firstChild.textContent = track.name + ' · ' + Math.round(track.volume * 100) + ' %'
    }
  })
  if (!p.screen) clearImage()
  return p
}
async function poll(g) {
  try {
    const room = await post('room')
    if (g !== generation) return
    const p = draw(room)
    if (p?.screen) {
      const data = await post('image', { id: p.id })
      if (g !== generation) return
      if (selected === p.id) {
        clearImage('En attente d’image…')
        if (data) {
          frame = URL.createObjectURL(data)
          $('#image').src = frame
          $('#image').hidden = false
          $('#blank').hidden = true
        }
      }
    }
    timer = setTimeout(() => poll(g), p?.screen ? 350 : 800)
  } catch {
    if (g === generation) {
      leave()
      statusText('Séance interrompue. Demande un nouveau code mobile.')
    }
  }
}
