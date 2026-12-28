// Picks the theme before the page is drawn, so it never flashes the wrong one.
{
  const root = document.documentElement;
  let mine = null;
  try { mine = localStorage.getItem('theme'); } catch { /* storage is off */ }
  if (location.protocol === 'about:') mine = null; // the admin preview always shows the chosen setting
  const { setting } = root.dataset;
  root.dataset.theme = mine === 'signal' || mine === 'paper' ? mine
    : setting === 'device' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'paper' : 'signal') : setting;
}
