/**
 * Lightweight client-side logger.
 * Writes every event to the browser console AND to the on-screen log
 * drawer (#logsConsole), and keeps the header's #logCountBadge in sync,
 * so connection status, speech events, translation payloads and errors
 * are all visible without opening devtools.
 */
class ClientLogger {
  constructor(containerId, badgeId) {
    this.containerId = containerId;
    this.badgeId = badgeId;
    this.count = 0;
  }

  _el(id) {
    return document.getElementById(id);
  }

  _colorClass(level) {
    switch (level) {
      case 'INFO': return 'text-sky-600 dark:text-sky-400';
      case 'WARN': return 'text-amber-500';
      case 'ERROR': return 'text-red-500';
      default: return 'text-slate-500 dark:text-slate-400';
    }
  }

  _write(level, message) {
    const time = new Date().toLocaleTimeString();
    const line = `[${time}] [${level}] ${message}`;

    // eslint-disable-next-line no-console
    (console[level.toLowerCase()] || console.log)(line);

    const container = this._el(this.containerId);
    if (container) {
      const entry = document.createElement('div');
      entry.className = `flex items-start gap-2 ${this._colorClass(level)}`;
      entry.innerHTML = `<span class="text-slate-400 shrink-0">[${time}]</span> <span>${message}</span>`;
      container.appendChild(entry);
      container.scrollTop = container.scrollHeight;
    }

    this.count += 1;
    const badge = this._el(this.badgeId);
    if (badge) badge.textContent = String(this.count);
  }

  debug(msg) { this._write('DEBUG', msg); }
  info(msg) { this._write('INFO', msg); }
  warn(msg) { this._write('WARN', msg); }
  error(msg) { this._write('ERROR', msg); }
}

window.appLogger = new ClientLogger('logsConsole', 'logCountBadge');
