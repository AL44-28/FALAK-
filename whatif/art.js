// Controls for the constellation editor.
export const icons={
 globe:'M2 12h20M12 2a10 10 0 1 0 0 20 10 10 0 1 0 0-20Zm0 0c-6 6-6 14 0 20 6-6 6-14 0-20Z',
 sat:'M8 8h8v8H8zM1 9h5v6H1zm17 0h5v6h-5zM6 12h2m8 0h2M9 5q3-4 6 0M12 5v3M10 16v2h4v-2m-2 2v3',
 users:'M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 20c0-8 14-8 14 0M16 4a4 4 0 0 1 0 8M18 15c3 1 4 2 4 5',
 game:'M8 6h8c3 0 4 2 5 6l1 5c.4 2-2 3-3.5 1.6L15 15H9l-3.5 3.6C4 20 1.5 19 2 17l1-5c1-4 2-6 5-6ZM6 11h4m-2-2v4m7-2h.1m2.8-2h.1',
 plus:'M5 12h14M12 5v14',minus:'M5 12h14',close:'M6 6l12 12M6 18 18 6',
 check:'m4 12 5 5L20 6',down:'m6 9 6 6 6-6',right:'m9 6 6 6-6 6',
 undo:'M4 9h10a6 6 0 0 1 0 12h-4M9 4 4 9l5 5',
 reset:'M3 10A9 9 0 1 1 5 18M3 4v6h6',
 dice:'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4ZM7.5 7.5h.1m8.9 0h.1M12 12h.1m-4.6 4.5h.1m8.9 0h.1',
 info:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0ZM12 11v5M12 7.5v.3',
 play:'M7 4 20 12 7 20Z',pause:'M7 5v14m10-14v14',
 expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
 shrink:'M4 9h5V4m6 0v5h5M4 15h5v5m6 0v-5h5',
 settings:'M4 7h9m4 0h3M4 17h3m4 0h9M13 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0ZM7 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0Z',
 orbit:'M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM17 3C12 4 4 12 3 17c-1.2 5.5 5.8 4.5 11-1 6-6 8-12 5-13l-2 0Z',
 city:'M3 21V9h6V3h7v9h5v9H3ZM9 9v12m7-9v9m-4-14h1m-1 4h1m-1 4h1M2 21h20',
 beam:'M8 5a7 7 0 0 0 10 10ZM13 10l5-5m-2-2a5 5 0 0 1 5 5M9 16l-3 5h9l-2-4',
 trophy:'M6 4h12v4c0 4-2 7-6 7S6 12 6 8ZM6 6H2q0 7 6 7M18 6h4q0 7-6 7M12 15v5m-5 1h10',
 chart:'M4 20v-6m5 6V6m5 14V9m5 11V3',
 signal:'M4 18v2m5-7v7m5-12v12m5-17v17',
 layers:'m3 8 9-5 9 5-9 5ZM3 12l9 5 9-5M3 16l9 5 9-5',
 plusRing:'M12 3a9 9 0 1 1 0 18 9 9 0 1 1 0-18ZM8 12h8m-4-4v8',
};
export const icon=(name,size=18)=>`<svg class="wi-icon" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
export const star=(size=22)=>icon('trophy',size);
export const piece=kind=>icon(kind,36);
