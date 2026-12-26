// The settings on the menu and the pause screen, sound and full screen.
import { $ } from './tuning.js';
import { progress, saveProgress } from './progress.js';
import { level, state } from './world.js';
import { setMuted } from './sound.js';

export function setOption(name, value) {
  progress[name] = value;
  saveProgress();
  if (name === 'gentle' && level && state.mode === 'paused') level.gentle ||= value;   // turned on mid-run, it counts for the whole run
  syncOptions();
}
function syncOptions() {
  for (const el of document.querySelectorAll('[data-option]')) {
    if (el.type === 'checkbox') el.checked = progress[el.dataset.option];
    else el.value = progress[el.dataset.option];
  }
}
for (const slot of document.querySelectorAll('[data-options]')) slot.append($('optionsTemplate').content.cloneNode(true));
document.addEventListener('input', (e) => {
  const { option } = e.target.dataset;
  if (option) setOption(option, e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value));
});
syncOptions();
$('btnSound').addEventListener('click', () => setMuted(!progress.muted));
const fsTarget = document.documentElement;
if (!(fsTarget.requestFullscreen || fsTarget.webkitRequestFullscreen)) $('btnFull').hidden = true;
$('btnFull').addEventListener('click', () => {
  if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
  else (fsTarget.requestFullscreen || fsTarget.webkitRequestFullscreen).call(fsTarget)?.catch?.(() => {});
});
