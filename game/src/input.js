// Input: the keyboard and the mouse, read fresh every frame. The game polls
// this (isDown for held keys, pressed for the edge of a press) and calls
// endFrame once per rendered frame so a press is only seen once.

export class Input {
  constructor() {
    this.keys = new Set();
    this.pressedKeys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this._onKeyDown = (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressedKeys.add(e.code);
      // Keep the page from scrolling on game keys.
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    };
    this._onKeyUp = (e) => {
      this.keys.delete(e.code);
    };
    this._onMouseMove = (e) => {
      this.mouse.x = e.clientX;
      this.mouse.y = e.clientY;
    };
    this._onMouseDown = (e) => {
      if (e.button === 0) {
        this.mouse.down = true;
        this.mouse.clicked = true;
      }
    };
    this._onMouseUp = (e) => {
      if (e.button === 0) this.mouse.down = false;
    };
    this._onBlur = () => {
      this.keys.clear();
      this.mouse.down = false;
    };
  }

  attach(target) {
    target.addEventListener('keydown', this._onKeyDown);
    target.addEventListener('keyup', this._onKeyUp);
    target.addEventListener('mousemove', this._onMouseMove);
    target.addEventListener('mousedown', this._onMouseDown);
    target.addEventListener('mouseup', this._onMouseUp);
    target.addEventListener('blur', this._onBlur);
  }

  isDown(code) {
    return this.keys.has(code);
  }

  // True only on the frame the key went down.
  pressed(code) {
    return this.pressedKeys.has(code);
  }

  // The WASD / arrow movement vector, normalised, plus sprint.
  moveVector() {
    let x = 0;
    let y = 0;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) y -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) y += 1;
    const len = Math.hypot(x, y);
    if (len > 0) {
      x /= len;
      y /= len;
    }
    return { x, y, sprint: this.isDown('ShiftLeft') || this.isDown('ShiftRight') };
  }

  // Call once per rendered frame, after the world has stepped.
  endFrame() {
    this.pressedKeys.clear();
    this.mouse.clicked = false;
  }
}

// A scripted input for the screenshot scenes and the play-test: it behaves
// like Input but the values are set by code instead of by the keyboard.
export class ScriptedInput {
  constructor() {
    this.keys = new Set();
    this.pressedKeys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.move = { x: 0, y: 0, sprint: false };
  }

  isDown(code) {
    return this.keys.has(code);
  }

  pressed(code) {
    return this.pressedKeys.has(code);
  }

  moveVector() {
    return this.move;
  }

  setMove(x, y, sprint) {
    this.move = { x, y, sprint: !!sprint };
  }

  press(code) {
    this.keys.add(code);
    this.pressedKeys.add(code);
  }

  release(code) {
    this.keys.delete(code);
  }

  endFrame() {
    this.pressedKeys.clear();
    this.mouse.clicked = false;
  }
}
