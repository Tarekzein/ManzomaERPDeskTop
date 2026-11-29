<x-filament-panels::page>
    <style>
        .mz-up { display: grid; gap: 1.25rem; max-width: 46rem; }
        .mz-up-grid { display: grid; gap: 1rem; grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr)); }
        .mz-up-field { display: grid; gap: .375rem; }
        .mz-up-field > span { font-size: .875rem; font-weight: 500; color: var(--gray-950); }
        .dark .mz-up-field > span { color: #fff; }
        .mz-up-hint { font-size: .8125rem; color: var(--gray-500); margin: 0; }
        .mz-up-file { display: grid; gap: .5rem; place-items: center; text-align: center; padding: 1.5rem 1rem; border: 1.5px dashed var(--gray-300); border-radius: .75rem; cursor: pointer; }
        .dark .mz-up-file { border-color: var(--gray-700); }
        .mz-up-file:hover, .mz-up-file.is-over { border-color: var(--primary-500); }
        .mz-up-file input { position: absolute; width: 1px; height: 1px; opacity: 0; }
        .mz-up-file strong { font-size: .9375rem; overflow-wrap: anywhere; }
        .mz-up textarea.fi-input { min-height: 5rem; resize: vertical; width: 100%; padding: .5rem .75rem; }
        .mz-up-check { display: flex; gap: .5rem; align-items: center; font-size: .875rem; }
        .mz-up-bar { height: .625rem; border-radius: 999px; background: var(--gray-200); overflow: hidden; }
        .dark .mz-up-bar { background: var(--gray-700); }
        .mz-up-bar > div { height: 100%; width: 0; background: var(--primary-600); transition: width .3s ease; }
        .mz-up-stats { display: flex; flex-wrap: wrap; justify-content: space-between; gap: .5rem; font-size: .8125rem; color: var(--gray-600); font-variant-numeric: tabular-nums; }
        .dark .mz-up-stats { color: var(--gray-400); }
        .mz-up-msg { font-size: .875rem; padding: .75rem 1rem; border-radius: .5rem; overflow-wrap: anywhere; }
        .mz-up-msg.is-error { background: var(--danger-50); color: var(--danger-700); }
        .mz-up-msg.is-ok { background: var(--success-50); color: var(--success-700); }
        .dark .mz-up-msg.is-error { background: color-mix(in oklab, var(--danger-500) 15%, transparent); color: var(--danger-300); }
        .dark .mz-up-msg.is-ok { background: color-mix(in oklab, var(--success-500) 15%, transparent); color: var(--success-300); }
        .mz-up-actions { display: flex; flex-wrap: wrap; gap: .75rem; }
        .mz-up [hidden] { display: none !important; }
    </style>

    <div wire:ignore>
        <x-filament::section>
            <form class="mz-up" id="mz-release-upload" novalidate
                  data-endpoint="{{ $endpoint }}" data-list="{{ $listUrl }}" data-csrf="{{ csrf_token() }}" data-max="{{ $maxBytes }}"
                  data-platforms='@json($platforms)'>
                <p class="mz-up-hint">{{ __('control.release_upload_help') }}</p>

                <label class="mz-up-file" id="mz-drop">
                    <x-filament::icon icon="heroicon-o-arrow-up-tray" class="h-8 w-8" style="width:2rem;height:2rem;color:var(--primary-600)" />
                    <strong id="mz-file-label">{{ __('control.release_choose_file') }}</strong>
                    <span class="mz-up-hint" id="mz-file-meta">{{ __('control.release_file_types') }}</span>
                    <input type="file" id="mz-file" accept=".exe,.msi,.dmg,.pkg,.zip">
                </label>

                <div class="mz-up-grid">
                    <label class="mz-up-field">
                        <span>{{ __('control.release_platform') }}</span>
                        <x-filament::input.wrapper>
                            <x-filament::input.select id="mz-platform" required>
                                <option value="">—</option>
                                @foreach ($platforms as $key => $platform)
                                    <option value="{{ $key }}">{{ $platform['label'] }}</option>
                                @endforeach
                            </x-filament::input.select>
                        </x-filament::input.wrapper>
                    </label>
                    <label class="mz-up-field">
                        <span>{{ __('control.release_version') }}</span>
                        <x-filament::input.wrapper>
                            <x-filament::input type="text" id="mz-version" dir="ltr" maxlength="40" placeholder="1.0.0" autocomplete="off" required />
                        </x-filament::input.wrapper>
                    </label>
                </div>

                <label class="mz-up-field">
                    <span>{{ __('control.release_notes') }}</span>
                    <x-filament::input.wrapper>
                        <textarea id="mz-notes" class="fi-input" maxlength="2000" rows="3" placeholder="{{ __('control.release_notes_placeholder') }}"></textarea>
                    </x-filament::input.wrapper>
                </label>

                <label class="mz-up-check">
                    <x-filament::input.checkbox id="mz-publish" checked />
                    {{ __('control.release_publish_now') }}
                </label>

                <div id="mz-progress" hidden style="display:grid;gap:.5rem">
                    <div class="mz-up-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div id="mz-bar"></div></div>
                    <div class="mz-up-stats"><span id="mz-stat-bytes" dir="ltr"></span><span id="mz-stat-rate" dir="ltr"></span></div>
                </div>

                <div id="mz-message" class="mz-up-msg" role="status" hidden></div>

                <div class="mz-up-actions">
                    <x-filament::button type="submit" id="mz-start" icon="heroicon-o-arrow-up-tray">{{ __('control.release_start') }}</x-filament::button>
                    <x-filament::button type="button" id="mz-cancel" color="gray" hidden>{{ __('control.release_cancel') }}</x-filament::button>
                    <x-filament::button tag="a" id="mz-done" href="{{ $listUrl }}" color="gray" hidden>{{ __('control.release_back') }}</x-filament::button>
                </div>
            </form>
        </x-filament::section>
    </div>

    <script>
    (() => {
        const form = document.getElementById('mz-release-upload');
        if (!form || form.dataset.ready) return;
        form.dataset.ready = '1';
        const t = @json($messages);
        const platforms = JSON.parse(form.dataset.platforms);
        const $ = (id) => document.getElementById(id);
        const fileInput = $('mz-file'), drop = $('mz-drop');
        let file = null, busy = false, cancelled = false, releaseId = null;

        const fmt = (n) => {
            const u = ['B', 'KB', 'MB', 'GB']; let i = 0; let v = n;
            while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
            return (i ? v.toFixed(v >= 100 ? 0 : 1) : v) + ' ' + u[i];
        };
        const ext = (name) => (name.split('.').pop() || '').toLowerCase();
        const say = (text, kind) => { const m = $('mz-message'); m.textContent = text || ''; m.hidden = !text; m.className = 'mz-up-msg' + (kind ? ' is-' + kind : ''); };
        const setBusy = (value) => {
            busy = value;
            $('mz-start').hidden = value; $('mz-cancel').hidden = !value;
            form.querySelectorAll('input, select, textarea').forEach((el) => { el.disabled = value; });
        };
        const progress = (sent, total, rate) => {
            const pct = total ? Math.floor((sent / total) * 1000) / 10 : 0;
            $('mz-progress').hidden = false;
            $('mz-bar').style.width = pct + '%';
            $('mz-bar').parentElement.setAttribute('aria-valuenow', String(Math.floor(pct)));
            $('mz-stat-bytes').textContent = fmt(sent) + ' / ' + fmt(total) + ' (' + pct + '%)';
            $('mz-stat-rate').textContent = rate ? fmt(rate) + '/s · ' + Math.max(0, Math.ceil((total - sent) / rate / 60)) + ' min' : '';
        };

        const choose = (selected) => {
            if (!selected) return;
            file = selected;
            $('mz-file-label').textContent = file.name;
            $('mz-file-meta').textContent = fmt(file.size);
            const e = ext(file.name), lower = file.name.toLowerCase();
            let platform = '';
            if (['exe', 'msi'].includes(e)) platform = 'windows';
            else if (/arm64|aarch64|apple-?silicon/.test(lower)) platform = 'mac_arm64';
            else if (/x64|x86_64|intel/.test(lower)) platform = 'mac_x64';
            if (platform) $('mz-platform').value = platform;
            const version = file.name.match(/(\d+\.\d+\.\d+(?:-(?:alpha|beta|rc)[0-9.]*)?)/i);
            if (version && !$('mz-version').value) $('mz-version').value = version[1];
            say('');
        };
        fileInput.addEventListener('change', () => choose(fileInput.files[0]));
        ['dragenter', 'dragover'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
        ['dragleave', 'drop'].forEach((n) => drop.addEventListener(n, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
        drop.addEventListener('drop', (e) => { if (!busy) choose(e.dataTransfer.files[0]); });

        class UploadError extends Error { constructor(message, status) { super(message); this.status = status; } }
        const call = async (method, url, body, headers = {}) => {
            const response = await fetch(url, {
                method, body, credentials: 'same-origin',
                headers: { Accept: 'application/json', 'X-CSRF-TOKEN': form.dataset.csrf, 'X-Requested-With': 'XMLHttpRequest', ...headers },
            });
            let data = null;
            try { data = await response.json(); } catch (_) { data = null; }
            if (!response.ok) {
                if (response.status === 419 || response.status === 401) throw new UploadError(t.expired, response.status);
                const first = data && data.errors ? Object.values(data.errors)[0] : null;
                throw new UploadError((first && first[0]) || (data && data.message) || ('HTTP ' + response.status), response.status);
            }
            return data;
        };
        const json = (method, url, payload) => call(method, url, payload ? JSON.stringify(payload) : undefined, payload ? { 'Content-Type': 'application/json' } : {});
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        const storageKey = () => 'mz-release-upload:' + [file.name, file.size, file.lastModified, $('mz-platform').value, $('mz-version').value.trim()].join('|');
        const remember = (id) => { try { id ? localStorage.setItem(storageKey(), id) : localStorage.removeItem(storageKey()); } catch (_) {} };
        const remembered = () => { try { return localStorage.getItem(storageKey()); } catch (_) { return null; } };

        const run = async () => {
            const platform = $('mz-platform').value, version = $('mz-version').value.trim();
            if (!file) return say(t.needFile, 'error');
            if (!platform) return say(t.needPlatform, 'error');
            if (!/^[0-9A-Za-z][0-9A-Za-z.+_-]*$/.test(version)) return say(t.needVersion, 'error');
            if (!platforms[platform].extensions.includes(ext(file.name))) return say(t.badType.replace(':types', platforms[platform].extensions.map((x) => '.' + x).join(', ')), 'error');
            if (file.size > Number(form.dataset.max)) return say(t.tooLarge, 'error');

            setBusy(true); cancelled = false; say(t.preparing);
            try {
                let state = null;
                const saved = remembered();
                if (saved) {
                    try { state = await json('GET', form.dataset.endpoint + '/' + saved); } catch (_) { state = null; }
                    if (state && (state.status !== 'uploading' || state.size !== file.size)) state = null;
                    if (state) say(t.resuming);
                }
                if (!state) {
                    state = await json('POST', form.dataset.endpoint, {
                        platform, version, file_name: file.name, size: file.size,
                        notes: $('mz-notes').value.trim() || null, publish: $('mz-publish').checked,
                    });
                }
                releaseId = state.id; remember(releaseId);
                let offset = state.received, attempts = 0;
                const started = Date.now(), startOffset = offset;
                progress(offset, file.size, 0);
                while (offset < file.size) {
                    if (cancelled) return;
                    say(t.uploading);
                    try {
                        const next = await call('POST', form.dataset.endpoint + '/' + releaseId + '/chunk',
                            file.slice(offset, offset + state.chunk_bytes), { 'Content-Type': 'application/octet-stream', 'X-Upload-Offset': String(offset) });
                        offset = next.received; attempts = 0;
                        const seconds = (Date.now() - started) / 1000;
                        progress(offset, file.size, seconds > 1 ? (offset - startOffset) / seconds : 0);
                    } catch (error) {
                        if (cancelled) return;
                        if (error.status === 419 || error.status === 401 || error.status === 422 || error.status === 403) throw error;
                        if (++attempts > 10) throw new UploadError(t.paused);
                        say(t.retrying.replace(':n', attempts), 'error');
                        await wait(Math.min(30000, 1000 * 2 ** attempts));
                        try { offset = (await json('GET', form.dataset.endpoint + '/' + releaseId)).received; } catch (_) {}
                    }
                }
                say(t.verifying);
                const done = await json('POST', form.dataset.endpoint + '/' + releaseId + '/complete');
                remember(null); releaseId = null;
                progress(file.size, file.size, 0);
                say((done.status === 'published' ? t.done : t.doneHidden) + '  SHA-256: ' + done.sha256, 'ok');
                $('mz-start').hidden = true; $('mz-cancel').hidden = true; $('mz-done').hidden = false;
                busy = false;
            } catch (error) {
                setBusy(false);
                say(error.message + (releaseId && error.status !== 422 ? ' ' + t.resume : ''), 'error');
            }
        };

        form.addEventListener('submit', (e) => { e.preventDefault(); if (!busy) run(); });
        $('mz-cancel').addEventListener('click', async () => {
            cancelled = true;
            const id = releaseId;
            releaseId = null;
            if (id) { try { await json('DELETE', form.dataset.endpoint + '/' + id); } catch (_) {} remember(null); }
            setBusy(false); $('mz-progress').hidden = true; say(t.cancelled);
        });
        window.addEventListener('beforeunload', (e) => { if (busy) { e.preventDefault(); e.returnValue = t.leave; } });
    })();
    </script>
</x-filament-panels::page>
