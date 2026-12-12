# Portfolio

My personal site: what I've built, the open-source fixes I've had merged, and how to reach me.

**Live:** https://3t3rn4tu5.github.io/Portfolio/

![Portfolio hero: "I build web apps people actually use" beside a 3D wireframe globe](assets/og.jpg)

## What's on it

- **Hero** with a 3D wireframe globe drawn on a canvas: dots on a sphere, latitude and longitude lines, arcs that draw themselves between points, and a tilted orbit with a satellite. Drag it to spin; it leans toward the pointer.
- **Sticker planet**: the hero globe is a cartoon world with halftone continents, a striped night side, a chunky ring, labelled moons and one pin for each of my 80+ projects. Drag to spin it.
- **Toy-box hero**: the letters of my name drop in as chunky tiles with simple physics. Grab them, throw them and stack them; the little planet tile opens Explore.
- **Showpieces**: a split-curtain intro (once per visit), a cursor that labels what you can do, marquee bands that speed up with scrolling, a project gallery that slides sideways as you scroll on wide screens, a statement that lights up word by word, and contact letters that jump. All of it steps aside for reduced motion.
- **Explore** (button in the header and hero, or open `#explore`): the whole portfolio as a tiny planet. Every project is a glowing beacon on a lit, dotted world in a starry sky. Drag to turn it, tap a beacon or use ← → and the camera flies there, drawing your route across the surface while the project slides into a glass panel. It falls back to the regular sections where `<dialog>` isn't supported.
- **Selected work** as cards that tilt toward the pointer with a moving glare. Backend projects without a screenshot get a little terminal that types out what the API does.
- **Rebuilt college projects**: the first side projects, redone in 2026 with today's code.
- **Open source**: merged pull requests fetched live from GitHub's search API, cached for an hour, with a saved list if GitHub can't be reached.
- **About**: a timeline and two rows of tools that drift in opposite directions.

Motion throughout: words rise into the headline, sections slide in as you scroll, numbers count up, the nav follows the section you're reading, a reading bar runs along the top, and switching theme spreads the new one out from the button. `prefers-reduced-motion` turns all of it off.

**Style:** neobrutalism. Flat bright colours (yellow, pink, cyan, lime) with thick ink outlines and hard offset shadows, and no blur or glow. Buttons and cards lift on hover and press flat into their shadow on click. Light theme is a cream page; dark theme is charcoal with yellow shadows. The logo is a J on a yellow tile with a small pink planet, and the favicon matches.

## How it works

Plain HTML, CSS and ES modules, with no framework and no build step. Hosted on GitHub Pages.

| File | Job |
|---|---|
| `src/data.js` | Projects, rebuilds, timeline and skills: edit this to update the site |
| `src/globe.js` | The canvas globe and its sphere maths |
| `src/explore.js` | The Explore planet: landmarks, terrain, camera flights and the journey trail |
| `src/stage.js` | The toy-box hero: a tiny box-physics simulation and drag-to-throw |
| `src/flair.js` | Intro, cursor, marquee bands, sideways gallery, lit statement, jumping letters |
| `src/github.js` | Live merged pull requests from GitHub, with caching |
| `src/main.js` | Rendering and all the scroll and pointer motion |

## Run it

Serve the folder with any static server, for example:

```bash
npx serve .
```

Tests use Node's built-in runner (Node 20+):

```bash
npm test
```
