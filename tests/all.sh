#!/bin/bash
# Runs every check side by side, about ten minutes. usage: tests/all.sh [PORT] [OUTDIR]   Needs `npm i playwright` in tests/ and CHROME.
cd "$(dirname "$0")"; port=${1:-8123}; out=${2:-/tmp/views-$port}; url=http://localhost:$port/; mkdir -p "$out"
export CHROME=${CHROME:-$(ls -d /opt/pw-browsers/chromium-*/*/chrome | head -1)}
curl -sf -o /dev/null "$url" || { (cd ../web && exec python3 -m http.server "$port" >/dev/null 2>&1) & server=$!; sleep 1; }
run() { name=$1; shift; timeout 300 node "$@" >"$out/$name.log" 2>&1 || echo "$name FAILED"; }
run walk walk.mjs "$url" & a=$!; run ground ground.mjs "$url" & b=$!; run people people.mjs "$url" "$out" & c=$!; wait $a $b $c
run drive drive.mjs & e=$!; run train train.mjs "$url" "$out" & T=$!; run ride ride.mjs "$url" "$out" & R=$!; run signals signals.mjs "$url" "$out" & S=$!; run road road.mjs "$url" & g=$!; wait $e $T $R $g $S
run driving driving.mjs "$url" "$out" # alone, since it needs much memory
run traffic1 traffic.mjs "$url" "$out" 45 gohrsmuehle,odenthaler,market & t=$!; run traffic2 traffic.mjs "$url" "$out" 45 paffrather,home,bensberger,station & u=$!; wait $t $u
run bus bus.mjs "$url" "$out"
run busstation bus.mjs "$url" "$out" -412,47 # bay 6; at bay 7 (-395,34) buses only arrive
run map map.mjs "$url" "$out" & m=$!; run mapphone map.mjs "$url" "$out" touch & n=$!; wait $m $n
run press press.mjs "$url" & p=$!; run squares squares.mjs "$url" & s=$!; run squaresphone squares.mjs "$url" touch & q=$!; wait $p $s $q
run grass grass.mjs "$url" 16 & k=$!; run levels levels.mjs "$url" & e=$!; run return return.mjs "$url" "$out" & d=$!; run desktop shots.mjs "$url" "$out" & a=$!; run phone shots.mjs "$url" "$out" touch & b=$!; wait $a $b $d $e $k
tail -n 30 "$out"/*.log | cut -c1-900; [ -z "$server" ] || kill "$server"
