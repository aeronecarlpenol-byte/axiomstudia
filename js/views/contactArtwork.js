// Static illustration from the portfolio contact section.
export const contactArtwork = `<svg class="contact-sticker" aria-hidden="true" focusable="false" viewBox="0 0 600 600">
          <defs>
            <linearGradient id="aerone-ice" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="28" y2="309">
              <stop stop-color="#95eaff"/>
              <stop offset=".38" stop-color="#42baff"/>
              <stop offset="1" stop-color="#1757ae"/>
            </linearGradient>
            <!-- Sample the original photograph at its native 735 x 417 coordinates. -->
            <pattern id="blood-source" patternUnits="userSpaceOnUse" width="735" height="417">
              <image href="assets/contact/gojo.jpeg" width="735" height="417"/>
            </pattern>
            <linearGradient id="blood-edge" x1="0" x2="1" y1="0" y2=".2">
              <stop stop-color="#500b26"/>
              <stop offset=".45" stop-color="#bb2945"/>
              <stop offset="1" stop-color="#500b26"/>
            </linearGradient>
            <radialGradient id="drop-glint" cx=".32" cy=".25" r=".76">
              <stop stop-color="#ff8391"/>
              <stop offset=".23" stop-color="#ad1837"/>
              <stop offset="1" stop-color="#34071d"/>
            </radialGradient>
            <filter id="gojo-detail" color-interpolation-filters="sRGB">
              <feConvolveMatrix order="3" kernelMatrix="0 -1 0 -1 7 -1 0 -1 0" divisor="3" preserveAlpha="true"/>
              <feComponentTransfer>
                <feFuncR type="gamma" amplitude=".93" exponent="1.7" offset=".01"/>
                <feFuncG type="gamma" amplitude=".92" exponent="1.7" offset=".01"/>
                <feFuncB type="gamma" amplitude=".96" exponent="1.55" offset=".01"/>
              </feComponentTransfer>
            </filter>
            <radialGradient id="portrait-light">
              <stop offset=".58" stop-color="white"/>
              <stop offset="1" stop-color="black"/>
            </radialGradient>
            <mask id="portrait-zone" maskUnits="userSpaceOnUse" x="130" y="0" width="230" height="260">
              <ellipse cx="245" cy="150" rx="114" ry="116" fill="url(#portrait-light)"/>
            </mask>
            <linearGradient id="coat-fade" x2="0" y2="1">
              <stop offset=".8" stop-color="white"/>
              <stop offset="1" stop-color="black"/>
            </linearGradient>
            <mask id="coat-edge" maskUnits="userSpaceOnUse" x="0" y="0" width="735" height="410">
              <rect width="735" height="408" fill="url(#coat-fade)"/>
            </mask>
            <clipPath id="gojo-silhouette">
              <path clip-rule="evenodd" d="
                M245 60 Q250 52 269 54 L269 46 Q266 43 265 38
                L257 32 Q255 29 258 28 L266 33 Q271 31 266 26
                Q265 24 269 22 L276 26 L275 18 Q276 15 278 18
                L283 24 Q294 17 303 10 Q319 1 331 1
                Q340 2 344 13 Q349 24 346 44 L342 72 373 60 415 56 441 39
                451 31 454 60 Q462 39 475 35 L515 18 522 12 531 10
                Q566 -9 585 4 Q597 17 606 43 Q625 82 629 103 Q631 119 600 127
                C601 135 606 146 605 158 Q603 176 606 200
                Q604 218 596 229 C593 238 593 245 587 248
                Q582 249 580 244 L578 241
                Q571 252 562 258 C556 264 547 261 548 253
                Q549 247 555 236 C561 226 562 216 566 202
                Q571 189 571 175 C572 159 575 150 576 143
                Q578 136 580 131 C575 135 568 148 564 157
                L550 179 Q548 188 542 198 Q535 212 534 223
                L528 243 Q523 276 517 292
                L493 316 434 365 377 410
                319 410 367 344 415 289 399 297 Q391 329 336 341
                Q319 342 335 327 L352 315 Q304 322 267 300
                Q250 294 254 269 Q305 232 388 237 L390 229
                321 218 301 189 278 218 270 221 258 213 246 206 237 207
                239 191 226 202 235 179 216 200 221 183 209 214 205 180
                195 208 193 172 182 197 179 168 166 179 188 140 161 168
                176 132 160 149 181 111 150 132 181 98 153 104 196 90
                163 84 Q199 89 204 78 Q207 67 179 65 L225 59 209 40
                231 56 221 42 Q238 45 245 60 Z
                M508 166 C513 156 526 143 534 132
                Q539 126 542 125 C544 142 532 174 518 194
                Q510 181 508 166 Z"/>
            </clipPath>
            <linearGradient id="rift-light" gradientUnits="userSpaceOnUse" x1="42" y1="580" x2="850" y2="350">
              <stop stop-color="#0047ff" stop-opacity="0"/>
              <stop offset=".16" stop-color="#087aff"/>
              <stop offset=".32" stop-color="#ecffff"/>
              <stop offset=".46" stop-color="#48dfff"/>
              <stop offset=".67" stop-color="#0088ff"/>
              <stop offset=".84" stop-color="#91efff"/>
              <stop offset="1" stop-color="#0047ff" stop-opacity="0"/>
            </linearGradient>
            <radialGradient id="rift-aura">
              <stop stop-color="#00bcff" stop-opacity=".85"/>
              <stop offset=".38" stop-color="#0047ff" stop-opacity=".64"/>
              <stop offset="1" stop-color="#0047ff" stop-opacity="0"/>
            </radialGradient>
            <path id="rift-edge" pathLength="100" d="M46 586Q148 571 225 545L251 544 286 532 310 535 378 519 365 527 Q493 504 590 461T850 317"/>
            <path id="rift-trace" d="M86 577 Q205 561 344 523 T627 434 L683 385 824 305"/>
            <g id="rift-shard">
              <path fill="#062265" stroke="#2daeff" stroke-width=".7" d="M-8 4 2-7 7-3 3 4Z"/>
              <path fill="#85eaff" d="M-8 4 2-7 0 0Z"/>
              <path fill="#0055eb" d="M0 0 7-3 3 4Z"/>
            </g>
          </defs>
          <!-- Condensed AERONE lettering behind the silhouette. -->
          <g class="aerone-outline" transform="rotate(-3.5 300 148) translate(13 48) scale(.99 .64)" fill="#04132b"
             stroke="url(#aerone-ice)" stroke-width="3.2" stroke-linejoin="round" fill-rule="evenodd">
            <path d="M0 309 25 0H72L96 309H64L59 240H37L32 309ZM40 201H56L48 55Z"/>
            <path d="M105 0H181V40H139V129H173V169H139V269H181V309H105Z"/>
            <path d="M192 0H239Q281 0 281 48V111Q281 145 262 155L284 309H250L231 165H225V309H192ZM225 38V127H235Q248 127 248 113V52Q248 38 235 38Z"/>
            <path d="M293 48Q293 -4 339 -4T385 48V261Q385 313 339 313T293 261ZM327 49V260Q327 274 339 274T351 260V49Q351 35 339 35T327 49Z"/>
            <path d="M398 309V0H433L461 167V0H491V309H458L428 134V309Z"/>
            <path d="M504 0H580V40H538V129H572V169H538V269H580V309H504Z"/>
          </g>
          <!-- Rear lip and bent traces sit behind the character. -->
          <g class="rift-back" fill="none" stroke="url(#rift-light)">
            <ellipse cx="397" cy="493" rx="374" ry="91" transform="rotate(-15 397 493)" fill="url(#rift-aura)" stroke="none"/>
            <g stroke-width="1" opacity=".54">
              <use href="#rift-trace" y="19"/>
              <use href="#rift-trace" y="30"/>
              <use href="#rift-trace" y="54"/>
              <path d="M206 612 Q245 574 341 521 T411 415 M288 607Q305 552 390 511T495 424 M404 585Q393 537 465 483T571 400 M538 580Q463 528 545 468T681 349"/>
              <path d="M106 561H169L204 526Q412 500 596 409L640 362H733"/>
            </g>
            <path fill="#01071d" stroke-width="2" d="M74 583Q207 552 272 498L314 484 308 477 436 464 502 446 481 457Q619 424 807 337Q580 490 367 529Z"/>
            <path stroke-width="2" d="M83 571 Q215 554 305 476 L396 454 384 460 Q600 414 803 325"/>
          </g>
          <g transform="translate(0 148) scale(.81)" class="blood-layer">
            <g class="blood-trail">
              <path d="M129 0 Q91 33 66 65 L89 20 Q54 60 59 94 L65 125
                59 111 Q63 147 104 173 L89 151 Q121 196 219 247
                Q163 218 125 178 L144 196 119 173 93 145 83 121 89 155
                Q55 94 81 71 L110 48 99 50 Z
                M112 52 Q85 92 90 121 L96 99 101 84 98 74Z
                M68 145 Q99 186 167 218 L127 193 95 169Z"/>
              <path d="M497 319 Q599 300 666 270 L651 284 719 237 676 256
                699 231 Q645 275 569 291 L590 281 555 299Z"/>
            </g>
          </g>
          <g class="rift-rim">
          <g transform="translate(-135 154) scale(1.115)" clip-path="url(#gojo-silhouette)" mask="url(#coat-edge)">
            <image id="gojo-photo" href="assets/contact/gojo.jpeg" width="735" height="417"/>
            <use href="#gojo-photo" filter="url(#gojo-detail)" mask="url(#portrait-zone)"/>
          </g>
          </g>
          <!-- Foreground light overlaps the hem, below the reaching hand. -->
          <g class="rift-front" fill="none" stroke="url(#rift-light)">
            <use href="#rift-edge" stroke="#005aff" stroke-width="13" opacity=".8" style="filter:blur(6px)"/>
            <use href="#rift-edge" stroke-width="3"/>
            <use href="#rift-edge" class="rift-spark" stroke="#e7ffff" stroke-width="2"/>
            <path stroke-width="1.4" d="M103 590 Q271 544 326 546L382 529 415 530Q609 487 791 339 M173 583 231 562 256 564 328 539"/>
            <path fill="url(#rift-light)" stroke="none" d="M72 582Q238 553 307 525L287 537 403 511 352 530 297 538 242 554Z"/>
            <path d="M154 555Q95 535 202 513Q301 495 381 504T640 429" stroke-width="1.6"/>
          </g>
          <g class="rift-debris" aria-hidden="true">
            <use href="#rift-shard" x="129" y="541"/>
            <use href="#rift-shard" x="198" y="569"/>
            <use href="#rift-shard" x="330" y="565"/>
            <use href="#rift-shard" x="418" y="551"/>
            <use href="#rift-shard" x="512" y="480"/>
            <use href="#rift-shard" x="602" y="434"/>
            <use href="#rift-shard" x="628" y="476"/>
          </g>
          <g transform="translate(0 215) scale(.81)" class="blood-layer">
            <g class="blood-front">
              <path d="M1 175 Q19 248 42 257 L76 246 56 243 97 246 140 241
                Q110 249 93 262 L116 258 Q65 280 74 312
                Q95 390 162 410 Q131 409 110 404 Q56 378 51 333 L42 308 45 342
                31 303 28 275 7 247Z"/>
              <path d="M251 409 Q317 355 365 345 L403 338 376 346 455 335
                434 363 Q445 368 486 359 L505 365 Q546 340 616 333
                L589 344 698 319 612 350 570 366 639 371
                Q670 349 733 360 Q740 380 704 394 710 403 687 393
                Q649 393 634 406 L579 409 545 398 518 399 515 389
                469 382 420 373 388 357 Q331 350 251 409Z"/>
              <path class="blood-glint" pathLength="100" d="M294 380 Q361 337 411 359 T521 378 Q580 384 634 381 T726 369"/>
            </g>
            <g class="blood-drops" fill="url(#drop-glint)">
              <circle cx="70" cy="220" r="4"/><circle cx="45" cy="52" r="3"/>
              <circle cx="24" cy="80" r="2"/><circle cx="114" cy="241" r="3"/>
              <circle cx="176" cy="325" r="10"/><circle cx="205" cy="387" r="7"/>
              <circle cx="228" cy="290" r="6"/><circle cx="281" cy="337" r="4"/>
              <circle cx="427" cy="404" r="4"/><circle cx="533" cy="343" r="4"/>
              <circle cx="554" cy="310" r="2.5"/><circle cx="612" cy="297" r="3"/>
            </g>
          </g>
        </svg>`;
