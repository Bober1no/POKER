/* ============================================================
   main.js — Start screen, configuration, bootstrap
   ============================================================ */

const setupConfig = {
  humanName: 'Traveller',
  numOpponents: 3,
  startingChips: 2000,
  bigBlind: 20,
  humanAbility: 'mindseye'
};

function buildAbilityPicker() {
  const wrap = document.getElementById('ability-select');
  wrap.innerHTML = '';
  HUMAN_ABILITY_POOL.forEach((key, i) => {
    const a = ABILITIES[key];
    const el = document.createElement('div');
    el.className = 'ability-pick' + (key === setupConfig.humanAbility ? ' active' : '');
    el.style.setProperty('--apc', a.color);
    el.dataset.key = key;
    el.innerHTML = `
      <span class="ap-glyph">${a.glyph}</span>
      <div class="ap-name">${a.name}</div>
      <div class="ap-desc">${a.desc}</div>`;
    el.onclick = () => {
      setupConfig.humanAbility = key;
      document.querySelectorAll('.ability-pick').forEach((n) => n.classList.toggle('active', n === el));
      Sound.resume(); Sound.play('button');
    };
    wrap.appendChild(el);
  });
}

function buildOpponentsPreview() {
  const names = BOT_ORDER.slice(0, setupConfig.numOpponents).map((k) => {
    const p = PERSONALITIES[k];
    return `<b>${p.glyph} ${p.name}</b> — ${p.title}`;
  });
  document.getElementById('opponents-preview').innerHTML =
    'Facing: ' + names.join(' · ');
}

function wireSegments() {
  // opponents
  document.querySelectorAll('#opp-select button').forEach((b) => {
    b.onclick = () => {
      setupConfig.numOpponents = parseInt(b.dataset.val, 10);
      document.querySelectorAll('#opp-select button').forEach((n) => n.classList.toggle('active', n === b));
      buildOpponentsPreview();
      Sound.resume(); Sound.play('button');
    };
  });
  // stakes
  document.querySelectorAll('#stake-select button').forEach((b) => {
    b.onclick = () => {
      setupConfig.startingChips = parseInt(b.dataset.chips, 10);
      setupConfig.bigBlind = parseInt(b.dataset.bb, 10);
      document.querySelectorAll('#stake-select button').forEach((n) => n.classList.toggle('active', n === b));
      Sound.resume(); Sound.play('button');
    };
  });
}

function startGame() {
  setupConfig.humanName = (document.getElementById('name-input').value || 'Traveller').trim().slice(0, 14) || 'Traveller';
  const soundOn = document.getElementById('sound-check').checked;
  Sound.resume();
  Sound.setEnabled(soundOn);
  document.getElementById('btn-sound').textContent = soundOn ? '♪' : '♯';
  document.getElementById('btn-sound').classList.toggle('off', !soundOn);

  document.getElementById('start-screen').classList.add('hidden');
  document.getElementById('game').classList.remove('hidden');

  Sound.play('showdown');
  newGame({
    humanName: setupConfig.humanName,
    numOpponents: setupConfig.numOpponents,
    startingChips: setupConfig.startingChips,
    bigBlind: setupConfig.bigBlind,
    humanAbility: setupConfig.humanAbility
  });
}

window.addEventListener('DOMContentLoaded', () => {
  buildStarfield();
  buildAbilityPicker();
  buildOpponentsPreview();
  wireSegments();
  initGameControls();

  document.getElementById('start-btn').onclick = () => { Sound.resume(); Sound.play('button'); startGame(); };
  document.getElementById('sound-check').onchange = (e) => Sound.setEnabled(e.target.checked);

  // resume audio on first interaction (browsers require a gesture)
  const resumeOnce = () => { Sound.resume(); window.removeEventListener('pointerdown', resumeOnce); };
  window.addEventListener('pointerdown', resumeOnce);
});
