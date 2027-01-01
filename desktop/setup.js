'use strict';
const q = new URLSearchParams(location.search), box = document.getElementById('address'), problem = document.getElementById('problem'), button = document.querySelector('button');
box.value = q.get('address') || ''; box.focus(); box.select();
if (q.get('problem')) { document.getElementById('intro').textContent = 'Your songbook can’t be reached just now.'; button.textContent = 'Try again'; problem.textContent = 'Check that this computer is on the same network as the server, and that the server is running.'; }
document.querySelector('form').onsubmit = async e => {
  e.preventDefault(); button.disabled = true; problem.textContent = 'Looking…';
  problem.textContent = await window.seisiun.connect(box.value); button.disabled = false;
};
