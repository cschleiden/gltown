#!/bin/bash
# The hills on the horizon (Terrain Tiles on AWS, terrarium encoding). The city itself: fetch_terrain.py.
# usage: fetch_horizon.sh OUTDIR
out=$1; mkdir -p "$out"
get() { curl -sSf -m 30 -o "$out/$1-$2-$3.png" "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/$1/$2/$3.png"; }
for x in $(seq 2127 2130); do for y in $(seq 1369 1373); do get 12 $x $y & done; done; wait
