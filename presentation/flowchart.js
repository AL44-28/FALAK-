// Slide 5 uses these same five diagrams on desktop, in the zoom viewer and on phones.
// Scope each marker ID to its rendering so inline SVG arrows never share a target.
export const areaSvgs=[
`<svg class="focus-plot" xmlns="http://www.w3.org/2000/svg" viewBox="-24 113 620 358" role="group" aria-label="Fleet size">
<defs>
<marker id="focus-go" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#b5d4ec"/>
</marker>
<marker id="focus-yes" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#82efc1"/>
</marker>
<marker id="focus-no" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#ffcf78"/>
</marker>
</defs>
<g role="link" tabindex="0" data-focus-step="0" data-plot="01" data-route="6-0" aria-label="01 Fleet size">
<title>Open 01 · Fleet size</title>
<rect class="hit" x="-20" y="113" width="608" height="355" fill="transparent"/>
<ellipse cx="62" cy="157" rx="60" ry="23" fill="#82efc1"/>
<text x="62" y="164" fill="#062622" font-size="21" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Start</text>
<path d="M122 157H151" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="box node">
<rect x="152" y="124" width="416" height="66" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="360.0" y="150.96" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Set n = 1  ·  Sample every second</text>
<text x="360.0" y="175.96" fill="#a6d5ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Visible when elevation ≥ 10°</text>
</g>
<path d="M284 190V208" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="box node">
<rect x="0" y="209" width="568" height="86" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="284.0" y="235.48" fill="#82efc1" font-size="22" font-weight="700" text-anchor="middle" font-family="Space,Arial,sans-serif" >01   Fleet size  ·  Discrete PMF &amp; CDF</text>
<text x="284.0" y="258.46" fill="#f2f8ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Test each fixed n-satellite subset across all users.</text>
<text x="284.0" y="282.8" fill="#a6d5ff" font-size="20" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >P̂(Xₙ ≥ 1) = 1 − F̂ₙ(0) = 1 − N₀ / 6,000</text>
</g>
<path d="M183 295V311" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="decision node">
<path d="M3.0 353L183 312.0 363.0 353 183 394.0Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="183" y="348.54" fill="#f2f8ff" font-size="18.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Zero visibility gaps</text>
<text x="183" y="370.04" fill="#f2f8ff" font-size="18.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >for every user?</text>
</g>
<path d="M363 353H429" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="395" y="343" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<g class="box node">
<rect x="430" y="328" width="138" height="50" fill="#1d2433" stroke="#d6a65a" stroke-width="2" rx="3"/>
<text x="499.0" y="359.8" fill="#ffcf78" font-size="20" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >n ← n + 1</text>
</g>
<path d="M499 328V296" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<path d="M183 394V416" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="213" y="412" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<g class="box node">
<rect x="0" y="417" width="568" height="43" fill="#0c302f" stroke="#50cda4" stroke-width="2" rx="3"/>
<text x="284.0" y="445.3" fill="#82efc1" font-size="20" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >15 satellites  ·  100% observed visibility</text>
</g>
<path class="fc-indicator" d="M535 228h16m-6 -6l6 6 -6 6" stroke="#79e7c2" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</g>
</svg>`,
`<svg class="focus-plot" xmlns="http://www.w3.org/2000/svg" viewBox="-24 468 620 167" role="group" aria-label="Orbit count">
<defs>
<marker id="focus-go" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#b5d4ec"/>
</marker>
<marker id="focus-yes" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#82efc1"/>
</marker>
<marker id="focus-no" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#ffcf78"/>
</marker>
</defs>
<g role="link" tabindex="0" data-focus-step="1" data-plot="02" data-route="6-1" aria-label="02 Orbit count">
<title>Open 02 · Orbit count</title>
<rect class="hit" x="-20" y="468" width="608" height="164" fill="transparent"/>
<g class="box node">
<rect x="0" y="480" width="568" height="80" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="284.0" y="504.48" fill="#82efc1" font-size="22" font-weight="700" text-anchor="middle" font-family="Space,Arial,sans-serif" >02   Orbit count  ·  Bernoulli trials</text>
<text x="284.0" y="526.46" fill="#f2f8ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Compare 1–5 orbits with 15 satellites. Maximize p̂.</text>
<text x="284.0" y="549.46" fill="#a6d5ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >p̂ = outage-free sessions / 10,000</text>
</g>
<path d="M284 560V578" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="box node">
<rect x="0" y="579" width="568" height="43" fill="#0c302f" stroke="#50cda4" stroke-width="2" rx="3"/>
<text x="284.0" y="607.3" fill="#82efc1" font-size="20" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >2 orbits  ·  97.93% outage-free sessions</text>
</g>
<path class="fc-indicator" d="M535 498h16m-6 -6l6 6 -6 6" stroke="#79e7c2" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</g>
</svg>`,
`<svg class="focus-plot" xmlns="http://www.w3.org/2000/svg" viewBox="-24 630 620 448" role="group" aria-label="Orbit split">
<defs>
<marker id="focus-go" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#b5d4ec"/>
</marker>
<marker id="focus-yes" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#82efc1"/>
</marker>
<marker id="focus-no" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#ffcf78"/>
</marker>
</defs>
<g role="link" tabindex="0" data-focus-step="2" data-plot="03A" data-route="6-2" aria-label="03A Coverage">
<title>Open 03A · Coverage</title>
<rect class="hit" x="-20" y="632" width="608" height="220" fill="transparent"/>
<g class="box node">
<rect x="0" y="642" width="568" height="60" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="284.0" y="667.98" fill="#82efc1" font-size="22" font-weight="700" text-anchor="middle" font-family="Space,Arial,sans-serif" >03   Orbit split  ·  Joint PMF</text>
<text x="284.0" y="689.96" fill="#f2f8ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Test each of the 2¹⁵ = 32,768 assignments.</text>
</g>
<path d="M180 702V719" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="decision node">
<path d="M6.0 758L180 720.0 354.0 758 180 796.0Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="180" y="753.54" fill="#f2f8ff" font-size="18.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >All users meet</text>
<text x="180" y="775.04" fill="#f2f8ff" font-size="18.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >both targets?</text>
</g>
<path d="M354 758H417" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="385" y="747" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<g class="box node">
<rect x="418" y="734" width="150" height="48" fill="#1d2433" stroke="#d6a65a" stroke-width="2" rx="3"/>
<text x="493.0" y="764.46" fill="#ffcf78" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Skip split</text>
</g>
<path d="M180 796V817" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="210" y="814" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<g class="box node">
<rect x="0" y="818" width="452" height="34" fill="#10283c" stroke="#74a1ce" stroke-width="2" rx="3"/>
<text x="226.0" y="841.63" fill="#a6d5ff" font-size="19.5" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >03A   Coverage = 1 − P̂(0, 0)</text>
</g>
<path class="fc-indicator" d="M417 835h16m-6 -6l6 6 -6 6" stroke="#79e7c2" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</g>
<g role="link" tabindex="0" data-focus-step="2" data-plot="03B" data-route="6-3" aria-label="03B Joint visibility">
<title>Open 03B · Joint visibility</title>
<rect class="hit" x="-20" y="852" width="608" height="223" fill="transparent"/>
<g class="box node">
<rect x="0" y="852" width="452" height="52" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="226.0" y="873.13" fill="#a6d5ff" font-size="19.5" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >03B   Joint visibility = P̂(1, 1)</text>
<text x="226.0" y="895.62" fill="#f2f8ff" font-size="18" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Maximize the lowest P̂(1, 1) across cities.</text>
</g>
<path d="M226 904V921" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<path d="M493 782V956H404" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="decision node">
<path d="M49.0 956L226 922.0 403.0 956 226 990.0Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="226" y="962.29" fill="#f2f8ff" font-size="18.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >All splits tested?</text>
</g>
<path d="M49 956H-15V672H-1" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="18" y="945" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<path d="M226 990V1010" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="256" y="1007" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<g class="box node">
<rect x="0" y="1011" width="568" height="51" fill="#0c302f" stroke="#50cda4" stroke-width="2" rx="3"/>
<text x="284.0" y="1043.3" fill="#82efc1" font-size="20" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Orbit A = 8  ·  Orbit B = 7  ·  48.84% overlap in Abha</text>
</g>
<path class="fc-indicator" d="M417 867h16m-6 -6l6 6 -6 6" stroke="#79e7c2" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</g>
</svg>`,
`<svg class="focus-plot" xmlns="http://www.w3.org/2000/svg" viewBox="-24 111 620 968" role="group" aria-label="Handover timing">
<defs>
<marker id="focus-go" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#b5d4ec"/>
</marker>
<marker id="focus-yes" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#82efc1"/>
</marker>
<marker id="focus-no" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#ffcf78"/>
</marker>
</defs>
<g role="link" tabindex="0" data-focus-step="3" data-plot="04" data-route="7-0" aria-label="04 Handovers">
<title>Open 04 · Handovers</title>
<rect class="hit" x="-20" y="111" width="608" height="965" fill="transparent"/>
<g class="box node">
<rect x="0" y="124" width="568" height="193" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="284.0" y="155.82" fill="#82efc1" font-size="23" font-weight="700" text-anchor="middle" font-family="Space,Arial,sans-serif" >04   Handover timing  ·  Normal model</text>
<text x="284.0" y="183.46" fill="#f2f8ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >For each pass, weight time by the user count.</text>
<text x="284.0" y="212.46" fill="#bdd7ed" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >wₜ = users with a two-way link at second t</text>
<text x="284.0" y="242.48" fill="#a6d5ff" font-size="22" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >μ = Σ wₜ t / Σ wₜ</text>
<text x="284.0" y="271.48" fill="#a6d5ff" font-size="22" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >σ² = Σ wₜ (t − μ)² / Σ wₜ</text>
<text x="284.0" y="300.14" fill="#82efc1" font-size="21" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Trigger time   T = μ + σ</text>
</g>
<path d="M161 317V345" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="decision node">
<path d="M6.0 406L161 346.0 316.0 406 161 466.0Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="161" y="401.46" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >t ≥ T or current</text>
<text x="161" y="423.46" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >pass ended?</text>
</g>
<path d="M316 406H372" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="345" y="394" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<g class="box node">
<rect x="373" y="369" width="195" height="74" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="470.5" y="400.96" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Keep current</text>
<text x="470.5" y="423.96" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >satellite</text>
</g>
<path d="M161 466V501" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="194" y="491" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<g class="decision node">
<path d="M8.0 559L161 502.0 314.0 559 161 616.0Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="161" y="554.46" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >New eligible</text>
<text x="161" y="576.46" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >pass available?</text>
</g>
<path d="M314 559H352" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="333" y="546" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<g class="decision node">
<path d="M353.0 559L460 495.5 567.0 559 460 622.5Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="460" y="554.7" fill="#f2f8ff" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Current pass</text>
<text x="460" y="575.2" fill="#f2f8ff" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >still active?</text>
</g>
<path d="M460 495.5V444" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="491" y="478" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<path d="M161 616V672" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="194" y="651" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<path d="M460 622.5V672" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="489" y="653" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<g class="box node">
<rect x="0" y="673" width="284" height="115" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="142.0" y="708.13" fill="#f2f8ff" font-size="19.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Rank eligible passes</text>
<text x="142.0" y="736.62" fill="#a6d5ff" font-size="18" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Select the best pass.</text>
<text x="142.0" y="766.13" fill="#82efc1" font-size="19.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Switch satellite</text>
</g>
<g class="box node">
<rect x="310" y="673" width="258" height="115" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="439.0" y="707.96" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Try an active pass</text>
<text x="439.0" y="736.79" fill="#f2f8ff" font-size="18.5" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >If none is available,</text>
<text x="439.0" y="765.79" fill="#ffcf78" font-size="18.5" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >record no link.</text>
</g>
<path d="M568 406H582V813H142V788" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M439 788V813" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round"/>
<circle cx="284" cy="813" r="4" fill="#b5d4ec"/>
<path d="M284 813V841" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="decision node">
<path d="M101.5 896L284 842.0 466.5 896 284 950.0Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="284" y="891.46" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >6,000 checks per</text>
<text x="284" y="913.46" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >region complete?</text>
</g>
<path d="M101.5 896H-13V406H5" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="44" y="884" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<text x="54" y="922" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Next second</text>
<path d="M284 950V998" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="316" y="980" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<g class="box node">
<rect x="0" y="999" width="568" height="63" fill="#0c302f" stroke="#50cda4" stroke-width="2" rx="3"/>
<text x="284.0" y="1037.64" fill="#82efc1" font-size="21" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >69 handovers across five regions</text>
</g>
<path class="fc-indicator" d="M535 146h16m-6 -6l6 6 -6 6" stroke="#79e7c2" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</g>
</svg>`,
`<svg class="focus-plot" xmlns="http://www.w3.org/2000/svg" viewBox="-24 111 620 972" role="group" aria-label="Beam count">
<defs>
<marker id="focus-go" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#b5d4ec"/>
</marker>
<marker id="focus-yes" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#82efc1"/>
</marker>
<marker id="focus-no" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#ffcf78"/>
</marker>
</defs>
<g role="link" tabindex="0" data-focus-step="4" data-plot="05" data-route="7-1" aria-label="05 Beams">
<title>Open 05 · Beams</title>
<rect class="hit" x="-20" y="111" width="608" height="969" fill="transparent"/>
<g class="box node">
<rect x="0" y="124" width="568" height="72" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="284.0" y="153.98" fill="#82efc1" font-size="22" font-weight="700" text-anchor="middle" font-family="Space,Arial,sans-serif" >05   Beam count  ·  Conditional probability</text>
<text x="284.0" y="179.96" fill="#f2f8ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Start with b = 1 beam per satellite. Test up to 5.</text>
</g>
<path d="M284 196V217" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="box node">
<rect x="0" y="218" width="568" height="75" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="284.0" y="249.3" fill="#f2f8ff" font-size="20" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >100 users × 100 trials = 10,000 sessions</text>
<text x="284.0" y="274.79" fill="#bdd7ed" font-size="18.5" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Reset online time, current gap and longest gap.</text>
</g>
<path d="M284 293V315" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="box node">
<rect x="0" y="316" width="568" height="71" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="284.0" y="346.64" fill="#82efc1" font-size="21" font-weight="700" text-anchor="middle" font-family="Space,Arial,sans-serif" >Assign one beam per region when available</text>
<text x="284.0" y="369.96" fill="#f2f8ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Prioritize regions that have waited longest.</text>
</g>
<path d="M284 387V409" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="decision node">
<path d="M46.0 460L284 410.0 522.0 460 284 510.0Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="284" y="455.56" fill="#f2f8ff" font-size="18.4" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Valid link and two-way</text>
<text x="284" y="476.96" fill="#f2f8ff" font-size="18.4" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >exchange in the last 10 s?</text>
</g>
<path d="M46 460H5V517H132V541" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="39" y="505" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<path d="M522 460H563V517H436V541" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="532" y="505" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<g class="box node">
<rect x="0" y="542" width="264" height="75" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="132.0" y="573.64" fill="#82efc1" font-size="21" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >online_s += 1</text>
<text x="132.0" y="598.96" fill="#a6d5ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >gap_s = 0</text>
</g>
<g class="box node">
<rect x="304" y="542" width="264" height="75" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="436.0" y="573.64" fill="#ffcf78" font-size="21" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >gap_s += 1</text>
<text x="436.0" y="598.79" fill="#f2f8ff" font-size="18.5" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >Update max_gap_s.</text>
</g>
<path d="M132 617V635H436V617" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round"/>
<path d="M284 635V653" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="decision node">
<path d="M89.0 700L284 654.0 479.0 700 284 746.0Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="284" y="695.46" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >6,000 s logged</text>
<text x="284" y="717.46" fill="#f2f8ff" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >for each session?</text>
</g>
<path d="M89 700H-15V352H-1" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="37" y="688" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<text x="53" y="725" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Next second</text>
<path d="M284 746V772" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="316" y="766" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<g class="box node">
<rect x="0" y="773" width="568" height="86" fill="#0e2036" stroke="#6589b1" stroke-width="2" rx="3"/>
<text x="284.0" y="799.14" fill="#82efc1" font-size="21" font-weight="700" text-anchor="middle" font-family="Space,Arial,sans-serif" >Count sessions meeting both targets</text>
<text x="284.0" y="822.46" fill="#f2f8ff" font-size="19" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >online_s ≥ 5,400  and  max_gap_s ≤ 10</text>
<text x="284.0" y="846.63" fill="#a6d5ff" font-size="19.5" font-weight="400" text-anchor="middle" font-family="Body,Arial,sans-serif" >P̂(pass | b) = passed / 10,000</text>
</g>
<path d="M194 859V876" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-go)"/>
<g class="decision node">
<path d="M12.0 917L194 877.0 376.0 917 194 957.0Z" fill="#233354" stroke="#99b6e2" stroke-width="2.2"/>
<text x="194" y="912.62" fill="#f2f8ff" font-size="18" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >All 10,000</text>
<text x="194" y="933.62" fill="#f2f8ff" font-size="18" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >sessions passed?</text>
</g>
<path d="M376 917H426" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<text x="401" y="905" fill="#ffcf78" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">No</text>
<g class="box node">
<rect x="427" y="892" width="141" height="50" fill="#1d2433" stroke="#d6a65a" stroke-width="2" rx="3"/>
<text x="497.5" y="923.63" fill="#ffcf78" font-size="19.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >b ← b + 1</text>
</g>
<path d="M568 917H586V256H569" class="route" fill="none" stroke="#ffcf78" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-no)"/>
<path d="M194 957V977" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<text x="225" y="974" fill="#82efc1" font-size="17.5" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" paint-order="stroke" stroke="#07111f" stroke-width="4" stroke-linejoin="round">Yes</text>
<g class="box node">
<rect x="0" y="978" width="568" height="40" fill="#0c302f" stroke="#50cda4" stroke-width="2" rx="3"/>
<text x="284.0" y="1004.8" fill="#82efc1" font-size="20" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >5 beams per satellite  ·  100% passed</text>
</g>
<path d="M284 1018V1035" class="route" fill="none" stroke="#82efc1" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#focus-yes)"/>
<ellipse cx="284" cy="1054" rx="111" ry="19" fill="#82efc1"/>
<text x="284" y="1061" fill="#062622" font-size="21" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Plot results</text>
<path class="fc-indicator" d="M535 146h16m-6 -6l6 6 -6 6" stroke="#79e7c2" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
</g>
</svg>`];

export const diagrams=[
`<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Discrete PMF & CDF" viewBox="0 0 760 580" class="open-diagram">
<defs>
<marker id="ID-line" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--line)"/>
</marker>
<marker id="ID-mint" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--mint)"/>
</marker>
<marker id="ID-ochre" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--ochre)"/>
</marker>
</defs>
<g class="way" data-plot="01" tabindex="0" role="link" aria-label="Open Discrete PMF & CDF plot">
<title>Open Discrete PMF & CDF plot</title>
<g class="fc-draw " style="--delay:30ms" data-piece="start">
<rect x="168.0" y="12" rx="24" width="222" height="48" class="start-node"/>
<text x="279" y="43" fill="var(--pale)" font-size="22" font-family="Space,Body,sans-serif" font-weight="500" text-anchor="middle">n = 1  ·  100 min</text>
</g>
<path class="wire" style="--delay:75ms" pathLength="1" fill="none" d="M279 60V99" stroke="var(--line)" marker-end="url(#ID-line)"/>
<g class="fc-draw " style="--delay:160ms" data-piece="process">
<rect x="51.0" y="103.0" width="456" height="96" class="process-node" rx="9"/>
<text x="279" y="142" fill="var(--white)" font-size="25" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">Discrete PMF &amp; CDF</text>
<text x="279" y="176" fill="var(--ice)" font-size="23" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">P̂(Xₙ ≥ 1) = 1 − F̂ₙ(0)</text>
</g>
<path class="wire" style="--delay:235ms" pathLength="1" fill="none" d="M279 199V247" stroke="var(--line)" marker-end="url(#ID-line)"/>
<g class="fc-draw " style="--delay:330ms" data-piece="decision">
<path class="diamond" d="M279 251.0L466.0 327 279 403.0 92.0 327Z"/>
<text x="279" y="320.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Zero visibility gaps</text>
<text x="279" y="350.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">for every user?</text>
</g>
<path class="wire" style="--delay:490ms" pathLength="1" fill="none" d="M466 327H537" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<g class="fc-draw " style="--delay:540ms" data-piece="branch">
<text x="501" y="312" fill="var(--ochre)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">No</text>
</g>
<g class="fc-draw " style="--delay:590ms" data-piece="loop">
<rect x="541" y="294" width="195" height="66" rx="8" class="again"/>
<text x="638.5" y="335" fill="var(--ochre)" font-size="23" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">n ← n + 1</text>
<text x="639" y="393" fill="var(--pale)" font-size="18" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">14 satellites · 92 s missed</text>
</g>
<path class="wire" style="--delay:630ms" pathLength="1" fill="none" d="M638 294V165Q638 151 624 151H510" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<path class="wire" style="--delay:760ms" pathLength="1" fill="none" d="M279 403V465" stroke="var(--mint)" marker-end="url(#ID-mint)"/>
<g class="fc-draw " style="--delay:785ms" data-piece="branch">
<text x="312" y="441" fill="var(--mint)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Yes</text>
</g>
<g class="fc-draw finish" style="--delay:850ms" data-piece="result">
<rect x="9" y="467" width="540" height="102" fill="transparent"/>
<text x="266" y="515" fill="var(--mint)" font-size="42" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">15 satellites</text>
<path class="go-glyph" transform="translate(408 501) scale(1.28)" d="M-9 0H9 M2 -7L9 0L2 7" stroke="var(--mint)" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<text x="279" y="553" fill="var(--pale)" font-size="21" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">100% observed visibility</text>
</g>
</g>
</svg>`,
`<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Bernoulli trials" viewBox="0 0 760 580" class="open-diagram">
<defs>
<marker id="ID-line" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--line)"/>
</marker>
<marker id="ID-mint" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--mint)"/>
</marker>
<marker id="ID-ochre" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--ochre)"/>
</marker>
</defs>
<g class="way" data-plot="02" tabindex="0" role="link" aria-label="Open Bernoulli trials plot">
<title>Open Bernoulli trials plot</title>
<g class="fc-draw " style="--delay:30ms" data-piece="start">
<rect x="124.0" y="12" rx="24" width="310" height="48" class="start-node"/>
<text x="279" y="43" fill="var(--pale)" font-size="22" font-family="Space,Body,sans-serif" font-weight="500" text-anchor="middle">15 satellites  ·  1–5 orbits</text>
</g>
<path class="wire" style="--delay:75ms" pathLength="1" fill="none" d="M279 60V99" stroke="var(--line)" marker-end="url(#ID-line)"/>
<g class="fc-draw " style="--delay:160ms" data-piece="process">
<rect x="51.0" y="103.0" width="456" height="96" class="process-node" rx="9"/>
<text x="279" y="142" fill="var(--white)" font-size="25" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">Bernoulli trials</text>
<text x="279" y="176" fill="var(--ice)" font-size="23" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">p̂ = outage-free sessions / 10,000</text>
</g>
<path class="wire" style="--delay:235ms" pathLength="1" fill="none" d="M279 199V247" stroke="var(--line)" marker-end="url(#ID-line)"/>
<g class="fc-draw " style="--delay:330ms" data-piece="decision">
<path class="diamond" d="M279 251.0L466.0 327 279 403.0 92.0 327Z"/>
<text x="279" y="320.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">All layouts</text>
<text x="279" y="350.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">tested?</text>
</g>
<path class="wire" style="--delay:490ms" pathLength="1" fill="none" d="M466 327H537" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<g class="fc-draw " style="--delay:540ms" data-piece="branch">
<text x="501" y="312" fill="var(--ochre)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">No</text>
</g>
<g class="fc-draw " style="--delay:590ms" data-piece="loop">
<rect x="541" y="294" width="195" height="66" rx="8" class="again"/>
<text x="638.5" y="335" fill="var(--ochre)" font-size="23" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">Next layout</text>
</g>
<path class="wire" style="--delay:630ms" pathLength="1" fill="none" d="M638 294V165Q638 151 624 151H510" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<path class="wire" style="--delay:760ms" pathLength="1" fill="none" d="M279 403V465" stroke="var(--mint)" marker-end="url(#ID-mint)"/>
<g class="fc-draw " style="--delay:785ms" data-piece="branch">
<text x="312" y="441" fill="var(--mint)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Yes</text>
</g>
<g class="fc-draw finish" style="--delay:850ms" data-piece="result">
<rect x="9" y="467" width="540" height="102" fill="transparent"/>
<text x="266" y="515" fill="var(--mint)" font-size="42" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">2 orbits</text>
<path class="go-glyph" transform="translate(372 501) scale(1.28)" d="M-9 0H9 M2 -7L9 0L2 7" stroke="var(--mint)" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<text x="279" y="553" fill="var(--pale)" font-size="21" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">97.93% of sessions had no outage</text>
</g>
</g>
</svg>`,
`<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Orbit split" viewBox="0 0 760 580" class="open-diagram">
<defs>
<marker id="ID-line" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--line)"/>
</marker>
<marker id="ID-mint" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--mint)"/>
</marker>
<marker id="ID-ochre" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--ochre)"/>
</marker>
</defs>
<g class="way" data-plot="03A" tabindex="0" role="link" aria-label="Open Coverage probability">
<title>Open Coverage probability</title>
<g class="fc-draw " style="--delay:30ms" data-piece="start">
<rect x="227.0" y="8" rx="24" width="298" height="48" class="start-node"/>
<text x="376" y="39" fill="var(--pale)" font-size="22" font-family="Space,Body,sans-serif" font-weight="500" text-anchor="middle">32,768 assignments</text>
</g>
<path class="wire" style="--delay:90ms" pathLength="1" fill="none" d="M376 56V84" stroke="var(--line)" marker-end="url(#ID-line)"/>
<g class="fc-draw " style="--delay:160ms" data-piece="decision">
<path class="diamond" d="M376 87.5L570.0 156 376 224.5 182.0 156Z"/>
<text x="376" y="149.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Uptime ≥ 90% and</text>
<text x="376" y="179.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">max gap ≤ 10 s?</text>
</g>
<path class="wire" style="--delay:270ms" pathLength="1" fill="none" d="M570 156H621" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<g class="fc-draw " style="--delay:300ms" data-piece="branch">
<text x="596" y="142" fill="var(--ochre)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">No</text>
</g>
<g class="fc-draw " style="--delay:330ms" data-piece="loop">
<rect x="625" y="130" width="126" height="52" rx="8" class="again"/>
<text x="688" y="164" fill="var(--ochre)" font-size="22" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">Skip split</text>
</g>
<path class="wire" style="--delay:390ms" pathLength="1" fill="none" d="M688 130V46Q688 32 674 32H529" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<path class="wire" style="--delay:335ms" pathLength="1" fill="none" d="M376 224.5V277" stroke="var(--mint)"/>
<g class="fc-draw " style="--delay:360ms" data-piece="branch">
<text x="407" y="257" fill="var(--mint)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Yes</text>
</g>
<path class="wire" style="--delay:420ms" pathLength="1" fill="none" d="M376 277H179Q167 277 167 289V302" stroke="var(--mint)" marker-end="url(#ID-mint)"/>
<path class="wire" style="--delay:420ms" pathLength="1" fill="none" d="M376 277H573Q585 277 585 289V302" stroke="var(--mint)" marker-end="url(#ID-mint)"/>
</g>
<g class="way" data-plot="03A" tabindex="0" role="link" aria-label="Open Coverage">
<title>Open Coverage</title>
<g class="fc-draw " style="--delay:545ms" data-piece="process">
<rect class="process-node" x="3" y="306" width="328" height="93" rx="9"/>
<text x="155" y="342" fill="var(--white)" font-size="23" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">03A  Coverage</text>
<path class="go-glyph" transform="translate(303 334) scale(0.9)" d="M-9 0H9 M2 -7L9 0L2 7" stroke="var(--mint)" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<text x="167" y="377" fill="var(--ice)" font-size="23" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">1 − P̂(0, 0)</text>
<path class="wire" style="--delay:650ms" pathLength="1" fill="none" d="M167 399V427Q167 440 179 440H376" stroke="var(--line)"/>
</g>
</g>
<g class="way" data-plot="03B" tabindex="0" role="link" aria-label="Open Joint visibility">
<title>Open Joint visibility</title>
<g class="fc-draw " style="--delay:545ms" data-piece="process">
<rect class="process-node" x="421" y="306" width="328" height="93" rx="9"/>
<text x="573" y="342" fill="var(--white)" font-size="23" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">03B  Joint visibility</text>
<path class="go-glyph" transform="translate(721 334) scale(0.9)" d="M-9 0H9 M2 -7L9 0L2 7" stroke="var(--mint)" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<text x="585" y="377" fill="var(--ice)" font-size="23" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">P̂(1, 1)</text>
<path class="wire" style="--delay:650ms" pathLength="1" fill="none" d="M585 399V427Q585 440 573 440H376" stroke="var(--line)"/>
</g>
</g>
<g class="way" data-plot="03B" tabindex="0" role="link" aria-label="Open Joint visibility probability">
<title>Open Joint visibility probability</title>
<path class="wire" style="--delay:740ms" pathLength="1" fill="none" d="M376 440V466" stroke="var(--mint)" marker-end="url(#ID-mint)"/>
<g class="fc-draw finish" style="--delay:850ms" data-piece="result">
<rect x="106" y="467" width="540" height="102" fill="transparent"/>
<text x="363" y="515" fill="var(--mint)" font-size="42" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">8 + 7 satellites</text>
<path class="go-glyph" transform="translate(526 501) scale(1.28)" d="M-9 0H9 M2 -7L9 0L2 7" stroke="var(--mint)" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<text x="376" y="553" fill="var(--pale)" font-size="21" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">Highest minimum overlap · 48.84% in Abha</text>
</g>
</g>
</svg>`,
`<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Handover timing" viewBox="0 0 760 580" class="open-diagram">
<defs>
<marker id="ID-line" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--line)"/>
</marker>
<marker id="ID-mint" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--mint)"/>
</marker>
<marker id="ID-ochre" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--ochre)"/>
</marker>
</defs>
<g class="way" data-plot="04" tabindex="0" role="link" aria-label="Open Handover replay">
<title>Open Handover replay</title>
<g class="fc-draw " style="--delay:25ms" data-piece="process">
<rect x="49.0" y="18.5" width="462" height="93" class="process-node" rx="9"/>
<text x="280" y="56" fill="var(--white)" font-size="25" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">Riyadh · Barq to Hilal</text>
<text x="280" y="90" fill="var(--ice)" font-size="23" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">T = μ + σ = 552.92 s</text>
</g>
<path class="wire" style="--delay:95ms" pathLength="1" fill="none" d="M280 111.5V147" stroke="var(--line)" marker-end="url(#ID-line)"/>
<g class="fc-draw " style="--delay:175ms" data-piece="decision">
<path class="diamond" d="M280 150.5L461.0 210 280 269.5 99.0 210Z"/>
<text x="280" y="203.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Trigger reached</text>
<text x="280" y="233.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">or pass ended?</text>
</g>
<path class="wire" style="--delay:285ms" pathLength="1" fill="none" d="M280 269.5V311" stroke="var(--mint)" marker-end="url(#ID-mint)"/>
<g class="fc-draw " style="--delay:300ms" data-piece="branch">
<text x="313" y="298" fill="var(--mint)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Yes</text>
</g>
<g class="fc-draw " style="--delay:365ms" data-piece="decision">
<path class="diamond" d="M280 315.0L461.0 373 280 431.0 99.0 373Z"/>
<text x="280" y="366.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Is Hilal</text>
<text x="280" y="396.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">eligible?</text>
</g>
<path class="wire" style="--delay:270ms" pathLength="1" fill="none" d="M461 210H546" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<g class="fc-draw " style="--delay:255ms" data-piece="branch">
<text x="500" y="195" fill="var(--ochre)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">No</text>
</g>
<g class="fc-draw " style="--delay:355ms" data-piece="loop">
<rect x="550" y="179" width="193" height="62" rx="8" class="again"/>
<text x="646" y="218" fill="var(--ochre)" font-size="22" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">Keep Barq</text>
</g>
<path class="wire" style="--delay:430ms" pathLength="1" fill="none" d="M646 179V78Q646 65 633 65H515" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<path class="wire" style="--delay:510ms" pathLength="1" fill="none" d="M461 373H546" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<g class="fc-draw " style="--delay:505ms" data-piece="branch">
<text x="500" y="358" fill="var(--ochre)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">No</text>
</g>
<g class="fc-draw " style="--delay:565ms" data-piece="loop">
<rect x="550" y="331" width="193" height="84" rx="8" class="again"/>
<text x="647" y="367" fill="var(--ochre)" font-size="21" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">Check other</text>
<text x="647" y="394" fill="var(--ochre)" font-size="21" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">active passes</text>
</g>
<path class="wire" style="--delay:745ms" pathLength="1" fill="none" d="M280 431V466" stroke="var(--mint)" marker-end="url(#ID-mint)"/>
<g class="fc-draw " style="--delay:710ms" data-piece="branch">
<text x="313" y="458" fill="var(--mint)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Yes</text>
</g>
<g class="fc-draw finish" style="--delay:850ms" data-piece="result">
<rect x="10" y="467" width="540" height="102" fill="transparent"/>
<text x="267" y="515" fill="var(--mint)" font-size="42" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">Hilal at 553 s</text>
<path class="go-glyph" transform="translate(420 501) scale(1.28)" d="M-9 0H9 M2 -7L9 0L2 7" stroke="var(--mint)" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<text x="280" y="553" fill="var(--pale)" font-size="21" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">First check after the trigger</text>
</g>
</g>
</svg>`,
`<svg xmlns="http://www.w3.org/2000/svg" role="group" aria-label="Conditional probability" viewBox="0 0 760 580" class="open-diagram">
<defs>
<marker id="ID-line" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--line)"/>
</marker>
<marker id="ID-mint" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--mint)"/>
</marker>
<marker id="ID-ochre" markerUnits="userSpaceOnUse" markerWidth="12" markerHeight="12" viewBox="0 0 12 12" refX="10" refY="6" orient="auto">
<path d="M1 1L11 6 1 11Z" fill="var(--ochre)"/>
</marker>
</defs>
<g class="way" data-plot="05" tabindex="0" role="link" aria-label="Open Conditional probability plot">
<title>Open Conditional probability plot</title>
<g class="fc-draw " style="--delay:30ms" data-piece="start">
<rect x="189.5" y="12" rx="24" width="179" height="48" class="start-node"/>
<text x="279" y="43" fill="var(--pale)" font-size="22" font-family="Space,Body,sans-serif" font-weight="500" text-anchor="middle">b = 1 beam</text>
</g>
<path class="wire" style="--delay:75ms" pathLength="1" fill="none" d="M279 60V99" stroke="var(--line)" marker-end="url(#ID-line)"/>
<g class="fc-draw " style="--delay:160ms" data-piece="process">
<rect x="51.0" y="103.0" width="456" height="96" class="process-node" rx="9"/>
<text x="279" y="142" fill="var(--white)" font-size="25" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">Conditional probability</text>
<text x="279" y="176" fill="var(--ice)" font-size="23" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">P̂(pass | b) = passes / 10,000</text>
</g>
<path class="wire" style="--delay:235ms" pathLength="1" fill="none" d="M279 199V247" stroke="var(--line)" marker-end="url(#ID-line)"/>
<g class="fc-draw " style="--delay:330ms" data-piece="decision">
<path class="diamond" d="M279 251.0L466.0 327 279 403.0 92.0 327Z"/>
<text x="279" y="320.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">All sessions</text>
<text x="279" y="350.5" fill="var(--white)" font-size="23" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">meet both targets?</text>
</g>
<path class="wire" style="--delay:490ms" pathLength="1" fill="none" d="M466 327H537" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<g class="fc-draw " style="--delay:540ms" data-piece="branch">
<text x="501" y="312" fill="var(--ochre)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">No</text>
</g>
<g class="fc-draw " style="--delay:590ms" data-piece="loop">
<rect x="541" y="294" width="195" height="66" rx="8" class="again"/>
<text x="638.5" y="335" fill="var(--ochre)" font-size="23" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">b ← b + 1</text>
<text x="639" y="393" fill="var(--pale)" font-size="18" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">4 beams · 75% passed</text>
</g>
<path class="wire" style="--delay:630ms" pathLength="1" fill="none" d="M638 294V165Q638 151 624 151H510" stroke="var(--ochre)" marker-end="url(#ID-ochre)"/>
<path class="wire" style="--delay:760ms" pathLength="1" fill="none" d="M279 403V465" stroke="var(--mint)" marker-end="url(#ID-mint)"/>
<g class="fc-draw " style="--delay:785ms" data-piece="branch">
<text x="312" y="441" fill="var(--mint)" font-size="20" font-family="Body,Body,sans-serif" font-weight="700" text-anchor="middle">Yes</text>
</g>
<g class="fc-draw finish" style="--delay:850ms" data-piece="result">
<rect x="9" y="467" width="540" height="102" fill="transparent"/>
<text x="266" y="515" fill="var(--mint)" font-size="42" font-family="Space,Body,sans-serif" font-weight="700" text-anchor="middle">5 beams</text>
<path class="go-glyph" transform="translate(377 501) scale(1.28)" d="M-9 0H9 M2 -7L9 0L2 7" stroke="var(--mint)" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
<text x="279" y="553" fill="var(--pale)" font-size="21" font-family="Body,Body,sans-serif" font-weight="400" text-anchor="middle">Per satellite · 100% of sessions passed</text>
</g>
</g>
</svg>`];

const body=i=>areaSvgs[i].split('</defs>')[1].split('</svg>')[0].replaceAll('url(#focus-','url(#fc-');
const phonePart=i=>areaSvgs[i].replaceAll('id="focus-', 'id="mini'+i+'-').replaceAll('url(#focus-', 'url(#mini'+i+'-');
export const fullFlowchart=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1920 1080" class="flowchart" role="group" aria-label="FALAK enhancement algorithm">
<defs>
<marker id="fc-go" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#b5d4ec"/>
</marker>
<marker id="fc-yes" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#82efc1"/>
</marker>
<marker id="fc-no" markerUnits="userSpaceOnUse" markerWidth="13" markerHeight="13" viewBox="0 0 12 12" refX="10.4" refY="6" orient="auto">
<path d="M0 0L11 6L0 12Z" fill="#ffcf78"/>
</marker>
</defs>
<text x="42" y="32" fill="#82efc1" font-size="18" font-weight="700" text-anchor="start" font-family="Space,Arial,sans-serif" letter-spacing="3">PHASE I     /     SYSTEM DESIGN</text>
<text x="40" y="83" fill="#f2f8ff" font-size="40" font-weight="700" text-anchor="start" font-family="Space,Arial,sans-serif" letter-spacing="-.55">FALAK ENHANCEMENT FLOWCHART</text>
<text x="1878" y="43" fill="#f2f8ff" font-size="24" font-weight="700" text-anchor="end" font-family="Space,Arial,sans-serif" >100 users     ·     5 regions     ·     100 min     ·     1 s steps</text>
<text x="1878" y="82" fill="#bdd7ed" font-size="21" font-weight="400" text-anchor="end" font-family="Body,Arial,sans-serif" >Targets per user     ≥ 90% uptime      ·      Longest outage ≤ 10 s</text>
<path d="M42 102 H1878" stroke="#355265" stroke-width="2"/>
<path d="M326 460V479" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#fc-go)"/>
<path d="M326 622V641" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#fc-go)"/>
<path d="M610 1036H643V159H675" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#fc-go)"/>
<path d="M1244 1030H1277V160H1309" class="route" fill="none" stroke="#b5d4ec" stroke-width="2.4" stroke-linejoin="round" marker-end="url(#fc-go)"/>
<g transform="translate(42 0)">${body(0)}</g>
<g transform="translate(42 0)">${body(1)}</g>
<g transform="translate(42 0)">${body(2)}</g>
<g transform="translate(676 0)">${body(3)}</g>
<g transform="translate(1310 0)">${body(4)}</g>
<text x="440" y="32" fill="#bdd7ed" font-size="18" font-weight="400" text-anchor="start" font-family="Body,Arial,sans-serif" >Select a step to open its plot</text>
<g data-zoom="" role="button" aria-label="Enlarge the flowchart" tabindex="0" transform="translate(744 4)">
<rect x="0" y="0" rx="7" width="123" height="42" fill="#10283c" stroke="#347961"/>
<path d="M23 14v14m-7 -7h14M31 28l5 5" stroke="#91efc9" stroke-width="2"/>
<circle cx="23" cy="21" r="10.5" stroke="#91efc9" fill="none" stroke-width="2"/>
<text x="77" y="28" fill="#82efc1" font-size="19" font-weight="700" text-anchor="middle" font-family="Body,Arial,sans-serif" >Zoom</text>
</g>
<g role="button" tabindex="0" data-rejoin="" aria-label="Back to the current decision" transform="translate(885 4)">
<rect x="0" y="0" rx="7" width="130" height="42" fill="#0b2525" stroke="#347961"/>
<path d="M34 21H15M23 13L15 21L23 29" stroke="#9ef3c6" stroke-width="2.2" fill="none"/>
<text x="79" y="28" text-anchor="middle" fill="#83edbf" font-family="Body" font-size="19" font-weight="700">Back</text>
</g>
</svg>
<div class="fc-small">
<div class="fc-first">
<div class="overline">Phase I &nbsp; / &nbsp; System design</div>
<h2>FALAK Enhancement Flowchart</h2>
<p>100 users · 5 regions · 100 min · 1 s steps<br>Uptime ≥ 90% · Longest outage ≤ 10 s</p>
<div class="fc-suggest">Tap a step to open its plot.<button type="button" data-zoom>Zoom</button>
<button data-rejoin>Back</button>
</div>
</div>
<div class="fc-mobile-part">${phonePart(0)}</div>
<div class="fc-separator" aria-hidden="true">↓</div>
<div class="fc-mobile-part">${phonePart(1)}</div>
<div class="fc-separator" aria-hidden="true">↓</div>
<div class="fc-mobile-part">${phonePart(2)}</div>
<div class="fc-separator" aria-hidden="true">↓</div>
<div class="fc-mobile-part">${phonePart(3)}</div>
<div class="fc-separator" aria-hidden="true">↓</div>
<div class="fc-mobile-part">${phonePart(4)}</div>
</div>`;
