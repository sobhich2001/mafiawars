// ============================================================
//  MAFIA WARS  -  single-file LAN server
//  Run:   node mafia.js
//  Then everyone on the same Wi-Fi opens:  http://<your-ip>:8080
//  (the program prints the exact address when it starts)
// ============================================================

const http = require('http');
const os = require('os');

// ws is bundled-checked below; if missing we tell the user how to install
let WebSocketServer;
try {
  WebSocketServer = require('ws').Server;
} catch (e) {
  console.error('\n[!] The "ws" library is not installed.');
  console.error('    Run this once in this folder:  npm install ws\n');
  process.exit(1);
}

const PORT = process.env.PORT || 8080;
const DAY_DURATION = 90;   // seconds for discussion + voting
const MIN_PLAYERS = 3;     // minimum players to start (set higher if you like)

// The game web page, embedded so this is a single file.
const PAGE = "<!DOCTYPE html>\n<html lang=\"en\">\n<head>\n<meta charset=\"UTF-8\">\n<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no\">\n<title>MAFIA WARS</title>\n<style>\n  :root{\n    --bg:#0c0c10; --panel:#16161d; --panel2:#1f1f29;\n    --accent:#cf6679; --accent2:#ffb74d; --good:#5ad17a; --bad:#ff5b6e;\n    --text:#f2f2f5; --muted:#8a8a96; --line:#2a2a36;\n  }\n  *{box-sizing:border-box; -webkit-tap-highlight-color:transparent;}\n  html,body{height:100%;}\n  body{\n    font-family:'Segoe UI',Tahoma,system-ui,sans-serif;\n    background:radial-gradient(1200px 600px at 50% -10%, #1a1620, var(--bg));\n    color:var(--text); margin:0; overflow:hidden;\n  }\n\n  /* ===== Landscape stage: rotate portrait devices ===== */\n  #stage{\n    position:fixed; inset:0;\n    display:flex; align-items:flex-start; justify-content:center;\n    overflow:auto;\n  }\n  .stage-inner{\n    width:100%; min-height:100%;\n    display:flex; flex-direction:column; align-items:center;\n    padding:16px;\n  }\n  /* When the device is taller than wide (portrait), rotate the whole app\n     so it always shows landscape. */\n  @media (max-aspect-ratio: 1/1){\n    #stage{\n      width:100vh; height:100vw;\n      transform:rotate(90deg);\n      transform-origin:top left;\n      left:100vw; top:0; position:absolute;\n    }\n  }\n\n  .container{max-width:760px; width:100%;}\n  h1{\n    text-align:center; color:var(--accent); letter-spacing:4px;\n    text-transform:uppercase; margin:6px 0 14px; font-size:28px;\n    text-shadow:0 0 18px rgba(207,102,121,.4);\n  }\n  .panel{\n    background:var(--panel); padding:18px 20px; border-radius:14px;\n    box-shadow:0 10px 30px rgba(0,0,0,.5); border:1px solid var(--line);\n  }\n  .screen{display:none;} .active{display:block; animation:fade .4s ease;}\n  @keyframes fade{from{opacity:0; transform:translateY(8px);} to{opacity:1;}}\n  input[type=text]{\n    width:100%; padding:13px; margin:8px 0; border:1px solid var(--line);\n    border-radius:10px; background:#0f0f15; color:#fff; font-size:16px;\n  }\n  button{\n    width:100%; background:linear-gradient(180deg,var(--accent),#b5566a);\n    color:#fff; border:none; padding:14px; font-weight:700; font-size:16px;\n    border-radius:10px; cursor:pointer; transition:.2s; margin-top:10px;\n    letter-spacing:.5px;\n  }\n  button:hover{filter:brightness(1.08);} button:active{transform:scale(.98);}\n  button.secondary{background:linear-gradient(180deg,#3a3a48,#2a2a36);}\n  .box{\n    background:var(--panel2); padding:14px; border-radius:10px;\n    border-left:5px solid var(--accent); margin:12px 0; font-size:16px;\n    text-align:center; line-height:1.5;\n  }\n  .box.good{border-color:var(--good);} .box.bad{border-color:var(--bad);}\n  .box.role{font-size:21px; font-weight:800; letter-spacing:1px;}\n  .role.mafia{color:var(--bad); border-color:var(--bad);}\n  .role.civ{color:var(--good); border-color:var(--good);}\n  .grid{list-style:none; padding:0; margin:0; display:grid;\n    grid-template-columns:1fr 1fr 1fr; gap:10px;}\n  .card{\n    background:var(--panel2); padding:12px; border-radius:10px;\n    text-align:center; border:2px solid transparent; font-size:15px;\n    word-break:break-word;\n  }\n  .card.host{border-color:var(--accent2);}\n  .card.click{cursor:pointer;}\n  .card.selected{border-color:var(--accent); background:#3a2226;}\n  #timer{font-size:24px; font-weight:800; color:var(--accent2);\n    text-align:center; margin:10px 0;}\n  .sub{color:var(--muted); text-align:center; font-size:13px; margin:6px 0;}\n  .pill{display:inline-block; background:#0f0f15; border:1px solid var(--line);\n    border-radius:20px; padding:4px 12px; font-size:13px; color:var(--muted);\n    margin:4px auto;}\n\n  /* ===== Intro splash with zoom-in text ===== */\n  #intro{\n    position:fixed; inset:0; z-index:50;\n    background:radial-gradient(900px 500px at 50% 40%, #1a1620, #060608);\n    display:flex; align-items:center; justify-content:center;\n    overflow:hidden;\n  }\n  #intro .credit{\n    font-size:clamp(28px, 8vmin, 64px); font-weight:800; letter-spacing:3px;\n    color:#fff; text-align:center; opacity:0; line-height:1.25;\n    padding:0 18px; max-width:95vw;\n    text-shadow:0 0 30px rgba(207,102,121,.55);\n    transform:scale(.2);\n    animation:zoomIn 2.6s cubic-bezier(.18,.7,.2,1) forwards;\n  }\n  #intro .credit .accent{color:var(--accent); display:inline-block;}\n  @keyframes zoomIn{\n    0%   {opacity:0; transform:scale(.2); filter:blur(8px); letter-spacing:14px;}\n    55%  {opacity:1; transform:scale(1.08); filter:blur(0); letter-spacing:3px;}\n    70%  {transform:scale(1);}\n    85%  {opacity:1;}\n    100% {opacity:0; transform:scale(1.04);}\n  }\n  #intro.hide{display:none;}\n  /* subtle drifting glow behind the text */\n  #intro .glow{position:absolute; width:60vw; height:60vw; border-radius:50%;\n    background:radial-gradient(circle, rgba(207,102,121,.18), transparent 60%);\n    animation:floatGlow 6s ease-in-out infinite alternate;}\n  @keyframes floatGlow{from{transform:translate(-8%, -6%);} to{transform:translate(8%, 6%);}}\n</style>\n</head>\n<body>\n\n<!-- INTRO SPLASH -->\n<div id=\"intro\">\n  <div class=\"glow\"></div>\n  <div class=\"credit\">Created by <span class=\"accent\">Sobhi Ch</span></div>\n</div>\n\n<div id=\"stage\"><div class=\"stage-inner\">\n<div class=\"container\">\n  <h1>Mafia Wars</h1>\n\n  <!-- JOIN -->\n  <div id=\"join-screen\" class=\"screen panel active\">\n    <div class=\"sub\">Pick a name to join the game.</div>\n    <input type=\"text\" id=\"username\" placeholder=\"Your name\" maxlength=\"16\">\n    <button onclick=\"joinGame()\">Join Game</button>\n    <div id=\"join-msg\" class=\"sub\"></div>\n  </div>\n\n  <!-- LOBBY -->\n  <div id=\"lobby-screen\" class=\"screen panel\">\n    <div class=\"box\">Waiting Room — <span id=\"player-count\">0</span> players</div>\n    <ul id=\"lobby-list\" class=\"grid\"></ul>\n    <div id=\"lobby-hint\" class=\"sub\"></div>\n    <button id=\"start-btn\" style=\"display:none;\" onclick=\"startGame()\">Start Game</button>\n  </div>\n\n  <!-- GAME -->\n  <div id=\"game-screen\" class=\"screen panel\">\n    <div id=\"role-reveal\" class=\"box role\">Assigning role…</div>\n    <div id=\"state-msg\" class=\"box\">Get ready…</div>\n    <div id=\"timer\"></div>\n    <div id=\"board-label\" class=\"sub\" style=\"display:none;\">Players</div>\n    <div id=\"action-board\" class=\"grid\"></div>\n    <button id=\"action-btn\" style=\"display:none;\" onclick=\"submitAction()\">Confirm</button>\n  </div>\n\n  <!-- OVER -->\n  <div id=\"over-screen\" class=\"screen panel\">\n    <div id=\"over-msg\" class=\"box role\">Game Over</div>\n    <div id=\"over-detail\" class=\"sub\"></div>\n    <button id=\"newgame-btn\" style=\"display:none;\" onclick=\"newGame()\">Start New Game</button>\n    <button class=\"secondary\" onclick=\"location.reload()\">Leave</button>\n  </div>\n</div>\n</div></div>\n\n<script>\nlet socket=null, myName=\"\", myRole=\"Civilian\", selected=null, isHost=false;\nlet timerInt=null, audioCtx=null;\n\nfunction $(id){return document.getElementById(id);}\nfunction screen(id){\n  document.querySelectorAll('.screen').forEach(s=>s.classList.remove('active'));\n  $(id).classList.add('active');\n}\n\n/* ---------- Intro: hide after the zoom animation ---------- */\nwindow.addEventListener('load', ()=>{\n  setTimeout(()=>{ const i=$('intro'); if(i) i.classList.add('hide'); }, 2700);\n});\n\n/* ---------- Sounds (synthesized, no files) ---------- */\nfunction initAudio(){\n  if(!audioCtx){\n    try{ audioCtx = new (window.AudioContext||window.webkitAudioContext)(); }catch(e){}\n  }\n  if(audioCtx && audioCtx.state==='suspended') audioCtx.resume();\n}\nfunction playKillSound(){\n  if(!audioCtx) return;\n  const t=audioCtx.currentTime;\n  const o=audioCtx.createOscillator(), g=audioCtx.createGain();\n  o.type='sine'; o.frequency.setValueAtTime(140,t);\n  o.frequency.exponentialRampToValueAtTime(40,t+0.6);\n  g.gain.setValueAtTime(0.0001,t);\n  g.gain.exponentialRampToValueAtTime(0.5,t+0.03);\n  g.gain.exponentialRampToValueAtTime(0.0001,t+0.9);\n  o.connect(g); g.connect(audioCtx.destination);\n  o.start(t); o.stop(t+0.95);\n  const o2=audioCtx.createOscillator(), g2=audioCtx.createGain();\n  o2.type='triangle'; o2.frequency.setValueAtTime(90,t+0.1);\n  o2.frequency.exponentialRampToValueAtTime(30,t+0.7);\n  g2.gain.setValueAtTime(0.0001,t+0.1);\n  g2.gain.exponentialRampToValueAtTime(0.4,t+0.14);\n  g2.gain.exponentialRampToValueAtTime(0.0001,t+0.9);\n  o2.connect(g2); g2.connect(audioCtx.destination);\n  o2.start(t+0.1); o2.stop(t+0.95);\n}\nfunction playWhistle(){\n  if(!audioCtx) return;\n  const t=audioCtx.currentTime;\n  const o=audioCtx.createOscillator(), g=audioCtx.createGain();\n  o.type='square'; o.frequency.setValueAtTime(1800,t);\n  const lfo=audioCtx.createOscillator(), lfoG=audioCtx.createGain();\n  lfo.frequency.setValueAtTime(28,t); lfoG.gain.setValueAtTime(120,t);\n  lfo.connect(lfoG); lfoG.connect(o.frequency);\n  g.gain.setValueAtTime(0.0001,t);\n  g.gain.exponentialRampToValueAtTime(0.25,t+0.02);\n  g.gain.setValueAtTime(0.25,t+0.5);\n  g.gain.exponentialRampToValueAtTime(0.0001,t+0.75);\n  o.connect(g); g.connect(audioCtx.destination);\n  lfo.start(t); o.start(t);\n  o.stop(t+0.78); lfo.stop(t+0.78);\n}\n\n/* ---------- Connection (auto, no IP typing) ---------- */\nfunction joinGame(){\n  initAudio();\n  myName=$('username').value.trim();\n  if(!myName){ $('join-msg').textContent='Please enter a name.'; return; }\n  $('join-msg').textContent='Connecting…';\n  const proto = location.protocol==='https:' ? 'wss' : 'ws';\n  const url = proto+'://'+location.host;\n  try{ socket=new WebSocket(url); }\n  catch(e){ $('join-msg').textContent='Connection failed.'; return; }\n\n  socket.onopen=()=> socket.send(JSON.stringify({type:'join', name:myName}));\n  socket.onerror=()=> $('join-msg').textContent='Could not reach the game server.';\n  socket.onclose=()=>{ if(!$('over-screen').classList.contains('active'))\n    $('join-msg').textContent='Disconnected from server.'; };\n  socket.onmessage=handleMessage;\n}\n\nfunction handleMessage(ev){\n  const d=JSON.parse(ev.data);\n  switch(d.type){\n    case 'joined': myName=d.name; screen('lobby-screen'); break;\n    case 'rejected': $('join-msg').textContent=d.reason; break;\n    case 'lobbyUpdate': updateLobby(d); break;\n    case 'gameStarted': onGameStart(d); break;\n    case 'nightPhase': onNight(d); break;\n    case 'dayPhase': onDay(d); break;\n    case 'voteResult': onVoteResult(d); break;\n    case 'gameOver': onGameOver(d); break;\n  }\n}\n\nfunction updateLobby(d){\n  isHost=d.isHost;\n  $('player-count').textContent=d.players.length;\n  $('lobby-list').innerHTML=d.players.map(p=>\n    `<li class=\"card ${p.isHost?'host':''}\">${p.name}${p.isHost?' \\u{1F451}':''}</li>`).join('');\n  if(isHost){\n    $('start-btn').style.display=d.canStart?'block':'none';\n    $('lobby-hint').textContent=d.canStart\n      ? 'You are the Host. Press Start when everyone has joined.'\n      : 'You are the Host. Waiting for more players…';\n  }else{\n    $('start-btn').style.display='none';\n    $('lobby-hint').textContent='Waiting for the Host to start the game…';\n  }\n}\n\nfunction onGameStart(d){\n  screen('game-screen');\n  myRole=d.role; selected=null;\n  const r=$('role-reveal');\n  r.className='box role '+(myRole==='Mafia'?'mafia':'civ');\n  r.textContent='YOUR ROLE: '+myRole.toUpperCase();\n  $('state-msg').className='box';\n  $('state-msg').textContent = myRole==='Mafia'\n    ? 'You are the Mafia. Blend in. Eliminate the town one by one.'\n    : 'You are a Civilian. Find the Mafia before it is too late.';\n  $('action-board').innerHTML='';\n  $('board-label').style.display='none';\n  $('action-btn').style.display='none';\n  $('timer').textContent='';\n}\n\nfunction onNight(d){\n  selected=null;\n  $('action-btn').style.display='none';\n  $('board-label').style.display='block';\n  clearTimer();\n  if(myRole==='Mafia'){\n    $('state-msg').className='box bad';\n    $('state-msg').innerHTML='\\u{1F319} <b>NIGHT</b><br>Choose a player to eliminate.';\n    populate(d.alivePlayers, true);\n  }else{\n    $('state-msg').className='box';\n    $('state-msg').innerHTML='\\u{1F319} <b>NIGHT</b><br>Everyone, close your eyes. The Mafia is choosing…';\n    populate(d.alivePlayers, false);\n  }\n}\n\nfunction onDay(d){\n  selected=null;\n  if(d.killed) playKillSound();\n  $('state-msg').className='box';\n  const killedTxt = d.killed\n    ? `\\u{1F480} <b>${d.killed}</b> was killed last night.`\n    : 'No one was killed last night.';\n  $('state-msg').innerHTML=`\\u2600\\uFE0F <b>DAY</b><br>${killedTxt}<br>Discuss, then vote out who you suspect.`;\n  $('board-label').style.display='block';\n  $('board-label').textContent='Vote to eliminate';\n  populate(d.alivePlayers, true);\n  startTimer(d.duration);\n}\n\nfunction onVoteResult(d){\n  clearTimer();\n  if(d.wasMafia) playWhistle();\n  $('action-board').innerHTML='';\n  $('board-label').style.display='none';\n  $('action-btn').style.display='none';\n  const box=$('state-msg');\n  box.className='box '+(d.wasMafia?'good':'bad');\n  box.innerHTML='\\u{1F5F3}\\uFE0F '+d.message;\n}\n\nfunction onGameOver(d){\n  clearTimer();\n  screen('over-screen');\n  const m=$('over-msg');\n  m.className='box role '+(d.winner==='CIVILIANS'?'civ':'mafia');\n  m.textContent=(d.winner==='CIVILIANS'?'CIVILIANS WIN':'MAFIA WINS');\n  $('over-detail').innerHTML=`${d.message}<br><span class=\"pill\">The Mafia was: ${d.mafiaName}</span>`;\n  $('newgame-btn').style.display=isHost?'block':'none';\n}\n\nfunction populate(players, interactive){\n  const board=$('action-board'); board.innerHTML='';\n  players.forEach(p=>{\n    const div=document.createElement('div');\n    div.className='card';\n    div.textContent = p.name + (p.name===myName ? ' (you)' : '');\n    if(interactive && p.name!==myName){\n      div.classList.add('click');\n      div.onclick=()=>{\n        document.querySelectorAll('#action-board .card').forEach(c=>c.classList.remove('selected'));\n        div.classList.add('selected');\n        selected=p.name;\n        $('action-btn').style.display='block';\n        $('action-btn').textContent = (myRole==='Mafia' && isNight()) ? 'Confirm Kill' : 'Confirm Vote';\n      };\n    }\n    board.appendChild(div);\n  });\n}\nfunction isNight(){ return $('state-msg').innerHTML.includes('NIGHT'); }\n\nfunction submitAction(){\n  if(!selected){ alert('Select a player first.'); return; }\n  socket.send(JSON.stringify({type:'action', target:selected}));\n  $('action-btn').style.display='none';\n  $('state-msg').className='box';\n  $('state-msg').innerHTML='\\u2705 Your choice is locked in. Waiting for others…';\n}\n\nfunction startGame(){ socket.send(JSON.stringify({type:'start'})); }\nfunction newGame(){ socket.send(JSON.stringify({type:'newGame'})); screen('lobby-screen'); }\n\nfunction startTimer(sec){\n  clearTimer();\n  let t=sec;\n  $('timer').textContent='\\u23F3 '+t+'s';\n  timerInt=setInterval(()=>{\n    t--;\n    if(t<=0){ clearTimer(); $('timer').textContent=\"\\u23F3 Time's up!\"; return; }\n    $('timer').textContent='\\u23F3 '+t+'s';\n  },1000);\n}\nfunction clearTimer(){ if(timerInt){clearInterval(timerInt); timerInt=null;} $('timer').textContent=''; }\n</script>\n</body>\n</html>\n";

// ---- HTTP server: serves the page to any browser on the LAN ----
const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(PAGE);
});

// ---- WebSocket server shares the same port ----
const wss = new WebSocketServer({ server });

let players = [];      // { ws, name, role, alive, isHost }
let phase = 'lobby';   // lobby | reveal | night | day | over
let actions = {};      // name -> target

function broadcast(obj) {
  const msg = JSON.stringify(obj);
  players.forEach(p => { if (p.ws.readyState === 1) p.ws.send(msg); });
}
function send(ws, obj) { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); }
function alive() { return players.filter(p => p.alive); }
function aliveList() { return alive().map(p => ({ name: p.name })); }

function sendLobby() {
  const list = players.map(p => ({ name: p.name, isHost: p.isHost }));
  players.forEach(p => send(p.ws, {
    type: 'lobbyUpdate', players: list, isHost: p.isHost, canStart: players.length >= MIN_PLAYERS
  }));
}

function assignRoles() {
  // Mafia is picked RANDOMLY among all players.
  players.forEach(p => { p.role = 'Civilian'; p.alive = true; });
  const mafiaIndex = Math.floor(Math.random() * players.length);
  players[mafiaIndex].role = 'Mafia';
}

function checkWin() {
  const mafiaAlive = alive().filter(p => p.role === 'Mafia').length;
  const townAlive  = alive().filter(p => p.role !== 'Mafia').length;
  if (mafiaAlive === 0) return 'CIVILIANS';
  if (mafiaAlive >= townAlive) return 'MAFIA';
  return null;
}

function startReveal() {
  phase = 'reveal';
  players.forEach(p => send(p.ws, { type: 'gameStarted', role: p.role }));
  setTimeout(startNight, 5000);
}

function startNight() {
  phase = 'night';
  actions = {};
  broadcast({ type: 'nightPhase', alivePlayers: aliveList() });
}

function resolveNight() {
  if (phase !== 'night') return;
  const mafia = alive().find(p => p.role === 'Mafia');
  let killed = null;
  if (mafia && actions[mafia.name]) {
    const victim = players.find(p => p.name === actions[mafia.name]);
    if (victim && victim.alive) { victim.alive = false; killed = victim.name; }
  }
  const winner = checkWin();
  if (winner) return endGame(winner);
  startDay(killed);
}

function startDay(killed) {
  phase = 'day';
  actions = {};
  broadcast({ type: 'dayPhase', alivePlayers: aliveList(), killed: killed, duration: DAY_DURATION });
  if (startDay._t) clearTimeout(startDay._t);
  startDay._t = setTimeout(resolveDay, DAY_DURATION * 1000);
}

function resolveDay() {
  if (phase !== 'day') return;
  const tally = {};
  Object.entries(actions).forEach(([voter, target]) => {
    const v = players.find(p => p.name === voter);
    if (v && v.alive) tally[target] = (tally[target] || 0) + 1;
  });

  let top = null, max = 0, tie = false;
  for (const [t, c] of Object.entries(tally)) {
    if (c > max) { max = c; top = t; tie = false; }
    else if (c === max) tie = true;
  }

  let eliminated = null, wasMafia = false;
  if (top && !tie) {
    const victim = players.find(p => p.name === top);
    if (victim) { victim.alive = false; eliminated = victim.name; wasMafia = victim.role === 'Mafia'; }
  }

  const winner = checkWin();

  broadcast({
    type: 'voteResult',
    eliminated: eliminated,
    wasMafia: wasMafia,
    tie: tie && !eliminated,
    message: !eliminated
      ? 'The town could not agree. No one was eliminated. The Mafia is still in the game.'
      : (wasMafia
          ? eliminated + ' was the MAFIA! The Mafia is no longer in the game.'
          : eliminated + ' was an innocent Civilian. The Mafia is still in the game.')
  });

  if (winner) return setTimeout(() => endGame(winner), 3500);
  setTimeout(() => { if (phase === 'day') startNight(); }, 4000);
}

function endGame(winner) {
  phase = 'over';
  const mafia = players.find(p => p.role === 'Mafia');
  broadcast({
    type: 'gameOver',
    winner: winner,
    mafiaName: mafia ? mafia.name : 'Unknown',
    message: winner === 'CIVILIANS'
      ? 'The Civilians found the Mafia. Town wins!'
      : 'The Mafia outlasted the town. Mafia wins!'
  });
}

function resetToLobby() {
  phase = 'lobby';
  actions = {};
  players.forEach(p => { p.role = 'Civilian'; p.alive = true; });
  sendLobby();
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    let data; try { data = JSON.parse(raw); } catch { return; }

    switch (data.type) {
      case 'join': {
        if (phase !== 'lobby') { send(ws, { type: 'rejected', reason: 'Game already in progress.' }); return; }
        let name = (data.name || 'Player').trim().slice(0, 16) || 'Player';
        if (players.find(p => p.name === name)) name = name + '_' + Math.floor(Math.random() * 100);
        const isHost = players.length === 0;   // first joiner runs the lobby
        ws._player = { ws, name, role: 'Civilian', alive: true, isHost };
        players.push(ws._player);
        send(ws, { type: 'joined', name });
        sendLobby();
        break;
      }
      case 'start': {
        if (!ws._player || !ws._player.isHost || phase !== 'lobby') return;
        if (players.length < MIN_PLAYERS) return;
        assignRoles();
        startReveal();
        break;
      }
      case 'action': {
        if (!ws._player || !ws._player.alive) return;
        if (phase === 'night') {
          if (ws._player.role !== 'Mafia') return;
          actions[ws._player.name] = data.target;
          resolveNight();
        } else if (phase === 'day') {
          actions[ws._player.name] = data.target;
          if (alive().every(p => actions[p.name])) resolveDay();
        }
        break;
      }
      case 'newGame': {
        if (!ws._player || !ws._player.isHost) return;
        resetToLobby();
        break;
      }
    }
  });

  ws.on('close', () => {
    if (!ws._player) return;
    if (phase === 'lobby') {
      players = players.filter(p => p !== ws._player);
      if (players.length && !players.some(p => p.isHost)) players[0].isHost = true;
      sendLobby();
    } else {
      ws._player.alive = false;
      const winner = checkWin();
      if (winner && phase !== 'over') endGame(winner);
    }
  });
});

// ---- Find this machine's LAN IP to print a clickable address ----
function lanIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const ni of nets[name]) {
      if (ni.family === 'IPv4' && !ni.internal) ips.push(ni.address);
    }
  }
  return ips;
}

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanIPs();
  console.log('');
  console.log('  ===============================================');
  console.log('     MAFIA WARS is running!');
  console.log('  ===============================================');
  console.log('');
  console.log('  On THIS computer, open:   http://localhost:' + PORT);
  if (ips.length) {
    console.log('');
    console.log('  On phones/PCs on the SAME Wi-Fi, open:');
    ips.forEach(ip => console.log('     http://' + ip + ':' + PORT));
  } else {
    console.log('  (Could not detect a Wi-Fi/LAN address. Run "ipconfig" to find your IPv4.)');
  }
  console.log('');
  console.log('  First person to join is the Host and presses Start.');
  console.log('  Minimum players: ' + MIN_PLAYERS);
  console.log('  Press Ctrl+C to stop the server.');
  console.log('');
});
