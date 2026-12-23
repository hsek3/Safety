/* Komunikasi dengan Apps Script. POST text/plain = tanpa preflight CORS. */
const Api = {
  token: (() => { try { return localStorage.getItem('sp_token') || ''; } catch (e) { return ''; } })(),
  setToken(t) {
    this.token = t;
    try { t ? localStorage.setItem('sp_token', t) : localStorage.removeItem('sp_token'); } catch (e) { /* mode privat */ }
  },
  async call(action, data) {
    if (!navigator.onLine) throw Object.assign(new Error('Tidak ada koneksi internet. Data BELUM tersimpan.'), { code: 'OFFLINE' });
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), 120000);
    let json;
    try {
      const res = await fetch(window.CONFIG.API_URL, {
        method: 'POST', redirect: 'follow', signal: ctl.signal, cache: 'no-store',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, data: data || {}, token: this.token })
      });
      json = await res.json();
    } catch (e) {
      console.error('Gagal menghubungi API:', e);
      throw Object.assign(new Error('Server tidak merespons. Status simpan belum pasti, tekan Simpan lagi (tidak akan dobel).'), { code: 'NETWORK' });
    } finally { clearTimeout(timer); }
    if (!json.ok) throw Object.assign(new Error(json.error), { code: json.code });
    return json.data;
  }
};
