const mineflayer = require('mineflayer');
const dns = require('dns');
dns.setDefaultResultOrder('ipv4first');

const CONFIG = {
  host: 'barq.aternos.me',
  port: 25332,
  username: 'Marlowww',
  version: '1.21.1',
  reconnectDelay: 5000,
};

let bot = null;
let moveTimer = null;
let reconnecting = false;

function log(msg) {
  console.log(`[${new Date().toLocaleTimeString()}] ${msg}`);
}

function stopMove() {
  if (moveTimer) { clearInterval(moveTimer); moveTimer = null; }
}

function startMove() {
  stopMove();
  const dirs = ['forward', 'back', 'left', 'right'];
  let i = 0;
  let tick = 0;

  try { bot.setControlState('forward', true); } catch(e) {}

  moveTimer = setInterval(() => {
    if (!bot || !bot.entity) return;
    tick++;

    if (tick % 6 === 0) {
      dirs.forEach(d => { try { bot.setControlState(d, false); } catch(e) {} });
      i = (i + 1) % dirs.length;
      try { bot.setControlState(dirs[i], true); } catch(e) {}
      log(`↪ ${dirs[i]}`);
    }

    if (tick % 8 === 0) {
      try {
        bot.setControlState('jump', true);
        setTimeout(() => { if (bot) bot.setControlState('jump', false); }, 500);
      } catch(e) {}
    }

    if (tick % 3 === 0) {
      try { bot.look(Math.random() * Math.PI * 2, 0, false); } catch(e) {}
    }
  }, 1000);
}

function cleanup() {
  stopMove();
  if (bot) {
    try { bot.removeAllListeners(); } catch(e) {}
    try { bot.quit(); } catch(e) {}
    bot = null;
  }
}

function connect() {
  if (reconnecting) return;
  reconnecting = true;

  // Avval DNS ni tekshir
  dns.lookup(CONFIG.host, (err, address) => {
    if (err) {
      log(`❌ DNS xato: ${err.message} — ${CONFIG.reconnectDelay/1000}s da qayta...`);
      reconnecting = false;
      setTimeout(connect, CONFIG.reconnectDelay);
      return;
    }
    log(`🌐 DNS OK: ${CONFIG.host} → ${address}`);
    startBot(address);
  });
}

function startBot(resolvedIp) {
  log(`🔌 Ulanilmoqda → ${resolvedIp}:${CONFIG.port} | ${CONFIG.username} | v${CONFIG.version}`);

  try {
    bot = mineflayer.createBot({
      host: resolvedIp,        // IP ni to'g'ridan-to'g'ri ishlatamiz
      port: CONFIG.port,
      username: CONFIG.username,
      version: CONFIG.version,
      auth: 'offline',
      keepAlive: true,
      checkTimeoutInterval: 30000,
      connect: (client) => {
        client.socket.setTimeout(15000); // 15s timeout
      }
    });
  } catch(err) {
    log(`❌ Bot yaratib bo'lmadi: ${err.message}`);
    reconnecting = false;
    setTimeout(connect, CONFIG.reconnectDelay);
    return;
  }

  // Timeout — 20s da hali spawn bo'lmasa qayta ulan
  const spawnTimeout = setTimeout(() => {
    if (reconnecting) {
      log('⏰ Spawn timeout — qayta ulaniladi...');
      cleanup();
      reconnecting = false;
      setTimeout(connect, CONFIG.reconnectDelay);
    }
  }, 20000);

  bot.once('spawn', () => {
    clearTimeout(spawnTimeout);
    reconnecting = false;
    log('✅ Bot serverga kirdi!');

    setTimeout(() => {
      if (bot) { bot.chat('/gamemode creative'); log('📤 /gamemode creative'); }
    }, 2000);

    setTimeout(() => {
      startMove();
      log('🚶 Harakat boshlandi!');
    }, 3000);
  });

  bot.on('death', () => {
    log('💀 O\'ldi — respawn...');
    stopMove();
    setTimeout(() => {
      if (!bot) return;
      try { bot.respawn(); } catch(e) {}
      setTimeout(() => { if (bot && bot.entity) startMove(); }, 2000);
    }, 500);
  });

  bot.on('chat', (u, m) => log(`💬 ${u}: ${m}`));

  bot.on('kicked', (reason) => {
    clearTimeout(spawnTimeout);
    let r = reason;
    try { r = JSON.parse(reason)?.text || reason; } catch(e) {}
    log(`⚠️ Kick: ${r}`);
    cleanup();
    reconnecting = false;
    setTimeout(connect, CONFIG.reconnectDelay);
  });

  bot.on('end', (reason) => {
    clearTimeout(spawnTimeout);
    log(`🔌 Uzildi: ${reason}`);
    cleanup();
    reconnecting = false;
    setTimeout(connect, CONFIG.reconnectDelay);
  });

  bot.on('error', (err) => {
    clearTimeout(spawnTimeout);
    log(`❌ Xato: ${err.code || err.message}`);
    cleanup();
    reconnecting = false;
    setTimeout(connect, CONFIG.reconnectDelay);
  });
}

module.exports = {
  getStatus: () => ({
    connected: !!(bot && bot.entity),
    username: CONFIG.username,
    host: CONFIG.host,
    port: CONFIG.port,
    version: CONFIG.version,
    health: bot ? bot.health : 0,
    food: bot ? bot.food : 0,
  })
};

connect();
