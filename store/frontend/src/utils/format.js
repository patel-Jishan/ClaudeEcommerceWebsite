export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');
export const day = (d) => (d ? new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
export const dateTime = (d) => (d ? new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '—');
export const recentlyViewed = {
  get() { try { return JSON.parse(localStorage.getItem('vyra_recent')) || []; } catch { return []; } },
  add(id) { try { localStorage.setItem('vyra_recent', JSON.stringify([id, ...this.get().filter((x) => x !== id)].slice(0, 10))); } catch { /* storage unavailable */ } },
};
