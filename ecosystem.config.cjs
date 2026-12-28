// ecosystem.config.cjs
// إعدادات PM2 لتطبيق Nile Track (visits) — نفس أسلوب Nile Chat، process اسمه "visits".
const path = require('path');

module.exports = {
  apps: [
    {
      name: 'visits',
      cwd: __dirname,
      script: 'start.sh',
      interpreter: 'bash',
      instances: 1,
      exec_mode: 'fork',

      autorestart: true,
      max_restarts: 15,
      min_uptime: '15s',
      restart_delay: 3000,
      max_memory_restart: '500M',
      kill_timeout: 5000,

      out_file: path.join(__dirname, 'logs', 'visits-out.log'),
      error_file: path.join(__dirname, 'logs', 'visits-error.log'),
      merge_logs: true,
      log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
      time: true,
      watch: false,
    },
  ],
};
