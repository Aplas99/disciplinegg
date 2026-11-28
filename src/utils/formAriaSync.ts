// Synchronizes aria-invalid and aria-describedby with CSS :user-invalid
// and provides a fallback class when :user-invalid is unsupported.

export function installFormAriaSync(root: Document | HTMLElement = document): () => void {
  const supportsUserInvalid =
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    CSS.supports('selector(:user-invalid)');

  const flagged = new WeakSet<HTMLElement>();
  const dirtyMap = new WeakMap<HTMLElement, { interacted: boolean; blurred: boolean }>();

  const linkError = (el: HTMLElement, shown: boolean) => {
    const errorId = el.dataset.error;
    if (!errorId) return;
    const ids = (el.getAttribute('aria-describedby') || '')
      .split(/\s+/)
      .filter((id) => id && id !== errorId);
    if (shown) ids.push(errorId);
    if (ids.length > 0) el.setAttribute('aria-describedby', ids.join(' '));
    else el.removeAttribute('aria-describedby');
  };

  const syncControl = (target: EventTarget | null) => {
    if (!(target instanceof HTMLElement)) return;
    if (!target.matches('input, select, textarea')) return;

    const field = target as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    let isInvalid = false;

    if (supportsUserInvalid) {
      isInvalid = field.matches(':user-invalid');
    } else {
      const state = dirtyMap.get(field);
      isInvalid = Boolean(state?.interacted && state?.blurred && !field.validity.valid);
      field.classList.toggle('user-invalid-fallback', isInvalid);
    }

    if (isInvalid) {
      field.setAttribute('aria-invalid', 'true');
      linkError(field, true);
      flagged.add(field);
    } else if (flagged.has(field) || field.getAttribute('aria-invalid') !== 'true') {
      field.setAttribute('aria-invalid', 'false');
      linkError(field, false);
      flagged.delete(field);
    }
  };

  root.querySelectorAll('input, select, textarea').forEach((el) => {
    if (!el.hasAttribute('aria-invalid')) {
      el.setAttribute('aria-invalid', 'false');
    }
  });

  const onBlur = (e: Event) => {
    if (e.target instanceof HTMLElement && e.target.matches('input, select, textarea')) {
      const prev = dirtyMap.get(e.target) ?? { interacted: false, blurred: false };
      prev.blurred = true;
      dirtyMap.set(e.target, prev);
      syncControl(e.target);
    }
  };

  const onInput = (e: Event) => {
    if (e.target instanceof HTMLElement && e.target.matches('input, select, textarea')) {
      const prev = dirtyMap.get(e.target) ?? { interacted: false, blurred: false };
      prev.interacted = true;
      dirtyMap.set(e.target, prev);
      syncControl(e.target);
    }
  };

  const onChange = (e: Event) => {
    if (e.target instanceof HTMLElement && e.target.matches('input, select, textarea')) {
      const prev = dirtyMap.get(e.target) ?? { interacted: false, blurred: false };
      prev.interacted = true;
      prev.blurred = true;
      dirtyMap.set(e.target, prev);
      syncControl(e.target);
    }
  };

  const onInvalid = (e: Event) => {
    if (e.target instanceof HTMLElement && e.target.matches('input, select, textarea')) {
      dirtyMap.set(e.target, { interacted: true, blurred: true });
      syncControl(e.target);
    }
  };

  root.addEventListener('blur', onBlur, true);
  root.addEventListener('input', onInput, true);
  root.addEventListener('change', onChange, true);
  root.addEventListener('invalid', onInvalid, true);

  return () => {
    root.removeEventListener('blur', onBlur, true);
    root.removeEventListener('input', onInput, true);
    root.removeEventListener('change', onChange, true);
    root.removeEventListener('invalid', onInvalid, true);
  };
}
