// How many pixels are drawn for the picture. On foot it is as sharp as the computer manages at a calm rate. Behind the wheel the street rushes past, and an even
// 60 frames a second count for more than the last bit of sharpness: the picture gets fewer pixels while the car moves, and all of them back once it stands.

// most, least: how sharp the picture may be on foot, in pixels a point of the screen; floor: the least while driving.
// aim(): the same for another choice in the settings. fps: 'auto' (an even 60 while driving, otherwise what the screen gives), a number, or 'max'; adapt: whether the sharpness may change at all.
export function pace(most, least, floor = least * .68) {
  let EVEN = 1 / 60, LATE = EVEN * 1.2, cap = 'auto', adapt = true;
  const p = { ratio: most, usual: 0, late: 0, driving: false, weak: 0 }, times = []; // usual: seconds a frame takes; late: share of the last frames that missed the even rate; weak: how many times in a row even the least was too slow
  let walk = most, drive = 0, moved = 99, settle = 0, calm = 0, pause = 12, raised = false; // walk, drive: how sharp for each; moved: seconds since the car last moved
  let wait = 0, rest = 15, age = 0, tried = -99, strong = false;
  const usual = () => { p.usual = times.sort((a, b) => a - b)[times.length >> 1]; p.late = times.filter((t) => t > LATE).length / times.length; times.length = 0; };
  const set = (r) => { if (Math.abs(r - p.ratio) < .005) return false; p.ratio = r; times.length = 0; settle = 12; return true; }; // the first frames after a change don't count

  // A fast screen would show frames for two, then three refreshes in turn, which looks rough: while driving, none comes sooner than an even 60 asks for.
  p.aim = ({ most: m, least: l, floor: f, fps, adapt: a }) => { [most, least, floor, cap, adapt] = [m, l, f, fps, a]; EVEN = 1 / (Number(fps) || 60); LATE = EVEN * 1.2; p.ratio = walk = most; drive = 0; p.driving = false; p.weak = 0; times.length = 0; settle = 12; wait = 0; };
  p.early = (since) => cap === 'auto' ? p.driving && !strong && since < .0095 : cap !== 'max' && since < EVEN * .8;

  // Once a frame, before it is drawn, with the speed of the car you drive (or null). True when the sharpness has changed.
  p.step = (dt, speed) => {
    age += dt; moved = speed === null ? 99 : Math.abs(speed) > 3 ? 0 : moved + dt; const on = moved < 4;
    if (!adapt) { p.driving = on; return false; }
    if (on !== p.driving) { // the first time a guess from how long frames took on foot, later what worked before
      p.driving = on; calm = 0; raised = false; pause = 12;
      if (on) { walk = p.ratio; strong = p.usual > 0 && p.usual < 1 / 100; if (!drive) drive = p.usual > LATE ? Math.max(floor, walk * Math.sqrt(EVEN * .85 / p.usual)) : walk; }
      times.length = 0; settle = 12; return set(on ? Math.min(drive, walk) : walk);
    }
    if (settle > 0) { settle--; return false; }
    times.push(dt); wait -= dt;
    if (!on) {
      if (times.length < 150) return false; usual(); // looks at the usual picture of the last few seconds, so that a single hitch counts for nothing
      p.weak = p.usual > EVEN / .6 && p.ratio <= least && age > 12 ? p.weak + 1 : 0; if (p.usual > EVEN / .6 && p.ratio > least && age > 8) { if (age - tried < 30) rest = Math.min(300, rest * 2); wait = rest; return set(Math.max(least, p.ratio * .85)); }
      if (p.usual < EVEN / .9 && p.ratio < most && wait < 0) { tried = age; return set(Math.min(most, p.ratio * 1.1)); }
      return false;
    }
    const bad = times.length === 24 && times.filter((t) => t > LATE).length > 12; if (times.length < 60 && !bad) return false; usual(); // where most frames are late it doesn't wait for the rest
    calm = p.late < .03 ? calm + 1 : 0;
    if (p.late > .12 && p.ratio > floor) { if (raised) pause = Math.min(300, pause * 2); raised = false; return set(drive = Math.max(floor, p.ratio * (p.late > .5 ? .82 : .93))); }
    if (calm > pause && p.ratio < walk) { calm = 0; raised = true; return set(drive = Math.min(walk, p.ratio * 1.06)); }
    return false;
  };
  return p;
}
