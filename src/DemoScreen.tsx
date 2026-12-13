import React, { memo } from 'react'

/** Dessin déterministe du mode démo. Aucune capture ni donnée d'un poste réel. */
const palettes = [
  ['#ba99ff', '#a186ed', '#e392fd', '#f094b9', '#77dacf', '#62bfd0', '#edb76c', '#88a5f2'],
  ['#60caba', '#93dbc8', '#7ea7dc', '#79b9f4', '#91b0cd', '#f19382', '#f7be8a', '#eca9b4'],
  ['#ffb35f', '#df987a', '#ff8793', '#d2a4d8', '#72c1ee', '#89beb8', '#98e5bd', '#8dd8e1'],
  ['#84c1f7', '#8ca6f1', '#a29ae9', '#a0dedc', '#54c4c6', '#99d6a4', '#d5a5db', '#f6cd76'],
]
const tracks = ['Kick', 'Drums', 'Perc', 'Bass', 'Keys', 'Pad', 'Lead', 'Vox']
const tempos = [112, 90, 124, 98, 120, 132, 95, 78]
function timelineTime(bar: number, tempo: number) {
  const seconds = Math.round((bar * 4 * 60) / tempo)
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
}
const ink = '#24262a'
const cyan = '#7bd5dd'
const amber = '#fcbe61'
const mint = '#82e6a3'
const range = (n: number) => Array.from({ length: n }, (_, i) => i)
type Pattern = { seed: number; colors: string[] }

function wave(width: number, height: number, seed: number) {
  // Deux enveloppes décalées donnent un signal dense à très petite échelle.
  return range(Math.floor(width / 1.5))
    .map((i) => {
      const envelope = 1 - ((i + seed) % 31) / 34
      const peak = height * (0.18 + envelope * Math.abs(Math.sin((i + 1) * (seed + 1.31))) * 0.8)
      return 'M' + i * 1.5 + ' -' + Math.ceil(peak) + 'V' + Math.ceil(peak * 0.8)
    })
    .join('')
}

function notes(width: number, pitchStep: number, seed: number) {
  return range(Math.floor(width / 9))
    .map((i) => {
      const pitch = (Math.floor(i / 4) + (i % 3) * seed + i) % 8
      return 'M' + i * 9 + ' ' + pitchStep * pitch + 'h' + (i % 4 === 3 ? 3 : 7)
    })
    .join('')
}

function Transport({ seed, session }: { seed: number; session: boolean }) {
  return (
    <g fontSize="11">
      <path d="M0 0H1280V34H0Z" fill="#404348" />
      <path
        d="M8 6h66v22H8zM78 6h55v22H78zM137 6h49v22H137zM190 6h62v22H190zM484 6h102v22H484zM730 6h72v22H730zM808 6h74v22H808zM1192 6h80v22H1192z"
        fill="#272a2e"
      />
      <text x="21" y="21" fill={cyan}>
        STUDIO
      </text>
      <text x="85" y="21">
        {tempos[seed % 8]}.00
      </text>
      <text x="148" y="21">
        4 / 4
      </text>
      <text x="199" y="21">
        1 mes.
      </text>
      <path d="M260 7h17v20h-17zM280 7h17v20h-17zM302 7h34v20h-34z" fill="#63676e" />
      <text x="264" y="21">
        −
      </text>
      <text x="284" y="21">
        +
      </text>
      <text x="308" y="21">
        ♯♭
      </text>
      <text x="508" y="21">
        {13 + seed * 2} . 3 . 1
      </text>
      <path d="M600 8v18l15-9z" fill={mint} />
      <rect x="625" y="10" width="14" height="14" rx="1" />
      <circle cx="658" cy="17" r="7" fill="#ee7d72" />
      <path d="M681 8h19v18h-19zM704 8h19v18h-19z" fill="#5c6065" />
      <text x="685" y="21">
        +
      </text>
      <text x="707" y="21">
        ↺
      </text>
      <text x="743" y="21">
        1 . 1 . 1
      </text>
      <text x="820" y="21">
        8 . 0 . 0
      </text>
      <text x="1038" y="21" fill="#f3f5f7">
        {session ? 'Session' : 'Arrangement'}
      </text>
      <text x="1140" y="21">
        MIDI
      </text>
      <rect x="1192" y="6" width={12 + seed} height="22" fill="#4a7978" />
      <text x="1227" y="21">
        {12 + seed} %
      </text>
    </g>
  )
}

function Browser({ color }: { color: string }) {
  const groups = [
    'COLLECTIONS',
    'Favoris',
    'Percussions',
    'Textures',
    'BIBLIOTHÈQUE',
    'Sons',
    'Batteries',
    'Instruments',
    'Effets audio',
    'Effets MIDI',
    'Clips',
    'Échantillons',
    'Grooves',
    'EMPLACEMENTS',
    'Packs',
    'Mes presets',
    'Projet actuel',
  ]
  return (
    <g>
      <rect x="7" y="39" width="181" height="484" rx="5" fill="#35383c" />
      <rect x="13" y="45" width="169" height="22" rx="3" fill={ink} />
      <circle cx="26" cy="55" r="5" fill="none" stroke="#bbbbbd" strokeWidth="1.5" />
      <path d="M30 59l5 5" stroke="#bbbbbd" />
      <text x="42" y="60" fill="#b9bbbc">
        Rechercher
      </text>
      {groups.map((label, i) => {
        const header = label === label.toUpperCase()
        return (
          <g key={label} transform={'translate(13 ' + (76 + i * 23) + ')'}>
            {i === 7 && <rect width="169" height="21" rx="2" fill={color} />}
            {header ? (
              <path d="M0 4H169" stroke="#5c6065" />
            ) : i < 4 ? (
              <circle cx="12" cy="10" r="4" fill={[ink, '#ef947e', amber, cyan][i]} />
            ) : (
              <path
                d={i < 13 ? 'M6 5h12v10H6zM9 10v5m3-8v8m3-5v5' : 'M6 5h5l2 2h6v9H6z'}
                fill="none"
                stroke={i === 7 ? ink : '#cdd0d5'}
              />
            )}
            <text
              x={header ? 6 : 25}
              y={header ? 18 : 14}
              fill={header ? '#a4a8ae' : i === 7 ? ink : '#e1e2e4'}
              fontSize={header ? 9 : 11}
            >
              {label}
            </text>
          </g>
        )
      })}
      <rect x="13" y="476" width="169" height="39" rx="3" fill={ink} />
      <path d="M20 488v14l11-7z" fill={cyan} />
      <path d={wave(135, 14, 2)} transform="translate(39 496)" stroke={color} strokeWidth="1.4" />
    </g>
  )
}

function Arrangement({ seed, colors }: Pattern) {
  const head = ((12 + seed * 2 + 0.5) * 103) / 8
  return (
    <g transform="translate(196 39)">
      <rect width="1077" height="484" rx="4" fill="#35383c" />
      <g transform="translate(0 26)">
        {tracks.map((label, i) => (
          <g key={label} transform={'translate(0 ' + i * 52 + ')'}>
            <rect width="825" height="50" fill={i % 2 ? '#484b50' : '#414449'} />
            <rect x="828" width="118" height="50" fill={colors[i]} />
            <text x="837" y="16" fill={ink} fontWeight="600">
              {i + 1}　{label}
            </text>
            <path d="M836 28h6l-3 4zM848 30h43" fill={ink} stroke={ink} opacity=".7" />
            <path d="M950 0h61v23h-61zM950 26h61v24h-61zM1014 26h42v24h-42z" fill="#252729" />
            <rect x="1014" y="1" width="42" height="21" rx="1" fill={amber} />
            <text x="1032" y="16" fill={ink}>
              {i + 1}
            </text>
            <text x="957" y="16">
              −{(i * 3 + seed) % 13}.0
            </text>
            <text x="957" y="42">
              Auto
            </text>
            <text x="1031" y="42">
              S
            </text>
            <path d="M1060 0h12v50h-12z" fill={ink} />
            <path
              d={'M1063 50v-' + (11 + i * 3) + 'm6 ' + (11 + i * 3) + 'v-' + (15 + i * 3)}
              stroke={mint}
              strokeWidth="4"
            />
            {range(8).map((bar) => {
              const key = seed * 19 + i * 13 + bar * 5
              if (key % 11 < 3 || (bar === 0 && i > 1) || (bar === 7 && i % 2 === 0)) return null
              return (
                <g key={bar} transform={'translate(' + (bar * 103 + 1) + ' 1)'}>
                  <rect width="102" height="48" rx="1" fill={colors[i]} opacity={bar % 3 ? 0.97 : 0.82} />
                  <rect width="102" height="13" fill={colors[i]} />
                  <text x="4" y="10" fill={ink} fontSize="9">
                    {label} {(key % 4) + 1}
                  </text>
                  {i === 0 || i === 7 || i === 1 ? (
                    <path
                      d={wave(98, 15, key)}
                      transform="translate(2 31)"
                      stroke={ink}
                      strokeWidth="1.25"
                    />
                  ) : (
                    <path
                      d={notes(99, 3.5, key)}
                      transform="translate(2 18)"
                      stroke={ink}
                      strokeWidth="2.4"
                    />
                  )}
                </g>
              )
            })}
          </g>
        ))}
      </g>
      {range(16).map((i) => (
        <g key={i} transform={'translate(' + i * 51.5 + ' 0)'}>
          <text x="5" y="12" fontSize="10">
            {1 + i * 4}
          </text>
          <path d="M0 16v426m25.75-416v416" stroke="#15191e" opacity=".27" />
        </g>
      ))}
      <path d="M104 22v-5h410v5" fill="none" stroke={amber} strokeWidth="3" />
      <path d={'M' + head + ' 19V441'} stroke="#fff" strokeWidth="1.5" />
      <path d={'M' + (head - 5) + ' 15h10l-5 8z'} fill="#fff" />
      <rect x="828" y="447" width="118" height="30" fill="#91acc5" />
      <text x="839" y="466" fill={ink}>
        Main
      </text>
      <path d="M956 462H1068" stroke={ink} strokeWidth="12" />
      <path d="M956 459h82m-82 6h77" stroke={mint} strokeWidth="4" />
      {range(8).map((i) => (
        <text key={i} x={i * 103 + 5} y="464" fontSize="10">
          {timelineTime(i * 8, tempos[seed % 8])}
        </text>
      ))}
      <text x="839" y="16">
        Pistes
      </text>
      <text x="964" y="16">
        Mixage
      </text>
    </g>
  )
}

function Knob({ x, y, angle, color = cyan }: { x: number; y: number; angle: number; color?: string }) {
  return (
    <g transform={'translate(' + x + ' ' + y + ')'}>
      <circle r="10" fill={ink} stroke="#797e83" strokeWidth="2" />
      <path d="M-8 9A12 12 0 0 1 4 -11" stroke={color} strokeWidth="2.5" fill="none" />
      <path d="M0 0v-8" stroke="#f1f3f4" strokeWidth="2" transform={'rotate(' + angle + ')'} />
    </g>
  )
}

function Session({ seed, colors }: Pattern) {
  return (
    <g transform="translate(196 39)">
      {[...tracks, 'A Echo', 'B Room', 'Main'].map((track, i) => {
        const level = 23 + ((i * 53 + seed * 19) % 83)
        const color = colors[i] ?? ['#c5c6ce', '#a8bdc6', '#efbe7b'][i - 8]
        return (
          <g key={track} transform={'translate(' + i * 98 + ' 0)'}>
            <rect width="96" height="484" rx="3" fill="#42454a" />
            <rect width="96" height="25" rx="2" fill={color} />
            <text x="7" y="17" fill={ink} fontWeight="600">
              {i < 8 ? i + 1 + '　' : ''}
              {track}
            </text>
            {range(8).map((row) => {
              const clip = i < 8 && (seed * i + row * 3 + i * 2 + seed) % 9 < 7 - Math.floor(row / 2)
              return (
                <g key={row} transform={'translate(0 ' + (27 + row * 23) + ')'}>
                  <rect width="96" height="21" fill={clip ? color : i === 10 ? '#55595e' : '#35383d'} />
                  {clip || i === 10 ? (
                    <>
                      <path d="M6 5v11l9-5.5z" fill={clip ? ink : '#e2e3e3'} />
                      <text x="23" y="14" fill={clip ? ink : '#e2e3e3'} fontSize="10">
                        {clip ? track : 'Scène'} {row + 1}
                      </text>
                    </>
                  ) : (
                    i < 8 && <rect x="5" y="7" width="7" height="7" fill="#63686a" />
                  )}
                </g>
              )
            })}
            <path d="M0 213h96v23H0zM6 242h83v17H6z" fill={ink} />
            <circle cx="13" cy="225" r="6" fill={mint} />
            <text x="29" y="229">
              {i + 1}.2.1
            </text>
            <text x="11" y="254" fontSize="10">
              {i === 10 ? 'Sortie 1/2' : 'Main'}
            </text>
            <Knob x={25} y={281} angle={level - 97} />
            <Knob x={67} y={281} angle={level - 87} />
            <text x="9" y="311">
              −{Math.round(level / 9)}.0
            </text>
            <text x="63" y="311">
              C
            </text>
            <path d="M29 322v110" stroke={ink} strokeWidth="5" />
            <path
              d={range(11)
                .map((k) => 'M15 ' + (324 + 10 * k) + 'h8m12 0h5')
                .join('')}
              stroke="#83868a"
            />
            <rect
              x="17"
              y={410 - level * 0.75}
              width="24"
              height="10"
              rx="2"
              fill="#c7cacf"
              stroke="#191d20"
            />
            <path d="M56 320h23v112H56z" fill={ink} />
            <path d={'M62 431v-' + level + 'M73 431v-' + (level - 5)} stroke={mint} strokeWidth="8" />
            <path d="M6 440h34v17H6z" fill={amber} />
            <text x="17" y="453" fill={ink}>
              {i + 1}
            </text>
            <path d="M43 440h23v17H43zM69 440h21v17H69z" fill={ink} />
            <text x="51" y="453">
              S
            </text>
            <circle cx="80" cy="449" r="4" fill={i === seed % 8 ? '#f0787d' : '#909396'} />
            <text x="6" y="475" fontSize="10">
              {track}
            </text>
          </g>
        )
      })}
    </g>
  )
}

function Editor({ seed, colors }: Pattern) {
  const color = colors[seed % 8]
  const piano = seed % 3 === 0
  return (
    <g transform="translate(7 531)">
      <rect width="1266" height="165" rx="4" fill="#3c3f44" />
      <rect width="181" height="22" fill={color} rx="2" />
      <text x="9" y="15" fontWeight="600" fill={ink}>
        {tracks[seed % 8]}　/　{piano ? 'Notes MIDI' : 'Échantillon'}
      </text>
      {['Début', 'Fin', 'Boucle', 'Durée'].map((s, i) => (
        <g key={s} transform={'translate(7 ' + (27 + i * 23) + ')'}>
          <text x="3" y="14" fontSize="10">
            {s}
          </text>
          <rect x="68" width="96" height="18" rx="2" fill={ink} />
          <text x="94" y="13">
            {[1, 9, 1, 8][i]} . 1 . 1
          </text>
        </g>
      ))}
      <rect x="9" y="127" width="155" height="25" rx="3" fill="#62676b" />
      <text x="68" y="144">
        {piano ? 'Legato' : 'Warp'}
      </text>
      <rect x="187" width="1079" height="165" fill={ink} />
      {range(16).map((i) => (
        <g key={i} transform={'translate(' + (230 + i * 64.5) + ' 0)'}>
          <text x="4" y="13" fontSize="10">
            {Math.floor(i / 4) + 1}.{(i % 4) + 1}
          </text>
          <path d="M0 18v140" stroke="#59616b" />
        </g>
      ))}
      {piano ? (
        <>
          {range(16).map((i) => (
            <g key={i} transform={'translate(190 ' + (18 + i * 7) + ')'}>
              <rect
                width="38"
                height="6"
                fill={[1, 3, 5, 8, 10].includes(i % 12) ? '#57595b' : '#e1e2e5'}
              />
              <path d="M40 0h1030" stroke="#45484b" />
            </g>
          ))}
          <path
            d={notes(1030, 10, seed + 5)}
            strokeWidth="5"
            stroke={color}
            transform="translate(232 37)"
          />
          <path
            d={range(64)
              .map((i) => 'M' + (232 + i * 16) + ' 161v-' + (5 + ((i * 7) % 26)))
              .join('')}
            stroke={color}
            strokeWidth="2"
          />
        </>
      ) : (
        <>
          {[55, 121].map((y) => (
            <path
              key={y}
              d={wave(1030, 29, seed + y)}
              transform={'translate(232 ' + y + ')'}
              stroke={color}
              strokeWidth="1.5"
            />
          ))}
          <path d="M230 88h1030" stroke="#666b6e" />
        </>
      )}
      <path d={'M' + (408 + 37 * seed) + ' 18v143'} stroke="white" />
    </g>
  )
}

function Devices({ seed, colors }: Pattern) {
  return (
    <g transform="translate(7 531)">
      {['Drum Rack', 'Saturateur', 'Égaliseur', 'Compresseur'].map((s, i) => (
        <g key={s} transform={'translate(' + [0, 218, 490, 994][i] + ' 0)'}>
          <rect width={[213, 267, 499, 272][i]} height="165" rx="4" fill="#45494e" />
          <rect width={[213, 267, 499, 272][i]} height="22" rx="3" fill="#5b6065" />
          <circle cx="12" cy="11" r="5" fill={amber} />
          <text x="25" y="15">
            {s}
          </text>
        </g>
      ))}
      {range(16).map((i) => (
        <g
          key={i}
          transform={'translate(' + (8 + 50 * (i % 4)) + ' ' + (29 + 32 * Math.floor(i / 4)) + ')'}
        >
          <rect width="47" height="29" rx="2" fill={i === seed % 16 ? colors[0] : ink} />
          <rect y="25" width="47" height="4" fill={colors[i % 8]} />
          <text x="6" y="16" fill={i === seed % 16 ? ink : '#e3e3e4'} fontSize="9">
            {['C', 'D', 'E', 'F'][i % 4]}
            {Math.floor(i / 4) + 1}
          </text>
        </g>
      ))}
      <rect x="225" y="29" width="253" height="73" rx="3" fill={ink} />
      <path d="M228 65h247M348 32v68" stroke="#576369" />
      <path d="M230 94C335 94 322 91 348 65S390 37 472 37" stroke={amber} strokeWidth="2" fill="none" />
      <rect x="497" y="29" width="483" height="126" rx="3" fill={ink} />
      <path
        d={range(130)
          .map(
            (i) =>
              'M' +
              (501 + i * 3.68) +
              ' 152v-' +
              Math.floor(
                (65 + 40 * Math.sin(i / 17)) * (0.9 + 0.1 * Math.sin((i + 1) * seed)) * (1 - i / 145),
              ),
          )
          .join('')}
        stroke="#607a89"
        strokeWidth="3.5"
      />
      <path d="M500 94h477M500 63h477M500 125h477" stroke="#899092" opacity=".45" />
      <path
        d="M500 150Q539 125 571 91T665 93T761 96T851 75T926 91L977 148"
        stroke={amber}
        strokeWidth="2.5"
        fill="none"
      />
      {[
        [571, 91],
        [665, 93],
        [761, 96],
        [851, 75],
        [926, 91],
      ].map(([x, y]) => (
        <circle key={x} cx={x} cy={y} r="5" fill={amber} />
      ))}
      <rect x="1001" y="29" width="257" height="73" rx="3" fill={ink} />
      <path d={wave(206, 30, seed)} transform="translate(1004 66)" stroke="#97adbb" />
      <path d="M1004 47h206" stroke={amber} />
      <path d="M1224 94V42m10 52V51" stroke={mint} strokeWidth="7" />
      <path d="M1245 35v19" stroke={amber} strokeWidth="7" />
      {['Drive', 'Base', 'Gain', 'Mix', 'Seuil', 'Ratio', 'Gain', 'Mix'].map((s, i) => (
        <g key={i} transform={'translate(' + (255 + (i % 4) * 63 + (i < 4 ? 0 : 778)) + ' 0)'}>
          <Knob x={0} y={125} angle={(((seed + 31) * (i + 1)) % 180) - 90} />
          <text y="153" textAnchor="middle" fontSize="10">
            {s}
          </text>
        </g>
      ))}
    </g>
  )
}

const Sequencer = memo(function Sequencer({ seed }: { seed: number }) {
  const colors = palettes[seed % palettes.length]
  const session = seed % 5 === 1 || seed % 5 === 4
  return (
    <svg
      viewBox="0 0 1280 720"
      width="100%"
      height="100%"
      role="img"
      aria-label={
        'Illustration de démonstration · ' + (session ? 'mixage en session' : 'arrangement musical')
      }
      fontFamily="Inter Variable, sans-serif"
      fontSize="11"
      fill="#d9dcdf"
    >
      <rect width="1280" height="720" fill="#191c20" />
      <Transport seed={seed} session={session} />
      <Browser color={colors[0]} />
      {session ? <Session seed={seed} colors={colors} /> : <Arrangement seed={seed} colors={colors} />}
      {seed % 4 < 2 ? <Devices seed={seed} colors={colors} /> : <Editor seed={seed} colors={colors} />}
      <rect x="7" y="702" width="1266" height="16" fill="#393d40" />
      <text x="17" y="714" fontSize="10">
        Projet de démonstration　/　{tracks[seed % 8]}
      </text>
      <text x="1133" y="714" fontSize="10">
        48 kHz　　24 bits　　1/16
      </text>
    </svg>
  )
})

export function DemoScreen({ seed }: { seed: number }) {
  return <Sequencer seed={Math.abs(Math.trunc(seed)) % 16} />
}
