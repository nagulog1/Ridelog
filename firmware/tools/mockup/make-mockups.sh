#!/bin/sh
# Builds the real screen code (lib/ui) for the PC and renders each screen to a PNG in ./out.
set -e
cd "$(dirname "$0")"
g++ -std=c++17 -Wall -Wextra -I../../lib/ui/src mockup.cpp ../../lib/ui/src/ui.cpp -o /tmp/ridelog-mockup
/tmp/ridelog-mockup > /tmp/ridelog-mockup.txt
python3 render.py /tmp/ridelog-mockup.txt out
echo "Screens in $(pwd)/out"
