// Runs before the page is drawn, so that a visitor who chose light never sees a dark flash.
try { if (JSON.parse(localStorage.getItem('mode')) === 'light') document.documentElement.dataset.mode = 'light'; } catch { /* stays dark */ }
