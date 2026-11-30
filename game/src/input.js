// Keyboard + mouse input for EMBERFALL. The browser feeds real events into
// this object; the headless harness feeds synthetic ones with the same shape,
// so one update path serves play, bots and screenshot staging alike.
export function createInput() {
  return {
    up: false, down: false, left: false, right: false, sprint: false,
    attack: false, interact: false, dash: false, craft: false, build: false,
    pause: false, mute: false, eat: false, confirm: false,
    mouseX: 0, mouseY: 0, mouseDown: false,
    // edge-triggered presses, consumed by the game each step
    pressed: { attack: false, interact: false, dash: false, craft: false, build: false, pause: false, eat: false, confirm: false },
    hotbar: 0, // 1..6 pressed this step, 0 = none
  };
}

export function press(input, name) { input.pressed[name] = true; }
export function clearPressed(input) {
  for (const key of Object.keys(input.pressed)) input.pressed[key] = false;
  input.hotbar = 0;
}

const KEYMAP = {
  KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right',
  ShiftLeft: 'sprint', ShiftRight: 'sprint',
};
const PRESSMAP = {
  KeyE: 'interact', Space: 'dash', KeyQ: 'craft', KeyB: 'build',
  KeyP: 'pause', Escape: 'pause', KeyM: 'mute', KeyF: 'eat', Enter: 'confirm',
};

export function attachInput(input, target) {
  target.addEventListener('keydown', (event) => {
    if (KEYMAP[event.code]) { input[KEYMAP[event.code]] = true; event.preventDefault(); }
    if (PRESSMAP[event.code]) { input[PRESSMAP[event.code]] = true; press(input, PRESSMAP[event.code]); }
    if (event.code.startsWith('Digit')) {
      const n = Number(event.code.slice(5));
      if (n >= 1 && n <= 6) input.hotbar = n;
    }
    if (event.code === 'Space') event.preventDefault();
  });
  target.addEventListener('keyup', (event) => {
    if (KEYMAP[event.code]) input[KEYMAP[event.code]] = false;
  });
  target.addEventListener('mousemove', (event) => {
    input.mouseX = event.clientX; input.mouseY = event.clientY;
  });
  target.addEventListener('mousedown', (event) => {
    if (event.button === 0) { input.mouseDown = true; input.attack = true; press(input, 'attack'); }
  });
  target.addEventListener('mouseup', (event) => {
    if (event.button === 0) { input.mouseDown = false; input.attack = false; }
  });
  target.addEventListener('blur', () => {
    input.up = input.down = input.left = input.right = input.sprint = false;
    input.mouseDown = false; input.attack = false;
  });
}

export function moveVector(input) {
  const x = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  const y = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  const len = Math.hypot(x, y);
  if (len === 0) return { x: 0, y: 0 };
  return { x: x / len, y: y / len };
}
