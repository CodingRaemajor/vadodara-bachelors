#!/bin/sh
set -e
(echo '(function(){'; cat source/gl.js source/raster.js source/town.js source/actors.js source/geo.js source/map.js source/ambient.js source/life.js source/view.js; echo '})();') > dist/city.js
node --check dist/city.js
node --check dist/ui.js

node --check dist/world.js
node --check dist/game.js
node --check dist/speech/worker.js
