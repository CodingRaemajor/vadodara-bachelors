# વડોદરા બૅચલર્સ

A Gujarati browser game about Dev, Parth, Krish and Milind sharing a flat in Akota. Choose a roommate, take on jobs and explore Vadodara.

## Play locally

The ready-to-play build is in `dist/`. Run `python -m http.server 8000 --directory dist` from the project root and open http://localhost:8000.

Use 1–4 to switch roommates, WASD to move, E to interact or enter a vehicle, M for the map, B for belongings and Q for a special ability. Saves stay in the browser.

## Development

Run `sh build.sh` with Node.js installed to rebuild the city engine. Run `node source/check.cjs` to test routing and the household economy. Deploy `dist/` as a static site.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), available under the ODbL. See `source/osm.py` for map processing, `dist/speech/` for eSpeak NG notices and `dist/art/fonts-license.txt` for the font license.
