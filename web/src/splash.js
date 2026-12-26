// Run before the module graph loads. Artwork never blocks entry into the city.
(() => {
  const load = document.getElementById('load'), art = document.getElementById('art');
  const screens = { // each file, and which part of its width an upright phone shows (the logo is there)
    'sunset.jpg': 50, 'rathaus.webp': 69, 'golf.webp': 99, 'rain.jpg': 50, 'bahnhof.webp': 39, 'kombibad.webp': 35, 'winter.jpg': 50,
  };
  const images = Object.keys(screens), stay = 5500; // drawn by tools/ink_splash.py, except the .jpg ones
  const tips = [
    'Board the S11 and ride to Duckterath.',
    'Walk up to a parked car to take it for a drive.',
    'Open the map to search for a street by name.',
    'Catch a bus and get off at a different stop.',
    'Switch to first person to see the city at street level.',
    'Explore the streets of Hand and Paffrath on foot.',
  ];
  if (!matchMedia('(pointer: coarse)').matches) tips.push(
    'Press M to open the city map.',
    'Hold Shift while walking to run.',
    'Press E beside a parked car to get in.',
    'Press F to switch between camera views.',
    'Press R to return to the nearest street.'
  );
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
    img.alt = 'GL Town';
    img.style.setProperty('--at', `${screens[scene]}%`);
    img.className = drift[shown % drift.length];
    img.fetchPriority = art.childElementCount ? 'low' : 'high';
    img.onload = () => {
      if (!load.isConnected || load.classList.contains('gone')) return;
      const old = art.lastElementChild;
      art.append(img);
      if (old) setTimeout(() => old.remove(), 900);
      previous = { scene, tip, seen: [...(previous.seen ?? []), scene] }; shown++;
      try { localStorage.setItem(key, JSON.stringify(previous)); } catch {}
      document.getElementById('tip').textContent = tip;
      timer = setTimeout(show, stay);
    };
    img.onerror = () => {
      img.onerror = null;
      if (scene !== images[0]) img.src = './splash/' + images[0];
    };
    if (!art.childElementCount) document.getElementById('tip').textContent = tip;
    img.src = './splash/' + scene;
  }
  show();
  const observer = new MutationObserver(() => {
    if (!load.classList.contains('gone')) return;
    clearTimeout(timer);
    observer.disconnect();
  });
  observer.observe(load, {attributes:true, attributeFilter:['class']});
})();
