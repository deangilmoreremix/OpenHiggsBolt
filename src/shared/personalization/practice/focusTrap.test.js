// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import { trapFocus } from './focusTrap.js';

afterEach(() => { document.body.innerHTML = ''; });

const tab = (shiftKey = false) => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey, bubbles: true, cancelable: true }));

describe('practice studio focus trap', () => {
  it('moves focus in, wraps Tab and Shift+Tab inside, and returns focus to the opener', () => {
    document.body.innerHTML = '<button id="open">Open</button><div id="dlg"><button id="a">A</button><input id="b"><button id="c">C</button></div><button id="outside">Out</button>';
    const opener = document.getElementById('open');
    opener.focus();
    const dlg = document.getElementById('dlg');
    const release = trapFocus(dlg);
    expect(document.activeElement.id).toBe('a');
    document.getElementById('c').focus();
    tab();
    expect(document.activeElement.id).toBe('a');
    tab(true);
    expect(document.activeElement.id).toBe('c');
    document.getElementById('outside').focus();
    tab();
    expect(dlg.contains(document.activeElement)).toBe(true);
    release();
    expect(document.activeElement).toBe(opener);
  });
});

describe('focus trap: dialog root focused', () => {
  it('Shift+Tab from the root goes to the last control and Tab to the first, never outside', () => {
    document.body.innerHTML = '<button id="before">Before</button><div id="dlg"><button id="a">A</button><button id="c">C</button></div>';
    const dlg = document.getElementById('dlg');
    const release = trapFocus(dlg);
    dlg.focus();
    expect(document.activeElement).toBe(dlg);
    tab(true);
    expect(document.activeElement.id).toBe('c');
    dlg.focus();
    tab();
    expect(document.activeElement.id).toBe('a');
    release();
  });
});
