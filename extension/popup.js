/* Disguise and reveal only (private and shared-key messages need the app's keys). Nothing is stored or sent;
   closing the popup discards the text. Insert never presses send. */
(function () {
  const A = Confusius.Anywhere, $ = (s) => document.querySelector(s);
  let nonce = A.newNonce(), clip = 0;
  const out = () => ($('#orig').value ? A.disguise($('#orig').value, nonce) : '');
  const say = (m) => { $('#msg').textContent = m; };
  const refresh = () => { $('#pv').textContent = out(); };
  $('#orig').addEventListener('input', refresh);
  $('#mix').onclick = () => { nonce = A.newNonce(); refresh(); };
  const copy = async (t, label) => {
    if (!t) return say('Nothing to copy yet');
    await navigator.clipboard.writeText(t); say(label + ' copied as plain text. Clears in 30s');
    clearTimeout(clip); clip = setTimeout(() => navigator.clipboard.writeText('').catch(() => {}), 30000);
  };
  $('#co').onclick = () => copy($('#orig').value, 'Original');
  $('#cx').onclick = () => copy(out(), 'Disguised text');
  $('#ins').onclick = async () => {
    const text = out(); if (!text) return say('Nothing to insert yet');
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, args: [text], func: (t) => {
      const el = document.activeElement; if (!el) return false;
      if (el.isContentEditable) return document.execCommand('insertText', false, t);
      if ('value' in el) { el.setRangeText(t, el.selectionStart, el.selectionEnd, 'end'); el.dispatchEvent(new Event('input', { bubbles: true })); return true; }
      return false; } });
    say(res && res.result ? 'Inserted. Review it, then send it yourself.' : 'Click into a text field on the page first');
  };
  $('#rd').onclick = async () => {
    let t = ''; try { t = await navigator.clipboard.readText(); } catch (e) { return say('Could not read the clipboard'); }
    if (A.hasEnvelope(t)) { $('#rv').textContent = ''; return say('That is a private message. Open it in the Confusius app or keyboard.'); }
    const r = A.reveal(t);
    if (r === null) { $('#rv').textContent = ''; return say('Not a Confusius message. Copy the whole message.'); }
    $('#rv').textContent = r; $('#rv').classList.add('blur'); say('Revealed. Hold the button to read it.');
  };
  const peek = (on) => $('#rv').classList.toggle('blur', !on);
  $('#pk').addEventListener('mousedown', () => peek(true));
  ['mouseup', 'mouseleave'].forEach((e) => $('#pk').addEventListener(e, () => peek(false)));
})();
