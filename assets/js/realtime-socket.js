(() => {
  'use strict';
  const config = window.POCKETPAL_SUPABASE_CONFIG;
  const sdk = window.supabase;
  if (config && sdk?.createClient) {
    try {
      window.PocketPalRealtime = sdk.createClient(config.url, config.publishableKey, {
        auth: { autoRefreshToken: false, detectSessionInUrl: false, persistSession: false }
      });
    } catch {
      window.PocketPalRealtime = null;
    }
  }

  class PocketPalSocket {
    static CONNECTING = 0;
    static OPEN = 1;
    static CLOSING = 2;
    static CLOSED = 3;

    constructor(code, role) {
      this.code = code;
      this.role = role;
      this.peerRole = role === 'eyes' ? 'controller' : 'eyes';
      this.readyState = PocketPalSocket.CONNECTING;
      this.listeners = new Map();
      this.peerPresent = false;
      this.closed = false;
      this.channel = null;
      const client = window.PocketPalRealtime;
      this.client = client;
      if (!client) {
        queueMicrotask(() => {
          this.emit('error', { message: 'Supabase Realtime não carregou.' });
          this.close();
        });
        return;
      }

      this.channel = client.channel(`pocketpal:${code}`, {
        config: { private: false, presence: { key: role }, broadcast: { self: false } }
      });
      this.channel
        .on('broadcast', { event: 'command' }, message => {
          if (this.role === 'eyes' && message?.payload) {
            this.emit('message', { data: JSON.stringify(message.payload) });
          }
        })
        .on('presence', { event: 'sync' }, () => this.syncPeer());

      this.channel.subscribe(async status => {
        if (this.closed) return;
        if (status === 'SUBSCRIBED') {
          this.readyState = PocketPalSocket.OPEN;
          try {
            const tracking = await this.channel.track({ role: this.role, joinedAt: Date.now() });
            if (tracking !== 'ok') throw new Error('Presence tracking failed');
            if (this.closed) return;
            this.emit('open', {});
            this.syncPeer();
          } catch {
            this.emit('error', { message: 'Não foi possível ativar a presença no canal.' });
            this.close();
          }
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          this.emit('error', { message: 'O Supabase Realtime não respondeu.' });
          this.close();
        } else if (status === 'CLOSED' && !this.closed) {
          this.readyState = PocketPalSocket.CLOSED;
          this.closed = true;
          this.emit('close', {});
        }
      });
    }

    addEventListener(type, listener) {
      if (!this.listeners.has(type)) this.listeners.set(type, new Set());
      this.listeners.get(type).add(listener);
    }

    emit(type, event) {
      for (const listener of this.listeners.get(type) || []) {
        try { listener(event); } catch (error) { console.error(error); }
      }
    }

    syncPeer() {
      if (this.closed || !this.channel) return;
      const members = Object.values(this.channel.presenceState() || {}).flat();
      const present = members.some(member => member?.role === this.peerRole);
      if (present && !this.peerPresent) {
        this.peerPresent = true;
        this.emit('message', { data: JSON.stringify({ type: 'paired' }) });
      } else if (!present && this.peerPresent) {
        this.peerPresent = false;
        this.emit('message', { data: JSON.stringify({ type: 'disconnected' }) });
      } else if (!present && this.role === 'eyes') {
        this.emit('message', { data: JSON.stringify({ type: 'waiting' }) });
      } else if (!present && this.role === 'controller') {
        this.emit('message', { data: JSON.stringify({ type: 'waiting' }) });
      }
    }

    send(raw) {
      if (this.closed || this.readyState !== PocketPalSocket.OPEN || !this.channel) return;
      let payload;
      try { payload = JSON.parse(raw); } catch { return; }
      this.channel.send({ type: 'broadcast', event: 'command', payload })
        .then(result => {
          if (result !== 'ok' && !this.closed) this.emit('error', { message: 'O comando não chegou ao outro celular.' });
        })
        .catch(() => {
          if (!this.closed) this.emit('error', { message: 'O comando não chegou ao outro celular.' });
        });
    }

    close() {
      if (this.closed) return;
      this.closed = true;
      this.readyState = PocketPalSocket.CLOSING;
      const client = this.client;
      const channel = this.channel;
      this.channel = null;
      if (client && channel) client.removeChannel(channel).catch(() => {});
      this.readyState = PocketPalSocket.CLOSED;
      this.emit('close', {});
    }
  }

  window.PocketPalSocket = PocketPalSocket;
})();
