export function introView(host) {
  const root = host.attachShadow({ mode: 'open' });
  root.innerHTML = `<link rel="stylesheet" href="css/intro.css"><aside>
<svg id="sky" viewBox="0 0 720 940" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
<defs><linearGradient id="night" x2="0" y2="1"><stop stop-color="#080b10"/><stop offset=".42" stop-color="#141e2b"/><stop offset=".72" stop-color="#6b859b"/><stop offset="1" stop-color="#11151c"/></linearGradient>
<radialGradient id="glow"><stop stop-color="#ff6241" stop-opacity=".35"/><stop offset="1" stop-color="#ff6241" stop-opacity="0"/></radialGradient>
<linearGradient id="sun" x2="0" y2="1"><stop stop-color="#ff644f"/><stop offset="1" stop-color="#db232a"/></linearGradient>
<filter id="grain"><feTurbulence baseFrequency=".75" numOctaves="3" stitchTiles="stitch"/></filter></defs>
<path fill="url(#night)" d="M0 0H720V940H0Z"/><g id="stars"></g>
<circle cx="505" cy="577" r="247" fill="url(#glow)"/><circle cx="505" cy="577" r="106" fill="url(#sun)"/>
<g fill="none" stroke="#fff" stroke-width=".8" opacity=".53" transform="rotate(-21 505 577)"><ellipse cx="505" cy="577" rx="347" ry="74"/><ellipse cx="505" cy="577" rx="399" ry="86" opacity=".36"/><circle cx="158" cy="577" r="4" fill="white"/></g>
<path d="M625 317l2 13 11 2-11 2-2 13-2-13-11-2 11-2z" fill="white"/>
<g id="peaks"></g><path fill="#080b10" d="M115 684v-27h5a26 26 0 0 1 52 0h6v27zM145 637l23-27 6 5-22 26z"/><path stroke="#f9d7aa" stroke-width="3" d="M128 666v6m12-6v6m12-6v6"/>
<path filter="url(#grain)" opacity=".08" d="M0 0H720V940H0Z"/></svg>
<header><svg width="49" height="44" viewBox="0 0 60 50" aria-hidden="true"><circle cx="41" cy="12" r="11" fill="#ed262e"/><path fill="white" d="M2 47L30 1l12 21-7 2-5-9-19 32zm40-18 5-3 12 21h-9zM30 22q0 5 5 5-5 0-5 5 0-5-5-5 5 0 5-5M17 42l13 4 13-4-13 7z"/><ellipse cx="30" cy="26" rx="31" ry="5" transform="rotate(-21 30 26)" fill="none" stroke="white" stroke-width="2"/></svg>Axiom Studia</header>
<article><h1>Your studies,<br><span>in one orbit.</span></h1><p>Plan your week, organize notes, and track grades.</p></article><footer>AXIOM STUDIA &nbsp; / &nbsp; ACADEMIC WORKSPACE</footer></aside>
<main><form style="width:min(390px,100%)"><section><h2 id="heading">Welcome</h2><p id="sub">Sign in to sync your studies across devices.</p>
<div id="providers">
<button type="button" class="social"><svg viewBox="0 0 24 24"><path fill="#4285f4" d="M23 12.3q0-1.2-.2-2H12v4.3h6.2a5.5 5.5 0 0 1-2.3 3.5l3.6 2.8Q23 18 23 12.3"/></svg>Continue with Google</button>
<button type="button" class="social"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="12" fill="#1877f2"/><path fill="white" d="M14 24V15h3l.5-3.5H14V9q0-2 2-2h1.7V4a23 23 0 0 0-3-.2Q10 4 10 9v2.5H7V15h3v9z"/></svg>Continue with Facebook</button>
<button type="button" class="social"><svg viewBox="0 0 24 24" fill="white"><path d="M12 0a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.4.7-4.1-1.4-4.1-1.4-.6-1.4-1.4-1.8-1.4-1.8-1.1-.8.1-.8.1-.8 1.2.1 1.9 1.3 1.9 1.3 1 1.9 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-6A4.7 4.7 0 0 1 5.6 8c-.1-.3-.6-1.6.1-3.3 0 0 1-.3 3.4 1.3a12 12 0 0 1 6 0c2.3-1.6 3.3-1.3 3.3-1.3.7 1.7.3 3 .1 3.3a4.8 4.8 0 0 1 1.3 3.3c0 4.7-2.8 5.7-5.5 6 .5.4.8 1.2.8 2.3v3.2c0 .3.2.7.8.6A12 12 0 0 0 12 0"/></svg>Continue with GitHub</button>
<small id="availability">Dimmed providers are not available yet.</small><div class="divider">or</div></div>
<label>Email address<input required id="email" type="email" placeholder="you@example.com" autocomplete="username"></label>
<div class="field" id="pass"><label>Password<input required type="password" id="pw" placeholder="Enter your password" autocomplete="current-password"></label><button type="button" id="forgot">Forgot password?</button><button type="button" id="eye" aria-label="Show or hide password"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M2 12Q12-3 22 12 12 27 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button></div>
<button type="submit" class="primary" id="go">Sign in</button><div id="message" role="status"></div><p class="signup"><span id="question">New to Axiom Studia?</span> <button type="button" id="toggle">Create account</button></p>
<button type="button" class="guest">Continue as guest <span>→</span></button><div id="start" hidden><button type="button" id="copy" class="primary">Copy guest workspace into this account</button><button type="button" id="empty" class="guest">Start with an empty account</button><button type="button" id="cancel-copy">Sign out and go back</button></div></section><slot name="legal"></slot></form></main>
`;
  const stars = root.getElementById('stars'),
    peaks = root.getElementById('peaks');
  root
    .querySelector('.social svg')
    .insertAdjacentHTML(
      'beforeend',
      '<path fill="#34a853" d="M12 24q4.5 0 7.5-3.1l-3.6-2.8C12 21 6.8 18.7 5.2 14.4l-3.8 3A12 12 0 0 0 12 24"/><path fill="#fbbc05" d="M5.2 14.4a7 7 0 0 1 0-4.8l-3.8-3a12 12 0 0 0 0 10.8z"/><path fill="#ea4335" d="M5.2 9.6a7.2 7.2 0 0 1 11.5-3.1L20 3A12 12 0 0 0 1.4 6.6z"/>',
    );
  let seed = 628,
    r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 230; i++)
    stars.insertAdjacentHTML(
      'beforeend',
      '<circle fill="white" cx="' +
        r() * 720 +
        '" cy="' +
        r() * 635 +
        '" r="' +
        (0.25 + r()) +
        '" opacity="' +
        (0.15 + r() * 0.7) +
        '"/>',
    );
  ['#53687d', '#384b61', '#243447', '#141f2c', '#080c12'].forEach((color, k) => {
    let d = 'M0 940',
      v = 0;
    for (let x = 0; x <= 720; x++) {
      v = 0.94 * v + (r() - 0.5) * 6;
      let y = 612 + k * 49 + 38 * Math.sin(x / 93 + k * 2) + 19 * Math.sin(x / 41 + k) + v;
      if (k === 4)
        y = 682 + x * 0.25 + 12 * Math.sin(x / 40) + v * 0.4 - 38 * Math.exp(-((x - 145) ** 2) / 4000);
      d += 'L' + x + ' ' + y.toFixed(1);
    }
    peaks.insertAdjacentHTML('beforeend', '<path fill="' + color + '" d="' + d + 'V940Z"/>');
  });

  return root;
}
