/* Optional developer check (not needed to play): runs the two-client protocol tests with Node.js.
   Usage from the project folder:  node tests/run_node.js
   The tests load the real game modules (net.js, main.js, build.js, animals.js, explore.js ...) with a fake Supabase
   (in-memory database with the same revision rules as supabase/schema.sql and an in-memory Realtime bus). */
var fs = require('fs'), path = require('path');
var root = path.join(__dirname, '..'), F = {};
['js/main.js', 'js/build.js', 'js/animals.js', 'js/explore.js', 'js/net.js', 'js/avatars.js', 'js/util.js', 'js/items.js', 'js/player.js', 'lib/three.min.js']
  .forEach(function(f){ F[f] = fs.readFileSync(path.join(root, f), 'utf8'); });
global.F = F;
(0, eval)(fs.readFileSync(path.join(__dirname, 'protocol_test.js'), 'utf8'));
