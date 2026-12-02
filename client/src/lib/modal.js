/**
 * Native <dialog> replacement for jquery.simplemodal.
 * Esc, backdrop click, focus trapping and inertness come for free.
 */

/** Only allow http(s) URLs (never javascript:, data:, ...) into the iframe. */
export function safeUrl(url) {
    try {
        const parsed = new URL(String(url).trim(), window.location.href);
        return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : null;
    } catch {
        return null;
    }
}

/**
 * Open a URL in a modal iframe.
 * @param {string} url
 * @param {{ closeLabel?: string, className?: string, onClose?: () => void }} [options]
 * @returns {HTMLDialogElement|null}
 */
export function openIframeModal(url, { closeLabel = 'close', className = 'tfs-modal', onClose } = {}) {
    const src = safeUrl(url);
    if (!src) {
        throw new Error(`TableFilterSort: refusing to open unsafe modal URL "${url}"`);
    }

    const dialog = document.createElement('dialog');
    dialog.className = className;
    dialog.setAttribute('aria-label', closeLabel);

    const close = document.createElement('button');
    close.type = 'button';
    close.className = `${className}-close`;
    close.textContent = closeLabel;

    const frame = document.createElement('iframe');
    frame.className = `${className}-frame`;
    frame.id = 'tfs-pop-up-i-frame';
    frame.name = 'tfs-pop-up-i-frame';
    frame.src = src;

    dialog.append(close, frame);
    document.body.append(dialog);

    close.addEventListener('click', () => dialog.close());
    // click on the ::backdrop (= the dialog element itself, outside its content)
    dialog.addEventListener('click', (event) => {
        if (event.target === dialog) dialog.close();
    });
    dialog.addEventListener('close', () => {
        dialog.remove();
        if (typeof onClose === 'function') onClose();
    });

    if (typeof dialog.showModal === 'function') {
        dialog.showModal();
    } else {
        dialog.setAttribute('open', '');
    }
    return dialog;
}
