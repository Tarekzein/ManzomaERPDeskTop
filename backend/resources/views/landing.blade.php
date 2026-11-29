@php
    $rtl = $locale === 'ar';
    $other = $rtl ? 'en' : 'ar';
    $cards = [
        'windows' => 'monitor',
        'mac_arm64' => 'laptop',
        'mac_x64' => 'laptop',
    ];
@endphp
<!doctype html>
<html lang="{{ $locale }}" dir="{{ $rtl ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>{{ __('landing.title') }}</title>
    <meta name="description" content="{{ __('landing.description') }}">
    <meta name="color-scheme" content="light dark">
    <link rel="icon" href="{{ asset('favicon.ico') }}">
    <link rel="stylesheet" href="{{ asset('css/control-font.css') }}">
    <style>
        :root {
            --paper: #f4f5f8; --sheet: #ffffff; --sheet-2: #f8f9fc; --ink: #202a3b; --ink-2: #49566e; --ink-3: #637086;
            --rule: #e2e6ef; --brand: #485e8b; --brand-hover: #364b75; --brand-soft: #edf1f9; --navy: #192438; --navy-ink: #e7ecf6;
            --danger: #b43d4c; --shadow: 0 2px 5px #19243806, 0 12px 32px #1924380a;
            --focus: 0 0 0 2px var(--sheet), 0 0 0 4px var(--brand);
        }
        @media (prefers-color-scheme: dark) {
            :root {
                --paper: #101620; --sheet: #18212f; --sheet-2: #1d2839; --ink: #edf1f8; --ink-2: #bcc8db; --ink-3: #9aaac2;
                --rule: #2c394e; --brand: #8fa6dc; --brand-hover: #b0c2ee; --brand-soft: #26354f; --navy: #0d1421; --danger: #f396a4;
                --shadow: none;
            }
        }
        * { box-sizing: border-box; }
        html { scroll-behavior: smooth; }
        body { margin: 0; background: var(--paper); color: var(--ink); font: 16px/1.6 'Cairo', system-ui, -apple-system, 'Segoe UI', sans-serif; -webkit-font-smoothing: antialiased; }
        a { color: inherit; }
        .wrap { width: 100%; max-width: 1080px; margin: 0 auto; padding: 0 16px; }
        header.top { background: var(--navy); color: var(--navy-ink); }
        .bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 64px; }
        .logo { display: flex; align-items: center; gap: 10px; font-weight: 700; font-size: 18px; text-decoration: none; white-space: nowrap; }
        @media (max-width: 520px) { .bar nav a { padding: 6px 8px; font-size: 13px; } .bar nav a.nav-optional { display: none; } }
        .logo-mark { display: grid; place-items: center; width: 34px; height: 34px; border-radius: 9px; background: #485e8b; color: #fff; font-size: 15px; }
        .bar nav { display: flex; align-items: center; gap: 4px; flex-wrap: wrap; justify-content: flex-end; }
        .bar nav a { padding: 6px 12px; border-radius: 8px; font-size: 14px; text-decoration: none; color: #b0bfd6; }
        .bar nav a:hover { color: #fff; background: #ffffff14; }
        .bar nav a:focus-visible { outline: 2px solid #b0c2ee; outline-offset: 2px; }
        .hero { background: var(--navy); color: var(--navy-ink); padding: 48px 0 72px; }
        .hero h1 { margin: 0 0 12px; font-size: clamp(28px, 5vw, 42px); line-height: 1.25; font-weight: 700; max-width: 22ch; text-wrap: balance; }
        .hero p { margin: 0 0 28px; color: #b0bfd6; max-width: 60ch; font-size: 17px; }
        .actions { display: flex; flex-wrap: wrap; gap: 12px; }
        .btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; min-height: 44px; padding: 0 20px; border-radius: 10px; border: 1px solid transparent; font: inherit; font-size: 15px; font-weight: 600; text-decoration: none; cursor: pointer; transition: background .15s, border-color .15s; }
        .btn:focus-visible { outline: none; box-shadow: var(--focus); }
        .btn-primary { background: #485e8b; color: #fff; }
        .btn-primary:hover { background: #5a73ad; }
        .btn-ghost { border-color: #ffffff33; color: #fff; }
        .btn-ghost:hover { background: #ffffff14; }
        .btn-solid { background: var(--brand); color: #fff; width: 100%; }
        @media (prefers-color-scheme: dark) { .btn-solid { color: #101620; } }
        .btn-solid:hover { background: var(--brand-hover); }
        .btn[aria-disabled="true"] { background: var(--sheet-2); color: var(--ink-3); border-color: var(--rule); cursor: not-allowed; }
        section.block { padding: 56px 0 8px; }
        .downloads { margin-top: -40px; padding-top: 0; }
        h2 { margin: 0 0 6px; font-size: 24px; line-height: 1.3; }
        .lead { margin: 0 0 24px; color: var(--ink-2); max-width: 65ch; }
        .panel { background: var(--sheet); border: 1px solid var(--rule); border-radius: 16px; box-shadow: var(--shadow); padding: 28px; }
        .grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
        .card { position: relative; display: flex; flex-direction: column; gap: 4px; padding: 20px; border: 1px solid var(--rule); border-radius: 12px; background: var(--sheet); }
        .card.is-recommended { border-color: var(--brand); box-shadow: 0 0 0 1px var(--brand); }
        .card-icon { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 10px; background: var(--brand-soft); color: var(--brand); margin-bottom: 8px; }
        .card h3 { margin: 0; font-size: 17px; }
        .muted { color: var(--ink-3); font-size: 13px; margin: 0; }
        .meta { margin: 8px 0 16px; font-size: 13px; color: var(--ink-2); font-variant-numeric: tabular-nums; }
        .meta span + span::before { content: '·'; margin: 0 6px; color: var(--ink-3); }
        .card .btn { margin-top: auto; }
        .badge { position: absolute; inset-inline-end: 14px; top: 14px; font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; background: var(--brand-soft); color: var(--brand); }
        .badge[hidden] { display: none; }
        .sha { margin: 10px 0 0; font: 11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--ink-3); overflow-wrap: anywhere; direction: ltr; text-align: start; }
        .hint { margin: 16px 0 0; font-size: 13px; color: var(--ink-3); }
        .signin { display: grid; gap: 24px; grid-template-columns: minmax(0, 1fr) minmax(0, 420px); align-items: start; }
        @media (max-width: 760px) { .signin { grid-template-columns: 1fr; } .panel { padding: 20px; } }
        label.field { display: grid; gap: 6px; font-size: 14px; font-weight: 600; }
        input[type=text] { width: 100%; min-height: 44px; padding: 0 12px; border: 1px solid var(--rule); border-radius: 10px; background: var(--sheet); color: var(--ink); font: inherit; font-size: 15px; direction: ltr; }
        input[type=text]:focus { outline: none; border-color: var(--brand); box-shadow: 0 0 0 3px var(--brand-soft); }
        input[aria-invalid="true"] { border-color: var(--danger); }
        .error { color: var(--danger); font-size: 13px; font-weight: 500; margin: 0; }
        .error[hidden] { display: none; }
        form.panel .btn { margin-top: 16px; }
        footer { padding: 48px 0 32px; color: var(--ink-3); font-size: 13px; text-align: center; }
        svg { flex: none; }
    </style>
</head>
<body>
<header class="top">
    <div class="wrap bar">
        <a class="logo" href="{{ url('/') }}"><span class="logo-mark" aria-hidden="true">M</span>{{ __('landing.brand') }}</a>
        <nav aria-label="{{ __('landing.brand') }}">
            <a class="nav-optional" href="#download">{{ __('landing.nav_download') }}</a>
            @if ($webEnabled)<a href="#signin">{{ __('landing.nav_signin') }}</a>@endif
            <a href="{{ url('/?lang='.$other) }}" lang="{{ $other }}" hreflang="{{ $other }}">{{ __('landing.switch_language') }}</a>
        </nav>
    </div>
</header>

<main>
    <div class="hero">
        <div class="wrap">
            <h1>{{ __('landing.hero_title') }}</h1>
            <p>{{ __('landing.hero_text') }}</p>
            <div class="actions">
                <a class="btn btn-primary" href="#download">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>
                    {{ __('landing.hero_download') }}
                </a>
                @if ($webEnabled)
                    <a class="btn btn-ghost" href="#signin">{{ __('landing.hero_signin') }}</a>
                @endif
            </div>
        </div>
    </div>

    <section class="block downloads" id="download" aria-labelledby="download-title">
        <div class="wrap">
            <div class="panel">
                <h2 id="download-title">{{ __('landing.downloads_title') }}</h2>
                <p class="lead">{{ __('landing.downloads_text') }}</p>
                <div class="grid">
                    @foreach ($cards as $platform => $icon)
                        @php($release = $releases[$platform] ?? null)
                        <article class="card" data-platform="{{ $platform }}">
                            <span class="badge" hidden>{{ __('landing.recommended') }}</span>
                            <span class="card-icon" aria-hidden="true">
                                @if ($icon === 'monitor')
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="20" height="14" x="2" y="3" rx="2"/><path d="M8 21h8"/><path d="M12 17v4"/></svg>
                                @else
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 5a2 2 0 0 1 2 2v8.5H4V7a2 2 0 0 1 2-2z"/><path d="M2 19h20"/><path d="M4 15.5 2 19"/><path d="m20 15.5 2 3.5"/></svg>
                                @endif
                            </span>
                            <h3>{{ __('landing.platform_'.$platform) }}</h3>
                            <p class="muted">{{ __('landing.platform_'.$platform.'_detail') }}</p>
                            @if ($release)
                                <p class="meta" dir="ltr" style="text-align:start">
                                    <span>{{ __('landing.version', ['version' => $release->version]) }}</span><span>{{ \App\Control\Models\DesktopRelease::formatBytes($release->size) }}</span>@if ($release->published_at)<span>{{ $release->published_at->timezone('Africa/Cairo')->format('Y-m-d') }}</span>@endif
                                </p>
                                <a class="btn btn-solid" href="{{ url('/download/'.$platform) }}" download>
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3"/><path d="m7 10 5 5 5-5"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/></svg>
                                    {{ __('landing.download') }}
                                </a>
                                @if ($release->sha256)
                                    <p class="sha" title="{{ __('landing.checksum') }}">{{ __('landing.checksum') }}: {{ $release->sha256 }}</p>
                                @endif
                            @else
                                <p class="meta">&nbsp;</p>
                                <span class="btn btn-solid" aria-disabled="true">{{ __('landing.not_available') }}</span>
                            @endif
                        </article>
                    @endforeach
                </div>
                <p class="hint">{{ __('landing.mac_hint') }}</p>
            </div>
        </div>
    </section>

    <section class="block" id="signin" aria-labelledby="signin-title">
        <div class="wrap signin">
            <div>
                <h2 id="signin-title">{{ __('landing.signin_title') }}</h2>
                <p class="lead">{{ $webEnabled ? __('landing.signin_text') : __('landing.signin_disabled') }}</p>
                @if ($webEnabled)<p class="muted">{{ __('landing.signin_local') }}</p>@endif
            </div>
            @if ($webEnabled)
                <form class="panel" id="company-form" action="{{ url('/open') }}" method="get" novalidate>
                    <label class="field" for="company">{{ __('landing.signin_label') }}</label>
                    <input type="text" id="company" name="company" autocomplete="off" spellcheck="false" autocapitalize="off"
                           placeholder="{{ __('landing.signin_placeholder') }}" aria-describedby="company-error" @if ($error) aria-invalid="true" @endif style="margin-top:6px">
                    <p class="error" id="company-error" role="alert" style="margin-top:6px" @unless ($error) hidden @endunless>{{ __('landing.signin_error') }}</p>
                    <button class="btn btn-solid" type="submit">{{ __('landing.signin_button') }}</button>
                </form>
            @endif
        </div>
    </section>
</main>

<footer>
    <div class="wrap">{{ __('landing.footer', ['year' => now()->year]) }}</div>
</footer>

<script>
(() => {
    // Highlight the installer that matches this computer (best effort; Apple Silicon vs Intel cannot always be told apart).
    const ua = navigator.userAgent || '';
    let platform = null;
    if (/Windows/i.test(ua)) platform = 'windows';
    else if (/Macintosh|Mac OS X/i.test(ua) && !/iPhone|iPad/i.test(ua)) {
        platform = 'mac_arm64';
        try {
            const gl = document.createElement('canvas').getContext('webgl');
            const info = gl && gl.getExtension('WEBGL_debug_renderer_info');
            const renderer = info ? String(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '';
            if (/Intel|AMD|Radeon/i.test(renderer)) platform = 'mac_x64';
        } catch (_) {}
    }
    const card = platform && document.querySelector('.card[data-platform="' + platform + '"]');
    if (card) { card.classList.add('is-recommended'); card.querySelector('.badge').hidden = false; }

    // Same rules as the browser app: a company code, /app/<code> or a full company link.
    const form = document.getElementById('company-form');
    if (!form) return;
    const input = document.getElementById('company'), error = document.getElementById('company-error');
    const parse = (raw) => {
        let value = raw.trim();
        if (!value) return null;
        if (/^https?:\/\//i.test(value)) { try { value = new URL(value).pathname; } catch (_) { return null; } }
        const match = value.match(/^\/?app\/([a-z0-9_]{2,40})(?:\/|$)/i);
        if (match) value = match[1];
        value = value.toLowerCase();
        return /^[a-z0-9_]{2,40}$/.test(value) ? value : null;
    };
    input.addEventListener('input', () => { error.hidden = true; input.removeAttribute('aria-invalid'); });
    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const slug = parse(input.value);
        if (!slug) { error.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
        location.assign('/app/' + slug);
    });
})();
</script>
</body>
</html>
