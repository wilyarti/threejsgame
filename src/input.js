// Input capture layer with Pointer Lock + graceful drag-to-look & arrow-key fallback.
// Includes [P] Phone SMS UI, [K] Deadlock Interior Door, [G] Grab/Move Furniture,
// [X]/Right-Click Fire Gun, [Space] Jump, [Shift+Space] Skip, [Tab] Minimap, [O] Open Door.

export function bindInputListeners(canvas, input, callbacks = {}) {
  let isDragging = false;
  let lastDragX = 0;
  let lastDragY = 0;
  let debugKeyBuffer = '';

  function onKeyDown(e) {
    const code = e.code;
    if (code === 'Backquote' && !e.repeat) {
      e.preventDefault();
      if (callbacks.onToggleDebugPanel) callbacks.onToggleDebugPanel();
      return;
    }
    if (!e.repeat && /^[0-9]$/.test(e.key) && (!callbacks.isKeypadOpen || !callbacks.isKeypadOpen())) {
      debugKeyBuffer = (debugKeyBuffer + e.key).slice(-3);
      if (debugKeyBuffer === '999') {
        debugKeyBuffer = '';
        if (callbacks.onDebugCode) callbacks.onDebugCode();
      }
    }
    if (code === 'Tab') {
      e.preventDefault();
      if (!e.repeat && callbacks.onToggleMinimap) callbacks.onToggleMinimap();
      return;
    }
    if (code === 'KeyP' && !e.repeat) {
      e.preventDefault();
      if (callbacks.onTogglePhone) callbacks.onTogglePhone();
      return;
    }
    if (code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        if (e.shiftKey) input.skipPrepJustPressed = true;
        else input.jumpJustPressed = true;
      }
      return;
    }
    if (code === 'KeyK' && !e.repeat) input.deadlockJustPressed = true;
    if (code === 'KeyZ' && !e.repeat) input.rotateLeftJustPressed = true;
    if (code === 'KeyC' && !e.repeat) input.rotateRightJustPressed = true;
    if (code === 'KeyT' && !e.repeat) input.stackFurnitureJustPressed = true;
    if (code === 'Digit1' && !e.repeat) input.boltKeyJustPressed = 0;
    if (code === 'Digit2' && !e.repeat) input.boltKeyJustPressed = 1;
    if (code === 'Digit3' && !e.repeat) input.boltKeyJustPressed = 2;
    if (code === 'KeyW' || code === 'ArrowUp') input.forward = true;
    if (code === 'KeyS' || code === 'ArrowDown') input.backward = true;
    if (code === 'KeyA') input.left = true;
    if (code === 'KeyD') input.right = true;
    if (code === 'ArrowLeft') input.turnLeft = true;
    if (code === 'ArrowRight') input.turnRight = true;
    if (code === 'ShiftLeft' || code === 'ShiftRight') input.sprint = true;
    if (code === 'KeyE') {
      if (!input.interact) input.interactJustPressed = true;
      input.interact = true;
    }
    if (code === 'KeyG' && !e.repeat) {
      input.grabFurnitureJustPressed = true;
    }
    if (code === 'KeyX' && !e.repeat) {
      input.fireGunJustPressed = true;
    }
    if (code === 'KeyQ') {
      if (!input.peep) input.peepJustPressed = true;
      input.peep = true;
    }
    if (code === 'KeyO' && !e.repeat) {
      input.openDoorJustPressed = true;
    }
    if (code === 'KeyF' && !e.repeat) input.flashlightJustToggled = true;
    if (code === 'KeyV' && !e.repeat) input.cameraJustToggled = true;
    if (code === 'KeyM' && !e.repeat && callbacks.onToggleMute) callbacks.onToggleMute();
    if (code === 'KeyR' && !e.repeat && callbacks.onRestart) callbacks.onRestart();
    if ((code === 'KeyN' || code === 'Enter') && !e.repeat && callbacks.onNextNight) callbacks.onNextNight();
  }

  function onKeyUp(e) {
    const code = e.code;
    if (code === 'KeyW' || code === 'ArrowUp') input.forward = false;
    if (code === 'KeyS' || code === 'ArrowDown') input.backward = false;
    if (code === 'KeyA') input.left = false;
    if (code === 'KeyD') input.right = false;
    if (code === 'ArrowLeft') input.turnLeft = false;
    if (code === 'ArrowRight') input.turnRight = false;
    if (code === 'ShiftLeft' || code === 'ShiftRight') input.sprint = false;
    if (code === 'KeyE') input.interact = false;
    if (code === 'KeyQ') input.peep = false;
  }

  function onMouseMove(e) {
    if (document.pointerLockElement === canvas) {
      input.pointerLocked = true;
      input.mouseDeltaX += e.movementX || 0;
      input.mouseDeltaY += e.movementY || 0;
    } else if (isDragging) {
      input.mouseDeltaX += (e.clientX - lastDragX) * 1.45;
      input.mouseDeltaY += (e.clientY - lastDragY) * 1.45;
      lastDragX = e.clientX;
      lastDragY = e.clientY;
    }
  }

  function onMouseDown(e) {
    if (e.target !== canvas) return;
    if (callbacks.onUserGesture) callbacks.onUserGesture();
    if (e.button === 2) {
      e.preventDefault();
      input.fireGunJustPressed = true;
      return;
    }
    if (e.button === 0) {
      if (document.pointerLockElement !== canvas) {
        try {
          if (canvas.requestPointerLock) {
            const p = canvas.requestPointerLock();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          }
        } catch {
          // Graceful drag fallback if Pointer Lock is blocked
        }
        isDragging = true;
        lastDragX = e.clientX;
        lastDragY = e.clientY;
      } else {
        input.interact = true;
        input.interactJustPressed = true;
      }
    }
  }

  function onMouseUp(e) {
    if (e.button === 0) {
      isDragging = false;
      if (document.pointerLockElement === canvas) input.interact = false;
    }
  }

  function onContextMenu(e) {
    if (e.target === canvas) e.preventDefault();
  }

  function onPointerLockChange() {
    input.pointerLocked = document.pointerLockElement === canvas;
    if (!input.pointerLocked) isDragging = false;
  }

  function onBlur() {
    input.forward = false;
    input.backward = false;
    input.left = false;
    input.right = false;
    input.sprint = false;
    input.interact = false;
    input.peep = false;
    input.turnLeft = false;
    input.turnRight = false;
    isDragging = false;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('mousemove', onMouseMove);
  canvas.addEventListener('mousedown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);
  window.addEventListener('mouseup', onMouseUp);
  document.addEventListener('pointerlockchange', onPointerLockChange);
  window.addEventListener('blur', onBlur);

  return function unbind() {
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('mousemove', onMouseMove);
    canvas.removeEventListener('mousedown', onMouseDown);
    canvas.removeEventListener('contextmenu', onContextMenu);
    window.removeEventListener('mouseup', onMouseUp);
    document.removeEventListener('pointerlockchange', onPointerLockChange);
    window.removeEventListener('blur', onBlur);
  };
}

export function clearInputFrameDeltas(input) {
  input.mouseDeltaX = 0;
  input.mouseDeltaY = 0;
  input.interactJustPressed = false;
  input.deadlockJustPressed = false;
  input.peepJustPressed = false;
  input.openDoorJustPressed = false;
  input.grabFurnitureJustPressed = false;
  input.jumpJustPressed = false;
  input.skipPrepJustPressed = false;
  input.rotateLeftJustPressed = false;
  input.rotateRightJustPressed = false;
  input.stackFurnitureJustPressed = false;
  input.boltKeyJustPressed = -1;
  input.fireGunJustPressed = false;
  input.flashlightJustToggled = false;
  input.cameraJustToggled = false;
}
