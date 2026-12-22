# J/24 Sailing Simulator

A 3D sailing simulator that runs in the browser, for learning to sail a J/24. Use the keyboard on a computer, or hold a phone or tablet sideways and use the on-screen tiller and sheets.

**Play it: https://robpearlman.github.io/j24-simulator/**

You steer with the tiller and handle the mainsheet and both jib sheets. It teaches:

- the points of sail and which tack you are on
- when to tack and when to gybe, and the steps of each, including the jib sheet and winch work
- how to set the sails on each point of sail
- the names of the parts of the boat

There is a free sail mode, six courses at three levels of difficulty with quiz questions along the way, and a "Learn the boat" mode with 40 named parts.

Courses are sailed like a race: cross the start line between the committee boat and the pin, leave every mark to port, and cross the finish line. The simulator works out the turn each mark calls for (a tack, a gybe, or neither) and explains why.

## Run it

```
npm install
npm run dev
```

Other commands:

- `npm test` runs the tests for the sailing rules and the simulation.
- `npm run single` builds one self-contained file, `dist/j24-simulator.html`, that opens with a double-click.

## How it is built

Vite, Three.js and plain JavaScript modules. The boat, sails, water and sky are all made in code, with no downloaded models or images. Progress is saved in the browser only.

## Licence

MIT. See [LICENSE](LICENSE). Three.js is bundled under its own MIT licence.
