/**
 * The parts of the boat taught in "Learn the boat" (design section 10).
 * objects: names of the model's parts to light up when this one is chosen.
 * Where each part's dot sits on the model is in src/scene/partAnchors.js.
 */
export const GROUPS = [
  { id: 'sails', name: 'Sails' },
  { id: 'rig', name: 'Rig and ropes' },
  { id: 'hull', name: 'Hull' },
];

export const PARTS = [
  // Sails
  {
    id: 'mainsail', name: 'Mainsail', group: 'sails', objects: ['Mainsail'],
    what: 'The big sail behind the mast. Its front edge runs up the mast and its bottom edge along the boom.',
    when: 'Set by the mainsheet: in when sailing close to the wind, out as you bear away.',
  },
  {
    id: 'jib', name: 'Jib', group: 'sails', objects: ['Jib'],
    what: 'The sail in front of the mast, set on the forestay. It has no boom, so it is held by a sheet on each side.',
    when: 'It has to change sides in every tack and gybe, which is the jib sheet and winch work.',
  },
  {
    id: 'head', name: 'Head', group: 'sails',
    what: 'The top corner of a sail. The halyard clips on here to pull the sail up.',
  },
  {
    id: 'tack-corner', name: 'Tack (corner of the sail)', group: 'sails',
    what: 'The bottom front corner of a sail. On the mainsail it is where the boom meets the mast; on the jib it is at the bow.',
    when: 'One of three meanings of "tack". The others are the side the wind is on, and the turn through the wind.',
  },
  {
    id: 'clew', name: 'Clew', group: 'sails',
    what: 'The bottom back corner of a sail. The mainsail clew is held at the end of the boom by the outhaul. The jib sheets are tied to the jib clew.',
  },
  {
    id: 'luff', name: 'Luff', group: 'sails',
    what: 'The front edge of a sail: along the mast on the mainsail, along the forestay on the jib.',
    when: 'When a sail is let out too far, this edge flaps first. That is why a flapping sail is said to be "luffing".',
  },
  {
    id: 'leech', name: 'Leech', group: 'sails',
    what: 'The back edge of a sail, from the head down to the clew.',
  },
  {
    id: 'foot', name: 'Foot', group: 'sails',
    what: 'The bottom edge of a sail, from the tack to the clew.',
  },
  {
    id: 'battens', name: 'Battens', group: 'sails',
    what: 'Stiff strips in pockets along the leech of the mainsail. They hold the curved back edge of the sail out so it does not flop.',
  },
  {
    id: 'telltales', name: 'Telltales', group: 'sails',
    what: 'Light ribbons on the sails that show how the air is flowing over them.',
    when: 'Both streaming back: good trim. Windward one lifting: pull the sheet in or bear away. Leeward one fluttering: ease the sheet or head up.',
  },

  // Rig and ropes
  {
    id: 'mast', name: 'Mast', group: 'rig', objects: ['Mast'],
    what: 'The tall pole that carries the sails. It is held up by the forestay, backstay and shrouds.',
  },
  {
    id: 'boom', name: 'Boom', group: 'rig', objects: ['Boom'],
    what: 'The pole along the foot of the mainsail. It swings across the cockpit in a tack or gybe, so keep your head down.',
    when: 'Your tack is named for the side opposite the boom.',
  },
  {
    id: 'spreaders', name: 'Spreaders', group: 'rig', objects: ['Spreaders'],
    what: 'Struts sticking out from the mast. They hold the shrouds out wide so the shrouds can brace the mast sideways.',
  },
  {
    id: 'forestay', name: 'Forestay', group: 'rig', objects: ['Forestay'],
    what: 'The wire from the mast down to the bow. It stops the mast falling backwards, and the luff of the jib is attached along it.',
  },
  {
    id: 'backstay', name: 'Backstay', group: 'rig', objects: ['Backstay'],
    what: 'The wire from the top of the mast down to the stern. It stops the mast falling forwards.',
    when: 'On a J/24 it can be tightened to bend the mast and flatten the mainsail as the wind builds.',
  },
  {
    id: 'shrouds', name: 'Shrouds', group: 'rig', objects: ['Shrouds'],
    what: 'The wires from the mast down to each side of the boat. They stop the mast falling sideways.',
    when: 'On a run the boom can be let out until it is nearly touching them.',
  },
  {
    id: 'main-halyard', name: 'Main halyard', group: 'rig', objects: ['Main halyard'],
    what: 'The rope that pulls the mainsail up the mast. It is attached to the head of the sail and runs down inside the mast.',
    when: 'Used to hoist and lower the sail, not while sailing.',
  },
  {
    id: 'jib-halyard', name: 'Jib halyard', group: 'rig', objects: ['Jib halyard'],
    what: 'The rope that pulls the jib up the forestay. It is attached to the head of the jib.',
    when: 'Used to hoist and lower the sail, not while sailing.',
  },
  {
    id: 'mainsheet', name: 'Mainsheet', group: 'rig', objects: ['Mainsheet'],
    what: 'The rope that controls how far out the boom can swing. A "sheet" is always a rope that sets the angle of a sail.',
    when: 'In to head up, out to bear away. Pulled in to bring the boom to the middle before a gybe.',
  },
  {
    id: 'jib-sheets', name: 'Jib sheets', group: 'rig', objects: ['Port jib sheet', 'Starboard jib sheet'],
    what: 'Two ropes tied to the clew of the jib, one led down each side of the boat to a winch.',
    when: 'The one on the leeward side is the working sheet and holds the sail. The windward one is the lazy sheet, ready for the next tack.',
  },
  {
    id: 'vang', name: 'Vang (kicking strap)', group: 'rig', objects: ['Vang'],
    what: 'The tackle from the boom down to the foot of the mast. It stops the boom lifting.',
    when: 'It matters most off the wind, when the mainsheet is eased and no longer pulls the boom down.',
  },
  {
    id: 'outhaul', name: 'Outhaul', group: 'rig', objects: ['Outhaul'],
    what: 'The line that pulls the clew of the mainsail out toward the end of the boom. It runs back along the boom so it can be reached.',
    when: 'Tighter makes the bottom of the sail flatter for more wind. Eased makes it fuller for light wind.',
  },
  {
    id: 'cunningham', name: 'Cunningham', group: 'rig', objects: ['Cunningham'],
    what: 'A line that pulls down on the luff of the mainsail, just above the tack.',
    when: 'Tightened as the wind builds, to keep the fullest part of the sail from moving aft.',
  },
  {
    id: 'traveller', name: 'Traveller', group: 'rig', objects: ['Traveller'],
    what: 'The track across the cockpit that the bottom of the mainsheet slides along.',
    when: 'Moving it changes the angle of the boom without changing how hard the mainsheet pulls down.',
  },
  {
    id: 'winches', name: 'Winches', group: 'rig', objects: ['Port winch', 'Starboard winch'],
    what: 'Drums that give you the grip and power to pull in a loaded jib sheet. The sheet is wrapped round clockwise.',
    when: 'In a tack: load the new sheet on its winch, take the old one off as the jib flaps, then pull in on the new side.',
  },
  {
    id: 'cleats', name: 'Cleats', group: 'rig', objects: ['Cleats'],
    what: 'Fittings that hold a rope so you do not have to. There is one for each halyard and one beside each winch for the jib sheet.',
  },
  {
    id: 'windex', name: 'Windex', group: 'rig', objects: ['Windex'],
    what: 'The wind indicator at the top of the mast. The arrow points at where the wind is coming from, as felt on the moving boat.',
    when: 'The two fixed tabs mark the close-hauled angle. If the arrow tail sits over a tab, you are sailing as close to the wind as you can.',
  },

  // Hull
  {
    id: 'bow', name: 'Bow', group: 'hull',
    what: 'The front of the boat.',
  },
  {
    id: 'stern', name: 'Stern', group: 'hull',
    what: 'The back of the boat.',
    when: 'In a gybe it is the stern that passes through the wind.',
  },
  {
    id: 'transom', name: 'Transom', group: 'hull', objects: ['Transom'],
    what: 'The flat surface across the very back of the hull. On a J/24 the rudder hangs on it.',
  },
  {
    id: 'port', name: 'Port', group: 'hull',
    what: 'The left side of the boat when you are facing the bow. Its colour is red.',
    when: 'A boat on port tack has the wind coming over this side, and gives way to a boat on starboard tack.',
  },
  {
    id: 'starboard', name: 'Starboard', group: 'hull',
    what: 'The right side of the boat when you are facing the bow. Its colour is green.',
  },
  {
    id: 'hull', name: 'Hull', group: 'hull', objects: ['Hull'],
    what: 'The body of the boat.',
  },
  {
    id: 'keel', name: 'Keel', group: 'hull', objects: ['Keel'],
    what: 'The heavy fixed fin under the hull. Its weight keeps the boat upright and its shape stops the boat sliding sideways.',
  },
  {
    id: 'rudder', name: 'Rudder', group: 'hull', objects: ['Rudder'],
    what: 'The blade at the stern that steers the boat. It only works when water is flowing past it, so a stopped boat cannot steer.',
  },
  {
    id: 'tiller', name: 'Tiller', group: 'hull', objects: ['Tiller'],
    what: 'The wooden arm that turns the rudder. Push it away from the way you want to go: tiller to port turns the bow to starboard.',
  },
  {
    id: 'tiller-extension', name: 'Tiller extension', group: 'hull', objects: ['Tiller extension'],
    what: 'A hinged stick on the end of the tiller, so you can steer while sitting out on the side of the boat.',
  },
  {
    id: 'cockpit', name: 'Cockpit', group: 'hull', objects: ['Cockpit'],
    what: 'The sunken area at the back where the crew sit and work the tiller, sheets and winches.',
  },
  {
    id: 'pulpit', name: 'Pulpit', group: 'hull', objects: ['Pulpit'],
    what: 'The metal rail around the bow.',
  },
  {
    id: 'lifelines', name: 'Lifelines', group: 'hull', objects: ['Lifelines'],
    what: 'The wires along each side of the deck, held up by posts, to help keep the crew on board.',
  },
];

export const TACK_MEANINGS = [
  'A corner of a sail: the bottom front corner is the tack.',
  'The side the wind is on: on starboard tack the wind comes over the starboard side and the boom is out to port.',
  'The turn: to tack is to turn the bow through the wind so the sails change sides.',
];
