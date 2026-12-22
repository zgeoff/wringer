export const STOPPED_ATTRIBUTE = 'data-wringer-stopped';

export interface InputGuard {
  readonly finish: () => boolean;
  readonly forget: () => void;
}

export type InputGuardMaker = (acted: unknown, granted: readonly unknown[]) => InputGuard;

// The package has no DOM types, so this is source text. The browser turns Enter in a form, a label
// and an arrow key among radio buttons into a click on another control, so watching clicks covers
// each of them.
export const INPUT_GUARD_SOURCE = String.raw`(acted, granted) => {
  const roles = [
    'button', 'checkbox', 'combobox', 'link', 'listbox', 'menuitem', 'menuitemcheckbox',
    'menuitemradio', 'option', 'radio', 'searchbox', 'slider', 'spinbutton', 'switch', 'tab',
    'textbox', 'treeitem',
  ];
  const activated = ':any-link, button, input, select, textarea, summary';
  const controls = [
    activated,
    'iframe, object, embed, audio[controls], video[controls]',
    '[contenteditable]:not([contenteditable="false" i])',
    ...roles.map((role) => '[role~="' + role + '" i]'),
  ].join(', ');

  // An event that starts something. The others only end what one of these began, which can be on a
  // control that the granted element has opened or moved the focus to.
  const starts = ['pointerdown', 'mousedown', 'keydown', 'keypress', 'beforeinput', 'click'];
  const ends = ['pointerup', 'mouseup', 'keyup', 'auxclick', 'dblclick'];
  const allowed = new Set([acted, ...granted]);
  let stopped = null;

  const isMissed = (path) =>
    !path.some((node) => node === acted || (node.localName === 'label' && node.control === acted));

  const findUngranted = (event) => {
    const path = event.composedPath().filter((node) => node.nodeType === 1);
    const reached = path.find((node) => node === acted || node.matches(controls));

    if (reached !== undefined && !allowed.has(reached)) {
      return reached;
    }

    if (event.type === 'click') {
      const link = path.find((node) => node.matches(activated));

      return link === undefined || allowed.has(link) ? null : link;
    }

    const isPointer = event.type === 'pointerdown' || event.type === 'mousedown';

    return isPointer && isMissed(path) ? (path[0] ?? null) : null;
  };

  const onEvent = (event) => {
    if (!event.isTrusted && !(event.type === 'click' && event.composedPath()[0] === acted)) {
      return;
    }

    const found = stopped ?? findUngranted(event);

    if (found === null) {
      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    if (starts.includes(event.type)) {
      stopped = found;
    }
  };

  const types = [...starts, ...ends];

  for (const type of types) {
    window.addEventListener(type, onEvent, { capture: true, passive: false });
  }

  return {
    finish: () => {
      for (const type of types) {
        window.removeEventListener(type, onEvent, { capture: true });
      }

      stopped?.setAttribute('${STOPPED_ATTRIBUTE}', '');

      return stopped !== null;
    },
    forget: () => stopped?.removeAttribute('${STOPPED_ATTRIBUTE}'),
  };
}`;
