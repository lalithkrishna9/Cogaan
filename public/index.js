const slug = new URLSearchParams(location.search).get('e');
async function load() {
  if (!slug) {
    const list = await api('/events');
    $('#view').innerHTML = '<h1>Events</h1>' + list.map(e => `<a class="row" href="?e=${esc(e.slug)}">${e.poster ? `<img class="poster" src="${esc(e.poster)}" alt="">` : ''}<b>${esc(e.name)}</b><span>${esc(e.event_date)} ${esc(e.venue)}</span></a>`).join('');
    return;
  }
  const { event, rows, frozen } = await api('/board/' + encodeURIComponent(slug));
  $('#view').innerHTML = `<h1>${esc(event.name)}</h1>` + (frozen ? '<p>Standings are frozen until the prizes are announced.</p>' : '') + (!event.results_published ? '<p>Results are hidden for now.</p>' :
    `<div class="podium">${rows.slice(0, 3).map(r => `<div><div class="num">${r.rank}</div>${esc(r.full_name)}<div class="num">${r.total_points}</div></div>`).join('')}</div>` +
    rows.slice(3).map(r => `<div class="row player"><span class="num">${r.rank}</span><span style="flex:1">${esc(r.full_name)}<br><small>${esc(r.university_roll_number)}</small></span><span class="num">${r.total_points}</span></div>`).join(''));
  filter();
}
const filter = () => { const q = $('#q').value.toLowerCase(); document.querySelectorAll('.player').forEach(r => r.hidden = !r.textContent.toLowerCase().includes(q)); };
if (slug) {
  $('#view').insertAdjacentHTML('beforebegin', '<div class="tools"><input id="q" type="search" placeholder="Find a player below the top three"><button id="big">Big screen</button></div>');
  $('#q').oninput = filter;
  $('#big').onclick = () => { document.body.classList.add('big'); document.documentElement.requestFullscreen?.(); };
  document.onfullscreenchange = () => { if (!document.fullscreenElement) document.body.classList.remove('big'); };
}
load(); if (slug) setInterval(load, 5000);
