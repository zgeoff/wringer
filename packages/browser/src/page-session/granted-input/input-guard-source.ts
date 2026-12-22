import { controlRoles } from './constants.ts';

interface GuardResult {
  readonly hasStopped: boolean;

  readonly form: string | null;
}

export interface InputGuard {
  // False when the element itself has no grant any more, so nothing may act on it.
  readonly isOpen: () => boolean;

  // Marks the control that the input stopped at with the attribute.
  readonly finish: (attribute: string) => GuardResult;
  readonly forget: (attribute: string) => void;
}

export type InputGuardMaker = (
  acted: unknown,
  granted: readonly unknown[],
  report: string,
) => InputGuard;

// The package has no DOM types, so this is source text. The browser turns Enter in a form, a label
// and an arrow key among radio buttons into a click on another control, so watching clicks covers
// each of them. Enter in a form with no submit button gives only a submit.
export const INPUT_GUARD_SOURCE = String.raw`(acted, granted, report) => {
  const roles = ${JSON.stringify(controlRoles)};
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
  const allowed = new Set(granted);

  // The page can have renamed the element since the locator found it.
  let stopped = allowed.has(acted) ? null : acted;

  // The browser submits on Enter only from a field, so a button's submit is its own script's.
  const isField = !acted.matches('button, input:is([type=button], [type=submit], [type=reset], [type=image])');
  let isEntered = false;

  // The report reaches the driver even when the page goes elsewhere right after.
  const stop = (node) => {
    if (stopped === null) {
      window[report]();
    }

    stopped ??= node;
  };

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
      if (event.type === 'click') {
        isEntered = false;
      } else if (isField && event.key === 'Enter') {
        isEntered = true;
      }

      return;
    }

    event.preventDefault();
    event.stopImmediatePropagation();

    if (starts.includes(event.type)) {
      stop(found);
    }
  };

  const onSubmit = (event) => {
    if (isEntered && event.submitter === null && event.target === acted.form) {
      event.preventDefault();
      event.stopImmediatePropagation();
      stop(event.target);
    }
  };

  const readActionPath = (action) => URL.parse(action, document.baseURI)?.pathname ?? action;

  const describeForm = (form) => {
    const name = ['aria-label', 'name', 'id'].map((key) => form.getAttribute(key)).find(Boolean);

    return name === undefined
      ? 'form that submits to ' + readActionPath(form.getAttribute('action') ?? '')
      : 'form ' + JSON.stringify(name);
  };

  // A submit never leaves the shadow root of its form.
  const root = acted.getRootNode();

  const types = [...starts, ...ends];

  for (const type of types) {
    window.addEventListener(type, onEvent, { capture: true, passive: false });
  }

  root.addEventListener('submit', onSubmit, { capture: true });

  return {
    isOpen: () => stopped === null,
    finish: (attribute) => {
      for (const type of types) {
        window.removeEventListener(type, onEvent, { capture: true });
      }

      root.removeEventListener('submit', onSubmit, { capture: true });

      if (stopped?.localName === 'form') {
        return { hasStopped: true, form: describeForm(stopped) };
      }

      stopped?.setAttribute(attribute, '');

      return { hasStopped: stopped !== null, form: null };
    },
    forget: (attribute) => stopped?.removeAttribute(attribute),
  };
}`;
