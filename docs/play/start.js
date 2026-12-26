// Looks for WebGL before loading the game, so a browser without it gets a plain answer instead of a blank page.
const say = (text) => { document.getElementById('loading').textContent = text; };

if (!document.createElement('canvas').getContext('webgl2')) {
  say('This game draws in 3D with WebGL 2, and this browser has it turned off or missing. Try another browser, or turn on hardware acceleration in its settings.');
} else {
  import('./game.js').catch((err) => {
    say('The game did not load. Reload the page to try again.');
    console.warn(err);
  });
}
