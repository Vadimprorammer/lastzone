/* LAST ZONE - sound file list (one place for every game sound).
   How to replace a sound: put your own file into this "sounds" folder under the same name
   (for example overwrite wind.wav), or drop e.g. wind.mp3 here and change 'wind.wav' to 'wind.mp3' below.
   Supported formats: .mp3 and .wav everywhere (Safari/macOS Mojave, Chrome, Firefox, mobile); .ogg is not supported by old Safari.
   An empty name ('') or a missing / broken file never stops the game: the built-in procedural sound is used instead. */
window.LZ_SOUND_FILES = {
  // ambience (looped, intensity is driven by the game: calm periods, breezes and gusts)
  wind: 'wind.wav',
  // footsteps (one step per file; the game varies pitch and volume on every step)
  footsteps_grass: 'footsteps_grass.wav',
  footsteps_dirt: 'footsteps_dirt.wav',
  footsteps_sand: 'footsteps_sand.wav',
  footsteps_stone: 'footsteps_stone.wav',
  footsteps_wood: 'footsteps_wood.wav',
  footsteps_water: 'footsteps_water.wav',
  // gathering and interaction
  item_pickup: 'item_pickup.wav',       // items taken into the inventory (twigs from a tree, loot)
  plant_gather: 'plant_gather.wav',     // berries, mushrooms, fiber grass, bushes
  sticks_collect: 'sticks_collect.wav', // piles of sticks, driftwood
  wood_chop: 'wood_chop.wav',           // axe hits a tree
  tree_fall: 'tree_fall.wav',           // a felled tree cracks and falls
  stone_collect: 'stone_collect.wav',   // small stones picked up
  stone_hit: 'stone_hit.wav',           // axe chips a boulder
  metal_salvage: 'metal_salvage.wav',   // scrap, wrecked cars
  crate_open: 'crate_open.wav',         // crates, stashes, backpacks searched
  door_open: 'door_open.wav',
  door_close: 'door_close.wav',
  build_knock: 'build_knock.wav',       // a structure is built
  // animals and wildlife
  wolf_howl: 'wolf_howl.wav',
  wolf_growl: 'wolf_growl.wav',
  deer_sound: 'deer_sound.wav',
  rabbit_squeak: 'rabbit_squeak.wav',
  bird_chirp: 'bird_chirp.wav',
  owl_hoot: 'owl_hoot.wav',
  creature_call: 'creature_call.wav',   // the unknown creature somewhere in the woods
  branch_snap: 'branch_snap.wav',       // something stepped on a branch nearby
  // optional: no file is shipped for these, the procedural sound plays until you add one
  eat: '', drink: '', splash: '', swing: '', hurt: '', craft: '', ignite: '', bite: '', animal_hit: '',
  wings_flap: '', tree_land: '', tool_break: '', ui_click: '', sleep: ''
};
