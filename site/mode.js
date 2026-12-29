// Runs before the page is drawn, so that a visitor's own colours are there from the start, without a flash of the usual ones.
{
  const kept = (key) => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  const look = kept('look'); if (/^[a-z]+$/.test(look)) document.documentElement.dataset.look = look;
  if (kept('mode') === 'light') document.documentElement.dataset.mode = 'light';
}
