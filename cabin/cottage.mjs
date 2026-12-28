// Draw only on built-in starter backgrounds. Never modify the selected artwork.
export function cottage(enter){
  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 215 135" class="nw-lodge${enter?' nw-arrival':''}">
    <path d="M0 136Q38 111 99 112T215 121V136" fill="#11282c" opacity=".72"/>
    <g stroke="#16272b" stroke-linejoin="round" stroke-width="3">
      <path d="M115 76V50H126V76M112 44H129V51H112Z" fill="#965237"/>
      <path d="M55 83L82 57L110 81V116H55Z" fill="#ae6540"/>
      <path d="M108 82H148V116H108Z" fill="#724535"/>
      <path d="M82 50L125 60L154 87H106ZM46 87L81 50L116 87H103L82 66L58 87Z" fill="#28534e"/>
      <path d="M48 84L81 50L125 60L151 84M87 55L115 84" stroke="#94c8b2" fill="none" stroke-width="2"/>
      <path d="M58 93H105M58 101H105M58 109H105M111 96H146M111 108H146" stroke-width="1.5" opacity=".65"/>
      <path d="M73 116V90Q82 83 91 90V116Z" fill="#513129"/>
      <circle cx="86" cy="103" r="2" fill="#f7cb7e" stroke="none"/>
      <path class="nw-windows" d="M117 92H138V108H117ZM78 74H86V82H78Z" fill="#ffde8d" stroke-width="2"/>
      <path d="M127 92V108M117 100H138" stroke-width="2"/>
    </g>
    <path d="M72 117H93L120 135H32Z" fill="#829494" opacity=".45"/>
    <path fill="#10262c" d="M174 48L158 78H164L151 96H159L145 116H204L188 96H196L183 78H189ZM28 75L17 93H21L10 108H16L6 123H52L40 108H45L35 93H39Z"/>
    <g class="nw-smoke" stroke="#fff3d2" stroke-width="3.4" stroke-linecap="round" fill="none">
      <path pathLength="1" d="M120 40C119 27 136 37 132 25S141 17 152 12"/>
      <path pathLength="1" d="M121 40C131 32 138 39 138 29S158 26 162 15"/>
    </g>
  </svg>`;
}
