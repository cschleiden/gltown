#!/bin/bash
# Gets the car models named in tools/cars.json. usage: fetch_cars.sh SOURCES   (eight public repositories, at the state they were checked in)
set -e; mkdir -p "$1"; cd "$1"
get() { # name repository commit files...
  [ -d "$1" ] || { git init -q "$1"; git -C "$1" remote add origin "https://github.com/$2.git"; git -C "$1" config remote.origin.promisor true; git -C "$1" config remote.origin.partialclonefilter blob:none; }
  GIT_LFS_SKIP_SMUDGE=1 git -C "$1" fetch -q --depth 1 --filter=blob:none origin "$3"; git -C "$1" checkout -q "$3" -- "${@:4}"
}
get berlin jagan-shanmugam/jagan-shanmugam.github.io 1dd7437a002851c63c42885a406cc919b410a31d berlin-drive/cars/{golf-ii,bmw-m3-sedan,model3-2018,a4-2008}.glb &
get obd cadusr/obd-car-models 404f6c306b6f092f1ded3c4941278c1298f91a6c models/{vw-up,mercedes-classe-e,renault-duster,hyundai-tucson}.glb &
get ryx vevalabs/ryxsim 81040e9af23de49cb21a0b4dd2b62351df5fb4d0 src/ryxsim/chrono/vehicles/audi-q7 &
get burning rebroad/Burning-Horizons 8fc533668465aff27e47b0173b90d3e857b4523c public/models/port/licensing/openx-source/{compact,panel-van} &
get jia jiean2306/car-simulation ab70eb55bd22b4d776b995053f23b3fe78540f5f assets/models/{volvo_v60_polestar,mercedes_sprinter,city_micro_2007,urban_hatch_2011,bmw_x4,hyundai_ioniq5,volvo_ex30,toyota_corolla_2014,iveco_daily_2019}.glb &
get froese froese-a/Fast-and-Life 73e093ca5f9378747f5137cbe68947ffefbf87fe assets/models/cars/real/{hatchback_2007,sedan_1991,sedan_1994}.glb &
get das amirrezaalasti/DasAuto c2e918ac98c66a4c1f607161b769a438c480d766 public/models/fiat500.glb &
get night beacon-engine/game-night ca50a290b49353d1d5caf691fa222fec9dde8744 web/cars/models/suv.glb &
for job in $(jobs -p); do wait "$job"; done
