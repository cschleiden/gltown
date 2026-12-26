import { assetURL } from './assets.js';

// Start the artwork without blocking entry into the city.
(() => {
  const load = document.getElementById('load'), art = document.getElementById('art');
  // The original paintings include their logo. Each place gets a separate logo and ink panel.
  const places = {
    'rathaus.webp': ['Historisches Rathaus', '#ba451f'],
    'schloss.webp': ['Schloss Bensberg', '#434395'],
    'bahnhof.webp': ['Bahnhof Bergisch Gladbach', '#9c2331'],
    'kombibad.webp': ['Kombibad Paffrath', '#007a8a'],
  };
  const images = ['sunset.jpg', ...Object.keys(places), 'rain.jpg', 'winter.jpg'], stay = 5500;
  let german = false; // as texts.js decides it, which is not loaded yet
  try { const own = JSON.parse(localStorage.getItem('gltown-settings'))?.language; german = own && own !== 'auto' ? own === 'de' : (navigator.languages ?? [navigator.language]).map((l) => l.slice(0, 2)).find((l) => l === 'de' || l === 'en') === 'de'; } catch { german = /^de/.test(navigator.language); }
  if (german) { document.documentElement.lang = 'de'; document.querySelector('#busy strong').textContent = 'TIPP'; document.getElementById('note').textContent = 'Die Stadt wird geladen'; }
  const tips = german ? [
    'Steig in die S11 und fahr bis Duckterath.',
    'Geh zu einem geparkten Auto und fahr damit los.',
    'Such auf der Karte eine Straße nach ihrem Namen.',
    'Nimm einen Bus und steig an einer anderen Haltestelle aus.',
    'Sieh dir die Stadt in der Ich-Ansicht aus Augenhöhe an.',
    'Erkunde die Straßen von Hand und Paffrath zu Fuß.',
  ] : [
    'Board the S11 and ride to Duckterath.',
    'Walk up to a parked car to take it for a drive.',
    'Open the map to search for a street by name.',
    'Catch a bus and get off at a different stop.',
    'Switch to first person to see the city at street level.',
    'Explore the streets of Hand and Paffrath on foot.',
  ];
  if (!matchMedia('(pointer: coarse)').matches) tips.push(...(german ? [
    'Mit M öffnest du den Stadtplan.',
    'Halt beim Gehen Umschalt gedrückt, um zu rennen.',
    'Mit E steigst du in ein geparktes Auto.',
    'Mit F wechselst du die Ansicht.',
    'Mit R kommst du zurück zur nächsten Straße.',
    'Mit O öffnest du die Einstellungen.'
  ] : [
    'Press M to open the city map.',
    'Hold Shift while walking to run.',
    'Press E beside a parked car to get in.',
    'Press F to switch between camera views.',
    'Press R to return to the nearest street.',
    'Press O to open the settings.'
  ]));
  const key = 'glTown.loading';
  const drift = ['in', 'left', 'out', 'right']; // how a picture moves while it is shown
  let previous = {}, timer, shown = 0;
  try { previous = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const pick = (items, last) => {
    const options = items.filter(item => item !== last);
    return options[Math.floor(Math.random()*options.length)] ?? items[0];
  };
  function show() {
    if (!load.isConnected || load.classList.contains('gone')) return;
    let left = images.filter(image => !previous.seen?.includes(image)); // each one once before any comes again, also across visits
    if (!left.length) { left = images.filter(image => image !== previous.scene); previous.seen = []; }
    const scene = previous.scene ? pick(left) : images[0];
    const tip = pick(tips, previous.tip);
    const img = new Image();
    let place = places[scene];
    img.alt = place ? 'GL Town · ' + place[0] : 'GL Town';
    img.className = drift[shown % drift.length];
    img.fetchPriority = art.childElementCount ? 'low' : 'high';
    img.onload = () => {
      if (!load.isConnected || load.classList.contains('gone')) return;
      const old = art.lastElementChild;
      if (place) {
        const panel = document.createElement('div');
        panel.className = 'landmark ' + scene.split('.')[0];
        panel.style.setProperty('--accent', place[1]);
        panel.append(img);
        art.append(panel);
      } else art.append(img);
      if (old) setTimeout(() => old.remove(), 900);
      previous = { scene, tip, seen: [...(previous.seen ?? []), scene] }; shown++;
      try { localStorage.setItem(key, JSON.stringify(previous)); } catch {}
      document.getElementById('tip').textContent = tip;
      timer = setTimeout(show, stay);
    };
    img.onerror = () => {
      img.onerror = null;
      place = null;
      img.alt = 'GL Town';
      if (scene !== images[0]) img.src = assetURL('./splash/' + images[0]);
    };
    if (!art.childElementCount) document.getElementById('tip').textContent = tip;
    img.src = assetURL('./splash/' + scene);
  }
  show();
  const observer = new MutationObserver(() => {
    if (!load.classList.contains('gone')) return;
    clearTimeout(timer);
    observer.disconnect();
  });
  observer.observe(load, {attributes:true, attributeFilter:['class']});
})();
