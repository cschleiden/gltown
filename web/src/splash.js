// Run before the module graph loads. Artwork never blocks entry into the city.
(() => {
  const load = document.getElementById('load'), art = document.getElementById('art');
  const images = ['sunset', 'rain', 'winter'];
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
  let previous = {}, timer;
  try { previous = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
  const pick = (items, last) => {
    const options = items.filter(item => item !== last);
    return options[Math.floor(Math.random()*options.length)] ?? items[0];
  };
  function show() {
    if (!load.isConnected || load.classList.contains('gone')) return;
    const scene = previous.scene ? pick(images, previous.scene) : images[0];
    const tip = pick(tips, previous.tip);
    const img = new Image();
    img.alt = 'GL Town';
    img.fetchPriority = art.childElementCount ? 'low' : 'high';
    img.onload = () => {
      if (!load.isConnected || load.classList.contains('gone')) return;
      const old = art.lastElementChild;
      art.append(img);
      if (old) setTimeout(() => old.remove(), 700);
      previous = { scene, tip };
      try { localStorage.setItem(key, JSON.stringify(previous)); } catch {}
      document.getElementById('tip').textContent = tip;
      timer = setTimeout(show, 7500);
    };
    img.onerror = () => {
      img.onerror = null;
      img.src = './splash/wide.webp';
    };
    if (!art.childElementCount) document.getElementById('tip').textContent = tip;
    img.src = './splash/' + scene + '.jpg';
  }
  show();
  const observer = new MutationObserver(() => {
    if (!load.classList.contains('gone')) return;
    clearTimeout(timer);
    observer.disconnect();
  });
  observer.observe(load, {attributes:true, attributeFilter:['class']});
})();
