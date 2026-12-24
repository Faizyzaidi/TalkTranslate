/**
 * Thin wrapper around the native WebSocket for talking to the
 * TalkTranslate backend at /ws/{room_id}/{person}.
 *
 * Handles: protocol upgrade (http->ws, https->wss), the join handshake,
 * sending speech payloads, dispatching status/translation/error messages
 * to callbacks, and automatic reconnection with backoff.
 */
class TranslateSocket {
  constructor({ serverUrl, roomId, person, language, onStatus, onTranslation, onError, onOpen, onClose }) {
    this.serverUrl = serverUrl.replace(/\/$/, '');
    this.roomId = roomId;
    this.person = person;
    this.language = language;

    this.onStatus = onStatus || (() => {});
    this.onTranslation = onTranslation || (() => {});
    this.onError = onError || (() => {});
    this.onOpen = onOpen || (() => {});
    this.onClose = onClose || (() => {});

    this.ws = null;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
    this.manualClose = false;
  }

  _buildWsUrl() {
    const wsProtocol = this.serverUrl.startsWith('https') ? 'wss' : 'ws';
    const base = this.serverUrl.replace(/^https?/, wsProtocol);
    return `${base}/ws/${encodeURIComponent(this.roomId)}/${this.person}`;
  }

  connect() {
    const url = this._buildWsUrl();
    window.appLogger.info(`Connecting to ${url}`);
    this.ws = new WebSocket(url);

    this.ws.onopen = () => {
      this.reconnectAttempts = 0;
      window.appLogger.info('WebSocket connection opened.');
      this.send({ type: 'join', person: this.person, language: this.language });
      this.onOpen();
    };

    this.ws.onmessage = (event) => {
      let data;
      try {
        data = JSON.parse(event.data);
      } catch (e) {
        window.appLogger.error(`Failed to parse incoming message: ${event.data}`);
        return;
      }
      window.appLogger.debug(`Received (${data.type}): ${JSON.stringify(data)}`);

      if (data.type === 'status') this.onStatus(data);
      else if (data.type === 'translation') this.onTranslation(data);
      else if (data.type === 'error') this.onError(data);
      else window.appLogger.warn(`Unhandled message type: ${data.type}`);
    };

    this.ws.onerror = () => {
      window.appLogger.error('WebSocket error occurred.');
    };

    this.ws.onclose = (event) => {
      window.appLogger.warn(`WebSocket closed (code=${event.code}).`);
      this.onClose(event);

      if (!this.manualClose && this.reconnectAttempts < this.maxReconnectAttempts) {
        this.reconnectAttempts += 1;
        const delay = Math.min(1000 * this.reconnectAttempts, 5000);
        window.appLogger.info(`Attempting reconnect ${this.reconnectAttempts}/${this.maxReconnectAttempts} in ${delay}ms...`);
        setTimeout(() => this.connect(), delay);
      }
    };
  }

  send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
      window.appLogger.debug(`Sent (${payload.type}): ${JSON.stringify(payload)}`);
    } else {
      window.appLogger.warn(`Cannot send '${payload.type}', socket not open.`);
    }
  }

  sendSpeech(text, sourceLang) {
    this.send({ type: 'speech', text, source_lang: sourceLang });
  }

  close() {
    this.manualClose = true;
    if (this.ws) {
      this.send({ type: 'leave' });
      this.ws.close();
    }
  }
}
