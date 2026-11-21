/**
 * Visual and accessibility review of the built game page (out/renderer/game.html)
 * in Arabic and English at wide, compact (720×600) and narrow (390px) sizes.
 * Spawned by verify-game-ui.mjs; writes screenshots next to the result.
 */
const { app, BrowserWindow } = require('electron')
const { writeFile } = require('node:fs/promises')
const { join } = require('node:path')
const assert = require('node:assert/strict')

const [root, output] = process.argv.slice(-2)
app.setPath('userData', join(output, 'profile'))
app.disableHardwareAcceleration()
app.on('window-all-closed', () => undefined)
const checks = []
let win

const js = (code) => win.webContents.executeJavaScript(code)
const settle = () => js('document.fonts.ready.then(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))))')
async function check(name, code) { assert.equal(await js(code), true, name); checks.push(name) }
async function shot(name) { await settle(); await new Promise((r) => setTimeout(r, 350)); await writeFile(join(output, name + '.png'), (await win.webContents.capturePage()).toPNG()) }
async function size(width, height) { win.setContentSize(width, height); await new Promise((r) => setTimeout(r, 250)); await settle() }
const noOverflow = `document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1`
const boardFits = `(() => { const b = document.querySelector('.board').getBoundingClientRect(); return b.width >= 200 && b.left >= 0 && b.right <= innerWidth + 1 })()`

app.whenReady().then(async () => {
  try {
    win = new BrowserWindow({ width: 980, height: 760, useContentSize: true, show: false, webPreferences: { offscreen: true, sandbox: true, contextIsolation: true } })
    await win.loadFile(join(root, 'out/renderer/game.html'))
    await js(`localStorage.clear()`)
    await win.webContents.reload()
    await new Promise((r) => win.webContents.once('did-finish-load', r))
    await settle()

    // ── Arabic first use ──
    await check('Arabic is the first-use language with RTL page direction', `document.documentElement.lang === 'ar' && document.documentElement.dir === 'rtl'`)
    await check('Arabic text uses the bundled Cairo font', `[...document.fonts].some(f => f.family === 'Cairo' && f.status === 'loaded')`)
    await check('The board never mirrors (fixed LTR cell order)', `document.querySelector('.board').getAttribute('dir') === 'ltr'`)
    await check('Defaults: vs computer, Normal, play as X, sound muted', `document.querySelector('input[name=mode][value=computer]').checked && document.querySelector('input[name=difficulty][value=normal]').checked && document.querySelector('input[name=symbol][value=X]').checked && document.querySelector('[aria-pressed]').getAttribute('aria-pressed') === 'false'`)
    await check('Every cell has a meaningful label', `[...document.querySelectorAll('[data-cell]')].every((c, i) => c.getAttribute('aria-label').includes(String(i + 1)))`)
    await check('Turn status is a polite live region', `document.querySelector('.arcade-status').getAttribute('aria-live') === 'polite' && document.querySelector('.arcade-status').textContent.length > 0`)
    for (const [w, h, label] of [[980, 760, 'wide'], [720, 600, 'compact'], [390, 844, 'narrow']]) {
      await size(w, h)
      await check(`Arabic ${label} layout (${w}×${h}) has no horizontal overflow and the whole board fits`, `${noOverflow} && ${boardFits}`)
      await shot(`game-ar-${label}`)
    }
    await size(980, 760)

    // ── Keyboard play ──
    await js(`document.querySelector('[data-cell="4"]').focus()`)
    await check('Exactly one board cell is in the tab order (roving focus)', `[...document.querySelectorAll('[data-cell]')].filter(c => c.tabIndex === 0).length === 1`)
    await js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))`)
    await check('ArrowRight moves to the cell on the right, also in Arabic', `document.activeElement.dataset.cell === '5'`)
    await js(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }))`)
    await check('ArrowUp moves up a row', `document.activeElement.dataset.cell === '2'`)
    await js(`document.activeElement.click()`)
    await check('Playing a focused cell places X and announces the computer turn', `document.querySelector('[data-cell="2"]').classList.contains('cell-x') && document.querySelector('[data-cell="2"]').getAttribute('aria-label').includes('X')`)
    await js(`new Promise(r => setTimeout(r, 900))`)
    await check('The computer answers exactly once', `document.querySelectorAll('.cell-o').length === 1 && document.querySelectorAll('.cell-x').length === 1`)
    await check('The players bar names You (X) and the Computer (O) and highlights whose turn it is', `(() => { const p = [...document.querySelectorAll('.player')]; return p.length === 2 && p[0].textContent.includes('أنت') && p[1].textContent.includes('الكمبيوتر') && p[0].classList.contains('active') && !p[1].classList.contains('active') })()`)
    await check("The computer's latest move is marked", `document.querySelectorAll('.cell.last').length === 1 && document.querySelector('.cell.last').classList.contains('cell-o')`)
    await check('Empty cells preview the mark you are about to play', `document.querySelector('.board').dataset.preview === 'x' && getComputedStyle(document.querySelector('.cell:not(.cell-x):not(.cell-o)'), '::after').backgroundImage.includes('svg')`)
    await js(`document.querySelector('[data-cell="2"]').click()`)
    await check('An occupied cell cannot be played again', `document.querySelectorAll('.cell-x').length === 1 && document.querySelector('[data-cell="2"]').getAttribute('aria-disabled') === 'true'`)
    // :focus-visible cannot be read through getComputedStyle, so assert the loaded rule itself.
    await check('Keyboard focus has a visible 3px high-contrast outline', `[...document.styleSheets].flatMap(s => [...s.cssRules]).some(r => r.selectorText === ':focus-visible' && /\\b3px solid var\\(--focus\\)/.test(r.style.outline || r.cssText))`)

    // ── Unfinished-round confirmation ──
    await js(`document.querySelector('input[name=difficulty][value=hard]').click()`)
    await settle()
    await check('Changing difficulty mid-round asks for confirmation first', `document.querySelector('dialog[open]') !== null && document.querySelector('input[name=difficulty][value=normal]').checked`)
    await shot('game-ar-confirm')
    await js(`[...document.querySelector('dialog[open]').querySelectorAll('button')].at(0).click()`)
    await settle()
    await check('Cancel keeps the round and the setting', `document.querySelector('dialog[open]') === null && document.querySelectorAll('.cell-x').length === 1`)

    // ── English ──
    await js(`[...document.querySelectorAll('.chip')].find(c => c.getAttribute('lang') === 'en').click()`)
    await settle()
    await check('The game-only language switch changes to English and LTR', `document.documentElement.lang === 'en' && document.documentElement.dir === 'ltr' && document.body.innerText.includes('Vs computer')`)
    await check('Changing language keeps the current match', `document.querySelectorAll('.cell-x').length === 1`)
    for (const [w, h, label] of [[980, 760, 'wide'], [720, 600, 'compact'], [390, 844, 'narrow']]) {
      await size(w, h)
      await check(`English ${label} layout (${w}×${h}) has no horizontal overflow and the whole board fits`, `${noOverflow} && ${boardFits}`)
      await shot(`game-en-${label}`)
    }
    await size(980, 760)

    // ── Win highlight and two-player ──
    await js(`(() => { localStorage.setItem('xo-arcade.game', JSON.stringify({ version: 1, settings: { mode: 'two-player', difficulty: 'normal', humanSymbol: 'X', sound: false, locale: 'en' }, board: [null,null,null,null,null,null,null,null,null], counted: false, scores: {} })); })()`)
    await win.webContents.reload(); await new Promise((r) => win.webContents.once('did-finish-load', r)); await settle()
    for (const cell of [0, 3, 1, 4, 2]) await js(`document.querySelector('[data-cell="${cell}"]').click()`)
    await settle()
    await check('A win highlights exactly the winning line and announces the winner', `document.querySelectorAll('.cell.win').length === 3 && document.querySelector('.arcade-status').textContent.includes('X wins')`)
    await check('The winning line is described to assistive technology', `[...document.querySelectorAll('.cell.win')].every(c => c.getAttribute('aria-label').includes('winning line'))`)
    await check('The round result is counted once in the scores', `document.querySelector('.score-x dd').textContent === '1'`)
    await js(`document.querySelector('[data-cell="8"]').click()`)
    await check('No move is accepted after the round ends', `document.querySelectorAll('.cell-x').length === 3 && document.querySelector('.score-x dd').textContent === '1'`)
    await check('The result line uses the winner colour without a gradient or emoji', `(() => { const s = document.querySelector('.arcade-status'); return s.classList.contains('win-x') && getComputedStyle(s).backgroundClip !== 'text' && !/\\p{Extended_Pictographic}/u.test(s.textContent) })()`)
    await check('The winner is highlighted in the players bar; no preview after the round', `document.querySelector('.player-x').classList.contains('winner') && document.querySelector('.player-o').classList.contains('faded') && !document.querySelector('.board').dataset.preview`)
    await shot('game-en-win')

    await check('Rematch is offered after the round ends', `[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Rematch')`)
    // The exact situation from the user's report: Arabic, vs computer, the human (X) has won.
    await js(`localStorage.setItem('xo-arcade.game', JSON.stringify({ version: 1, settings: { mode: 'computer', difficulty: 'normal', humanSymbol: 'X', sound: false, locale: 'ar' }, board: ['O',null,'O',null,'X','O','X','X','X'], counted: true, scores: { computer: { normal: { X: { win: 1, loss: 0, draw: 0 } } } } }))`)
    await win.webContents.reload(); await new Promise((r) => win.webContents.once('did-finish-load', r)); await settle()
    await check('Arabic human win reads "فزت!" in the winner colour', `document.querySelector('.arcade-status').textContent.trim() === 'فزت!' && document.querySelector('.arcade-status').classList.contains('win-x')`)
    await shot('game-ar-you-win')

    // ── Reduced motion ──
    await win.webContents.debugger.attach('1.3')
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
    await settle()
    await check('Reduced motion disables the win pulse and mark drawing', `getComputedStyle(document.querySelector('.cell.win')).animationName === 'none' && getComputedStyle(document.querySelector('.mark path, .mark circle')).animationName === 'none'`)
    await win.webContents.debugger.sendCommand('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })
    await settle()
    await check('Without the preference the win line animates', `getComputedStyle(document.querySelector('.cell.win')).animationName !== 'none'`)

    // ── Contrast of primary text and marks against the board ──
    await check('Text and both marks meet 4.5:1 contrast on the panel colour', `(() => {
      const lum = hex => hex.match(/\\w\\w/g).map(h => parseInt(h, 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0)
      const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + .05) / (y + .05) }
      const css = getComputedStyle(document.documentElement), v = n => css.getPropertyValue(n).trim().slice(1)
      return ['--text', '--text-2', '--x', '--o'].every(n => ratio(v(n), v('--panel')) >= 4.5)
    })()`)

    await writeFile(join(output, 'result.json'), JSON.stringify({ result: 'passed', checks }, null, 2))
    console.log(JSON.stringify({ result: 'passed', checks: checks.length, screenshots: output }))
    app.exit(0)
  } catch (error) {
    console.error(error.message)
    try { await shot('failure') } catch {}
    console.error('Evidence: ' + output)
    app.exit(1)
  }
})
